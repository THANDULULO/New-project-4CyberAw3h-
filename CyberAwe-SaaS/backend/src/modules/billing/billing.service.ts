import Stripe from "stripe";
import { BillingInterval, PlanTier, SubscriptionStatus } from "@prisma/client";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";

const PLAN_CONFIG: Record<
  "STARTER" | "PROFESSIONAL" | "ENTERPRISE",
  { label: string; amountCents: number; seatsTotal: number }
> = {
  STARTER: { label: "CyberAw3h Starter", amountCents: 120000, seatsTotal: 50 },
  PROFESSIONAL: { label: "CyberAw3h Professional", amountCents: 450000, seatsTotal: 250 },
  ENTERPRISE: { label: "CyberAw3h Enterprise", amountCents: 1200000, seatsTotal: 9999 }
};

export const PLAN_PRICES_ZAR: Record<string, number> = {
  TRIAL: 0,
  STARTER: 1200,
  PROFESSIONAL: 4500,
  ENTERPRISE: 12000
};

// "2 months free": paying annually costs 10x the monthly price instead of
// 12x — a plain 10x multiplier reads clearly as "10 months, not 12" rather
// than a percentage that needs explaining, and keeps the monthly price as
// the one place a plan's actual rate is ever set.
const ANNUAL_PRICE_MONTHS = 10;

export function getAnnualAmountCents(monthlyAmountCents: number): number {
  return monthlyAmountCents * ANNUAL_PRICE_MONTHS;
}

// How long until the next renewal, from the moment a checkout completes —
// used before Stripe's own current_period_end is available for this
// subscription yet. Kept separate from the webhook's later renewal-date
// updates (which read current_period_end directly off Stripe once it
// exists) so this one estimate doesn't need to stay in sync with Stripe's
// actual billing-cycle math beyond this first checkout.
export function estimateRenewalMs(interval: BillingInterval): number {
  return interval === BillingInterval.ANNUAL ? 365 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;
}

function stripeClient(): Stripe {
  if (!env.stripeSecretKey) {
    throw new Error("Stripe is not configured. Set STRIPE_SECRET_KEY.");
  }
  return new Stripe(env.stripeSecretKey, { apiVersion: "2026-06-24.dahlia" });
}

export async function getAdminBillingOverview(tenantId: string) {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    include: {
      _count: { select: { users: true, campaigns: true, modules: true, simulationRuns: true } }
    }
  });

  return {
    plan: tenant.planTier as string,
    status: tenant.subscriptionStatus as string,
    billingInterval: tenant.billingInterval as string,
    seatsUsed: tenant._count.users,
    seatsTotal: tenant.seatsTotal,
    renewalDate: tenant.subscriptionRenewsAt?.toISOString() ?? null,
    trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
    gracePeriodEndsAt: tenant.gracePeriodEndsAt?.toISOString() ?? null,
    campaignsThisMonth: tenant._count.campaigns,
    modulesPublished: tenant._count.modules,
    simulationsRun: tenant._count.simulationRuns,
    stripeConfigured: Boolean(env.stripeSecretKey),
    publishableKey: env.stripePublishableKey ?? null
  };
}

export async function getPlatformBillingOverview() {
  const tenants = await prisma.tenant.findMany({
    where: { slug: { not: "cyberaw3h" } },
    include: { _count: { select: { users: true } } },
    orderBy: { createdAt: "desc" }
  });

  const mapped = tenants.map((t) => ({
    tenantId: t.id,
    name: t.name,
    plan: t.planTier as string,
    status: t.subscriptionStatus as string,
    seatsUsed: t._count.users,
    seatsTotal: t.seatsTotal,
    renewalDate: t.subscriptionRenewsAt?.toISOString() ?? null,
    gracePeriodEndsAt: t.gracePeriodEndsAt?.toISOString() ?? null,
    mrr: PLAN_PRICES_ZAR[t.planTier] ?? 0,
    createdAt: t.createdAt.toISOString()
  }));

  const mrr = mapped.reduce((sum, t) => sum + t.mrr, 0);
  const activeTenants = mapped.filter((t) => t.status === "ACTIVE").length;
  const trialTenants = mapped.filter((t) => t.status === "TRIAL").length;
  const pastDueTenants = mapped.filter((t) => t.status === "PAST_DUE").length;
  const expiredTenants = mapped.filter((t) => t.status === "EXPIRED" || t.status === "CANCELLED").length;

  return {
    totalTenants: mapped.length,
    activeTenants,
    trialTenants,
    pastDueTenants,
    expiredTenants,
    mrr,
    tenants: mapped
  };
}

export async function createCheckoutSession(
  tenantId: string,
  plan: "STARTER" | "PROFESSIONAL" | "ENTERPRISE",
  billingInterval: BillingInterval,
  successUrl: string,
  cancelUrl: string
) {
  const stripe = stripeClient();
  const config = PLAN_CONFIG[plan];
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });

  let customerId = tenant.stripeCustomerId ?? undefined;
  if (!customerId) {
    const customer = await stripe.customers.create({
      name: tenant.name,
      metadata: { tenantId, slug: tenant.slug }
    });
    customerId = customer.id;
    await prisma.tenant.update({
      where: { id: tenantId },
      data: { stripeCustomerId: customer.id }
    });
  }

  const isAnnual = billingInterval === BillingInterval.ANNUAL;

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "zar",
          product_data: {
            name: isAnnual ? `${config.label} (Annual)` : config.label,
            metadata: { plan }
          },
          unit_amount: isAnnual ? getAnnualAmountCents(config.amountCents) : config.amountCents,
          recurring: { interval: isAnnual ? "year" : "month" }
        },
        quantity: 1
      }
    ],
    metadata: { tenantId, plan, billingInterval },
    success_url: successUrl,
    cancel_url: cancelUrl,
    allow_promotion_codes: true
  });

  return { url: session.url };
}

export async function handleStripeWebhook(rawBody: Buffer, signature: string) {
  const stripe = stripeClient();
  if (!env.stripeWebhookSecret) {
    throw new Error("STRIPE_WEBHOOK_SECRET not configured.");
  }

  const event = stripe.webhooks.constructEvent(rawBody, signature, env.stripeWebhookSecret);

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const { tenantId, plan, billingInterval } = session.metadata ?? {};
    if (tenantId && plan && plan in PLAN_CONFIG) {
      const cfg = PLAN_CONFIG[plan as keyof typeof PLAN_CONFIG];
      const interval =
        billingInterval === BillingInterval.ANNUAL ? BillingInterval.ANNUAL : BillingInterval.MONTHLY;
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          planTier: plan as PlanTier,
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          billingInterval: interval,
          stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
          seatsTotal: cfg.seatsTotal,
          subscriptionRenewsAt: new Date(Date.now() + estimateRenewalMs(interval)),
          gracePeriodEndsAt: null
        }
      });
    }
  }

  if (event.type === "customer.subscription.updated") {
    const sub = event.data.object as Stripe.Subscription & { current_period_end?: number };
    const tenant = await prisma.tenant.findFirst({ where: { stripeSubscriptionId: sub.id } });
    if (tenant) {
      const renewsAt = sub.current_period_end
        ? new Date(sub.current_period_end * 1000)
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      const nextStatus = mapStripeSubscriptionStatus(sub.status);
      const gracePeriodEndsAt = computeGracePeriodEndsAt(tenant.subscriptionStatus, nextStatus, tenant.gracePeriodEndsAt);

      await prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          subscriptionStatus: nextStatus,
          subscriptionRenewsAt: renewsAt,
          gracePeriodEndsAt
        }
      });
    }
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object as Stripe.Subscription;
    const tenant = await prisma.tenant.findFirst({ where: { stripeSubscriptionId: sub.id } });
    if (tenant) {
      await prisma.tenant.update({
        where: { id: tenant.id },
        data: { subscriptionStatus: SubscriptionStatus.CANCELLED, gracePeriodEndsAt: null }
      });
    }
  }

  return { received: true };
}

const GRACE_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

// Stripe sends customer.subscription.updated on every retry attempt while a
// card keeps failing, not just once — gracePeriodEndsAt must only be set
// the FIRST time a tenant enters PAST_DUE, or every retry would push the
// 7-day window back out and the grace period would never actually end.
export function computeGracePeriodEndsAt(
  previousStatus: SubscriptionStatus,
  nextStatus: SubscriptionStatus,
  previousGracePeriodEndsAt: Date | null,
  now = new Date()
): Date | null {
  if (nextStatus !== SubscriptionStatus.PAST_DUE) return null;
  const enteringPastDueForFirstTime = previousStatus !== SubscriptionStatus.PAST_DUE;
  return enteringPastDueForFirstTime ? new Date(now.getTime() + GRACE_PERIOD_MS) : previousGracePeriodEndsAt;
}

// Stripe has more statuses than our own SubscriptionStatus needs to
// distinguish. trialing/active map through directly; past_due is the one
// that starts the grace-period clock; unpaid means Stripe's own retry
// schedule (longer than our 7-day grace period) already ran out, so there's
// nothing left to wait for; canceled/incomplete_expired are terminal.
export function mapStripeSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "active":
      return SubscriptionStatus.ACTIVE;
    case "trialing":
      return SubscriptionStatus.TRIAL;
    case "past_due":
      return SubscriptionStatus.PAST_DUE;
    case "canceled":
      return SubscriptionStatus.CANCELLED;
    case "unpaid":
    case "incomplete_expired":
    case "incomplete":
    case "paused":
    default:
      return SubscriptionStatus.EXPIRED;
  }
}

import Stripe from "stripe";
import { PlanTier, SubscriptionStatus } from "@prisma/client";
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
    seatsUsed: tenant._count.users,
    seatsTotal: tenant.seatsTotal,
    renewalDate: tenant.subscriptionRenewsAt?.toISOString() ?? null,
    trialEndsAt: tenant.trialEndsAt?.toISOString() ?? null,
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
    mrr: PLAN_PRICES_ZAR[t.planTier] ?? 0,
    createdAt: t.createdAt.toISOString()
  }));

  const mrr = mapped.reduce((sum, t) => sum + t.mrr, 0);
  const activeTenants = mapped.filter((t) => t.status === "ACTIVE").length;
  const trialTenants = mapped.filter((t) => t.status === "TRIAL").length;
  const expiredTenants = mapped.filter((t) => t.status === "EXPIRED" || t.status === "CANCELLED").length;

  return {
    totalTenants: mapped.length,
    activeTenants,
    trialTenants,
    expiredTenants,
    mrr,
    tenants: mapped
  };
}

export async function createCheckoutSession(
  tenantId: string,
  plan: "STARTER" | "PROFESSIONAL" | "ENTERPRISE",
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

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency: "zar",
          product_data: { name: config.label, metadata: { plan } },
          unit_amount: config.amountCents,
          recurring: { interval: "month" }
        },
        quantity: 1
      }
    ],
    metadata: { tenantId, plan },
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
    const { tenantId, plan } = session.metadata ?? {};
    if (tenantId && plan && plan in PLAN_CONFIG) {
      const cfg = PLAN_CONFIG[plan as keyof typeof PLAN_CONFIG];
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          planTier: plan as PlanTier,
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
          seatsTotal: cfg.seatsTotal,
          subscriptionRenewsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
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
      await prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          subscriptionStatus: sub.status === "active" ? SubscriptionStatus.ACTIVE : SubscriptionStatus.EXPIRED,
          subscriptionRenewsAt: renewsAt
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
        data: { subscriptionStatus: SubscriptionStatus.CANCELLED }
      });
    }
  }

  return { received: true };
}

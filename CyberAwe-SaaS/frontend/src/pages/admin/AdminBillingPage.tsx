import { useEffect, useState } from "react";
import { CreditCard, Users, Zap, ShieldCheck, BarChart3, Calendar, ArrowUpRight, CheckCircle2, Lock } from "lucide-react";
import { apiFetch } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";

type BillingOverview = {
  plan: "STARTER" | "PROFESSIONAL" | "ENTERPRISE" | "TRIAL";
  status: "ACTIVE" | "TRIAL" | "PAST_DUE" | "EXPIRED" | "CANCELLED";
  billingInterval: "MONTHLY" | "ANNUAL";
  seatsUsed: number;
  seatsTotal: number;
  renewalDate: string | null;
  trialEndsAt: string | null;
  gracePeriodEndsAt: string | null;
  campaignsThisMonth: number;
  modulesPublished: number;
  simulationsRun: number;
  stripeConfigured: boolean;
  publishableKey: string | null;
};

const PLANS = {
  STARTER: {
    name: "Starter",
    monthlyPrice: 1200,
    seats: 50,
    color: "cyan",
    features: ["50 learner seats", "5 training modules", "Basic reporting", "Email support"]
  },
  PROFESSIONAL: {
    name: "Professional",
    monthlyPrice: 4500,
    seats: 250,
    color: "violet",
    features: ["250 learner seats", "Unlimited modules", "Phishing simulations", "AI risk narratives", "Priority support"]
  },
  ENTERPRISE: {
    name: "Enterprise",
    monthlyPrice: null,
    seats: -1,
    color: "blue",
    features: ["Unlimited seats", "Custom integrations", "Dedicated CSM", "SOC 2 reporting", "SLA guarantee"]
  }
};

// "2 months free": paying annually is 10x the monthly price instead of 12x.
function annualPrice(monthlyPrice: number): number {
  return monthlyPrice * 10;
}

function planPriceLabel(monthlyPrice: number | null, interval: "MONTHLY" | "ANNUAL"): string {
  if (monthlyPrice === null) return "Custom";
  if (interval === "ANNUAL") return `R ${annualPrice(monthlyPrice).toLocaleString()}/yr`;
  return `R ${monthlyPrice.toLocaleString()}/mo`;
}

export function AdminBillingPage({ token }: { token: string }) {
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [checkoutInterval, setCheckoutInterval] = useState<"MONTHLY" | "ANNUAL">("ANNUAL");

  useEffect(() => {
    async function load() {
      try {
        const data = await apiFetch<BillingOverview>("/billing/admin/overview", token);
        setBilling(data);
      } catch {
        setBilling({
          plan: "TRIAL",
          status: "TRIAL",
          billingInterval: "MONTHLY",
          seatsUsed: 0,
          seatsTotal: 25,
          renewalDate: null,
          trialEndsAt: null,
          gracePeriodEndsAt: null,
          campaignsThisMonth: 0,
          modulesPublished: 0,
          simulationsRun: 0,
          stripeConfigured: false,
          publishableKey: null
        });
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, [token]);

  async function startCheckout(plan: "STARTER" | "PROFESSIONAL" | "ENTERPRISE") {
    if (!billing?.stripeConfigured) {
      window.alert("Payment processing is not yet configured. Contact your platform administrator.");
      return;
    }
    setCheckoutLoading(plan);
    try {
      const origin = window.location.origin;
      const result = await apiFetch<{ url: string | null }>("/billing/admin/checkout", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          billingInterval: checkoutInterval,
          successUrl: `${origin}/admin/billing?success=1`,
          cancelUrl: `${origin}/admin/billing`
        })
      });
      if (result.url) window.location.href = result.url;
    } catch {
      window.alert("Could not start checkout. Please try again or contact support.");
    } finally {
      setCheckoutLoading(null);
    }
  }

  const plan = billing && billing.plan in PLANS ? PLANS[billing.plan as keyof typeof PLANS] : null;
  const seatPct = billing && billing.seatsTotal > 0 ? Math.round((billing.seatsUsed / billing.seatsTotal) * 100) : 0;
  const renewalLabel = billing?.renewalDate
    ? new Date(billing.renewalDate).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
    : "—";
  const gracePeriodDaysLeft = billing?.gracePeriodEndsAt
    ? Math.max(0, Math.ceil((new Date(billing.gracePeriodEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : null;

  return (
    <>
      {billing?.status === "PAST_DUE" ? (
        <div className="notice error">
          <strong>Payment failed.</strong>{" "}
          {gracePeriodDaysLeft !== null
            ? `You have ${gracePeriodDaysLeft} day${gracePeriodDaysLeft === 1 ? "" : "s"} left to update your payment method before this workspace is paused for everyone except admins.`
            : "Update your payment method to avoid your workspace being paused."}
        </div>
      ) : null}
      {billing?.status === "EXPIRED" || billing?.status === "CANCELLED" ? (
        <div className="notice error">
          <strong>This workspace is currently paused.</strong> Only admins can sign in until billing is resolved.
        </div>
      ) : null}

      <section className="metric-grid">
        <MetricCard
          label="Plan"
          value={isLoading ? "—" : (plan?.name ?? "—")}
          icon={CreditCard}
          tone="cyan"
        />
        <MetricCard
          label="Seats Used"
          value={isLoading ? "—" : `${billing?.seatsUsed ?? 0} / ${billing?.seatsTotal ?? "∞"}`}
          icon={Users}
          tone="green"
        />
        <MetricCard
          label="Campaigns"
          value={isLoading ? "—" : (billing?.campaignsThisMonth ?? 0).toString()}
          icon={BarChart3}
          tone="violet"
        />
        <MetricCard
          label="Renews"
          value={isLoading ? "—" : renewalLabel}
          icon={Calendar}
          tone="blue"
        />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Subscription</span>
              <h2>Current plan &amp; usage</h2>
            </div>
            <CreditCard size={22} />
          </div>

          {isLoading ? (
            <div style={{ padding: "24px 0" }}>
              <span className="skeleton skeleton-line medium" />
              <span className="skeleton skeleton-line full" style={{ marginTop: 12 }} />
            </div>
          ) : billing ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
                <span className={`status-pill ${billing.status === "ACTIVE" ? "success" : billing.status === "TRIAL" ? "warning" : "danger"}`}>
                  {billing.status}
                </span>
                <strong style={{ fontSize: "1.1rem" }}>
                  {plan?.name} — {plan ? planPriceLabel(plan.monthlyPrice, billing.billingInterval) : ""}
                </strong>
                {billing.billingInterval === "ANNUAL" ? (
                  <span className="status-pill success">Annual — 2 months free</span>
                ) : null}
              </div>

              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ fontSize: "0.8rem", opacity: 0.7 }}>Seat usage</span>
                  <span style={{ fontSize: "0.8rem", opacity: 0.7 }}>{billing.seatsUsed} of {billing.seatsTotal} seats</span>
                </div>
                <div style={{ background: "var(--surface-2, rgba(255,255,255,0.06))", borderRadius: 6, height: 8, overflow: "hidden" }}>
                  <div style={{
                    background: seatPct > 90 ? "var(--color-danger, #ef4444)" : seatPct > 70 ? "var(--color-warning, #f59e0b)" : "var(--color-success, #22c55e)",
                    height: "100%",
                    width: `${seatPct}%`,
                    borderRadius: 6,
                    transition: "width 0.4s ease"
                  }} />
                </div>
              </div>

              <div className="admin-action-list">
                <div className="admin-action-row">
                  <strong>MODULES</strong>
                  <div><span>{billing.modulesPublished} published modules</span></div>
                </div>
                <div className="admin-action-row">
                  <strong>SIMULATIONS</strong>
                  <div><span>{billing.simulationsRun} phishing runs this month</span></div>
                </div>
                {billing.renewalDate ? (
                  <div className="admin-action-row">
                    <strong>RENEWAL</strong>
                    <div><span>Next billing date: {renewalLabel}</span></div>
                  </div>
                ) : null}
              </div>

              <div style={{ marginTop: 20, display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  className="gradient-button"
                  type="button"
                  onClick={() => window.alert("Billing portal — contact support@cyberaw3h.com to manage your subscription.")}
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <CreditCard size={15} /> Manage Billing
                </button>
                {billing.plan !== "ENTERPRISE" ? (
                  <button
                    className="secondary-action"
                    type="button"
                    disabled={checkoutLoading !== null}
                    onClick={() => {
                      const next = billing.plan === "TRIAL" || billing.plan === "STARTER" ? "PROFESSIONAL" : "ENTERPRISE";
                      void startCheckout(next);
                    }}
                    style={{ display: "flex", alignItems: "center", gap: 6 }}
                  >
                    <ArrowUpRight size={15} />
                    {checkoutLoading ? "Redirecting…" : "Upgrade Plan"}
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Your Plan Includes</span>
              <h2>Feature access</h2>
            </div>
            <ShieldCheck size={22} />
          </div>
          <div className="admin-action-list">
            {(plan?.features ?? []).map((feature) => (
              <div className="admin-action-row" key={feature}>
                <CheckCircle2 size={16} style={{ color: "var(--color-success, #22c55e)", flexShrink: 0 }} />
                <div><span>{feature}</span></div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="stack-section">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className={checkoutInterval === "MONTHLY" ? "gradient-button" : "secondary-action"}
            onClick={() => setCheckoutInterval("MONTHLY")}
          >
            Monthly
          </button>
          <button
            type="button"
            className={checkoutInterval === "ANNUAL" ? "gradient-button" : "secondary-action"}
            onClick={() => setCheckoutInterval("ANNUAL")}
          >
            Annual — 2 months free
          </button>
        </div>
      </section>

      <section className="content-grid stack-section">
        {(["STARTER", "PROFESSIONAL", "ENTERPRISE"] as const).map((tier) => {
          const p = PLANS[tier];
          const isCurrent = billing?.plan === tier;
          return (
            <article className={`glass-panel ${isCurrent ? "billing-plan-current" : ""}`} key={tier} style={{ position: "relative" }}>
              {isCurrent ? (
                <span className="status-pill success" style={{ position: "absolute", top: 16, right: 16 }}>Current</span>
              ) : null}
              <div className="panel-heading">
                <div>
                  <span className="kicker">{planPriceLabel(p.monthlyPrice, checkoutInterval)}</span>
                  <h2>{p.name}</h2>
                </div>
                {isCurrent ? <Zap size={22} /> : <Lock size={22} style={{ opacity: 0.4 }} />}
              </div>
              <div className="admin-action-list">
                {p.features.map((feature) => (
                  <div className="admin-action-row" key={feature}>
                    <CheckCircle2 size={14} style={{ color: isCurrent ? "var(--color-success, #22c55e)" : "currentColor", opacity: isCurrent ? 1 : 0.5 }} />
                    <div><span style={{ opacity: isCurrent ? 1 : 0.6 }}>{feature}</span></div>
                  </div>
                ))}
              </div>
              {!isCurrent && tier !== "ENTERPRISE" ? (
                <button
                  className="secondary-action"
                  type="button"
                  disabled={checkoutLoading === tier}
                  style={{ marginTop: 16, width: "100%" }}
                  onClick={() => void startCheckout(tier)}
                >
                  {checkoutLoading === tier ? "Redirecting…" : `Upgrade to ${p.name}`}
                </button>
              ) : !isCurrent && tier === "ENTERPRISE" ? (
                <button
                  className="secondary-action"
                  type="button"
                  style={{ marginTop: 16, width: "100%" }}
                  onClick={() => window.alert("Contact sales@cyberaw3h.com for Enterprise pricing.")}
                >
                  Contact Sales
                </button>
              ) : null}
            </article>
          );
        })}
      </section>
    </>
  );
}

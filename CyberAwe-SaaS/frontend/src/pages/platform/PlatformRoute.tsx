import { useEffect, useState } from "react";
import { Building2, FileText, Store, UsersRound } from "lucide-react";
import {
  type ComplianceReportsResponse,
  type PlatformTenant,
  getComplianceReports,
  getPlatformTenants
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";
import { ContentStorePage } from "./ContentStorePage";

export function PlatformRoute({ path, token }: { path: string; token: string }) {
  if (path === "/platform/content-store") {
    return <ContentStorePage token={token} />;
  }

  if (path === "/platform/audit") {
    return <PlatformAuditPage token={token} />;
  }

  return <TenantManagementPage token={token} />;
}

function TenantManagementPage({ token }: { token: string }) {
  const [tenants, setTenants] = useState<PlatformTenant[]>([]);
  const [message, setMessage] = useState("Loading tenants...");

  useEffect(() => {
    getPlatformTenants(token)
      .then((result) => {
        setTenants(result.tenants);
        setMessage(result.tenants.length ? "" : "No tenants have been created yet.");
      })
      .catch((error: Error) => setMessage(error.message));
  }, [token]);

  return (
    <>
      <PageHeader
        eyebrow="Platform Owner Console"
        title="Tenant management"
        description="CyberAw3h-wide tenant inventory, pilot status, branding, and workspace health."
      />
      {message ? <div className="notice">{message}</div> : null}
      <section className="module-list">
        {tenants.map((tenant) => (
          <article className="content-module-row" key={tenant.id}>
            <div>
              <strong>{tenant.name}</strong>
              <span>{tenant.slug}</span>
              <p>
                {tenant.branding?.productName ?? "CyberAw3h"} tenant
                {tenant.isPilot ? " configured as pilot." : "."}
              </p>
            </div>
            <div className="content-module-meta">
              <strong>{tenant._count.users} users</strong>
              <span>{tenant._count.departments} departments</span>
              <span>{tenant._count.campaigns} campaigns</span>
              <span>{tenant._count.modules} tenant modules</span>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}

function PlatformAuditPage({ token }: { token: string }) {
  const [reports, setReports] = useState<ComplianceReportsResponse | null>(null);
  const [message, setMessage] = useState("Loading audit posture...");

  useEffect(() => {
    getComplianceReports(token)
      .then((result) => {
        setReports(result);
        setMessage("");
      })
      .catch((error: Error) => setMessage(error.message));
  }, [token]);

  if (!reports) {
    return <div className="notice">{message}</div>;
  }

  return (
    <>
      <PageHeader
        eyebrow="Platform Audit"
        title="Tenant audit posture"
        description="Operational evidence for training completion, risk exceptions, and assessment activity."
      />
      <section className="metric-grid">
        <MetricCard label="Users" value={reports.summary.users.toString()} icon={UsersRound} tone="cyan" />
        <MetricCard label="Departments" value={reports.summary.departments.toString()} icon={Building2} tone="green" />
        <MetricCard label="Campaigns" value={reports.summary.campaigns.toString()} icon={Store} tone="violet" />
        <MetricCard label="Completion" value={`${reports.summary.completionRate}%`} icon={FileText} tone="blue" />
      </section>
      <section className="module-list">
        {reports.reports.map((report) => (
          <article className="content-module-row" key={report.id}>
            <div>
              <strong>{report.title}</strong>
              <span>{report.format}</span>
              <p>{report.description}</p>
            </div>
            <div className="content-module-meta">
              <strong>{report.status}</strong>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}

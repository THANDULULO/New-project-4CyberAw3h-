import { type FormEvent, useEffect, useState } from "react";
import { Building2, KeyRound, Plus, ShieldCheck, UsersRound } from "lucide-react";
import {
  type PlatformInstitution,
  createInstitutionAdmin,
  createPlatformInstitution,
  getPlatformInstitutions
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function PlatformInstitutionsPage({ token }: { token: string }) {
  const [institutions, setInstitutions] = useState<PlatformInstitution[]>([]);
  const [notice, setNotice] = useState("");
  const [isCreatingOrganization, setIsCreatingOrganization] = useState(false);
  const [isCreatingManager, setIsCreatingManager] = useState(false);
  const [form, setForm] = useState({
    name: "",
    institutionId: "",
    productName: "CyberAw3h",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30
  });
  const [adminForm, setAdminForm] = useState({
    tenantId: "",
    displayName: "",
    email: "",
    password: "CyberAw3hAdmin!2026",
    departmentName: "Administration"
  });

  async function refresh() {
    const response = await getPlatformInstitutions(token);
    setInstitutions(response.institutions);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsCreatingOrganization(true);

    try {
      const response = await createPlatformInstitution(token, form);
      setInstitutions((current) => [response.institution, ...current]);
      setForm({ ...form, name: "", institutionId: "" });
      setAdminForm((current) => ({ ...current, tenantId: response.institution.id }));
      setNotice("Organization created. Provision its first workspace manager next.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to create organization right now.");
    } finally {
      setIsCreatingOrganization(false);
    }
  }

  async function submitAdmin(event: FormEvent) {
    event.preventDefault();
    if (!adminForm.tenantId) {
      setNotice("Choose an organization before creating a workspace manager.");
      return;
    }

    setNotice("");
    setIsCreatingManager(true);

    try {
      const result = await createInstitutionAdmin(token, adminForm.tenantId, adminForm);
      await refresh();
      setAdminForm({
        tenantId: adminForm.tenantId,
        displayName: "",
        email: "",
        password: "CyberAw3hAdmin!2026",
        departmentName: "Administration"
      });
      setNotice(`${result.admin.displayName} can now sign in as a workspace manager.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to create workspace manager right now.");
    } finally {
      setIsCreatingManager(false);
    }
  }

  const totalUsers = institutions.reduce((total, institution) => total + institution.counts.users, 0);
  const totalCampaigns = institutions.reduce(
    (total, institution) => total + institution.counts.campaigns,
    0
  );

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Organization registry"
        description="Create and monitor customer organizations. Each workspace ID is unique and is used at sign-in."
      />

      <section className="metric-grid">
        <MetricCard label="Organizations" value={`${institutions.length}`} icon={Building2} tone="cyan" />
        <MetricCard label="Users" value={`${totalUsers}`} icon={UsersRound} tone="green" />
        <MetricCard label="Campaigns" value={`${totalCampaigns}`} icon={ShieldCheck} tone="blue" />
        <MetricCard label="Default Chips" value="5" icon={ShieldCheck} tone="violet" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Create Organization</span>
              <h2>Identity and defaults</h2>
            </div>
            <Plus size={22} />
          </div>
          <form className="form-stack" onSubmit={submit}>
            <input
              placeholder="Organization name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <input
              placeholder="Unique workspace ID, e.g. acme-u"
              value={form.institutionId}
              onChange={(event) =>
                setForm({ ...form, institutionId: event.target.value.toLowerCase() })
              }
            />
            <input
              placeholder="Workspace product name"
              value={form.productName}
              onChange={(event) => setForm({ ...form, productName: event.target.value })}
            />
            <div className="form-grid compact-form-grid">
              <input
                type="color"
                value={form.primaryColor}
                onChange={(event) => setForm({ ...form, primaryColor: event.target.value })}
              />
              <input
                type="color"
                value={form.accentColor}
                onChange={(event) => setForm({ ...form, accentColor: event.target.value })}
              />
            </div>
            <button
              aria-busy={isCreatingOrganization}
              className="gradient-button"
              disabled={isCreatingOrganization || !form.name.trim() || !form.institutionId.trim()}
              type="submit"
            >
              {isCreatingOrganization ? "Creating Organization..." : "Create Organization"}
            </button>
          </form>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">First Manager</span>
              <h2>Provision owner access</h2>
            </div>
            <KeyRound size={22} />
          </div>
          <form className="form-stack" onSubmit={submitAdmin}>
            <select
              value={adminForm.tenantId}
              onChange={(event) => setAdminForm({ ...adminForm, tenantId: event.target.value })}
            >
              <option value="">Choose organization</option>
              {institutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.name} ({institution.institutionId})
                </option>
              ))}
            </select>
            <input
              placeholder="Manager display name"
              value={adminForm.displayName}
              onChange={(event) => setAdminForm({ ...adminForm, displayName: event.target.value })}
            />
            <input
              placeholder="Manager email"
              value={adminForm.email}
              onChange={(event) => setAdminForm({ ...adminForm, email: event.target.value })}
            />
            <input
              placeholder="Department"
              value={adminForm.departmentName}
              onChange={(event) => setAdminForm({ ...adminForm, departmentName: event.target.value })}
            />
            <input
              placeholder="Temporary password"
              value={adminForm.password}
              onChange={(event) => setAdminForm({ ...adminForm, password: event.target.value })}
            />
            <button
              aria-busy={isCreatingManager}
              className="gradient-button"
              disabled={
                isCreatingManager ||
                !adminForm.tenantId ||
                !adminForm.displayName.trim() ||
                !adminForm.email.trim() ||
                !adminForm.password.trim()
              }
              type="submit"
            >
              {isCreatingManager ? "Creating Manager..." : "Create Manager"}
            </button>
          </form>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Registry</span>
              <h2>Active organizations</h2>
            </div>
            <Building2 size={22} />
          </div>
          <div className="module-list">
            {institutions.map((institution) => (
              <div className="content-module-row" key={institution.id}>
                <div>
                  <strong>{institution.name}</strong>
                  <span>ID: {institution.institutionId}</span>
                  <p>
                    {institution.counts.users} users, {institution.counts.departments} departments,
                    {" "}
                    {institution.counts.modules} modules
                  </p>
                </div>
                <div className="content-module-meta">
                  <span>{institution.branding?.productName ?? "CyberAw3h"}</span>
                  <strong>{institution.isPilot ? "PILOT" : "ACTIVE"}</strong>
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

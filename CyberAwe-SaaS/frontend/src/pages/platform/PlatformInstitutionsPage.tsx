import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { AlertTriangle, Building2, KeyRound, Plus, ShieldCheck, Trash2, UploadCloud, UsersRound } from "lucide-react";
import {
  type PlatformInstitution,
  type TenantSector,
  createInstitutionAdmin,
  createPlatformInstitution,
  eraseInstitution,
  getPlatformInstitutions,
  resetInstitutionAdminPassword,
  updatePlatformInstitution,
  uploadPlatformInstitutionLogo
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function PlatformInstitutionsPage({ token }: { token: string }) {
  const [institutions, setInstitutions] = useState<PlatformInstitution[]>([]);
  const [notice, setNotice] = useState("");
  const [isCreatingOrganization, setIsCreatingOrganization] = useState(false);
  const [isCreatingManager, setIsCreatingManager] = useState(false);
  const [isUpdatingOrganization, setIsUpdatingOrganization] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isResettingManager, setIsResettingManager] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [workspaceIdWarning, setWorkspaceIdWarning] = useState("");
  const [eraseForm, setEraseForm] = useState({ reason: "", confirmSlug: "" });
  const [form, setForm] = useState({
    name: "",
    institutionId: "",
    sector: "HIGHER_EDUCATION" as TenantSector,
    productName: "CyberAw3h",
    logoUrl: "",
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
  const [editForm, setEditForm] = useState({
    tenantId: "",
    name: "",
    institutionId: "",
    sector: "HIGHER_EDUCATION" as TenantSector,
    productName: "CyberAw3h",
    logoUrl: "",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30
  });
  const [resetForm, setResetForm] = useState({
    tenantId: "",
    email: "",
    password: "CyberAw3hReset!2026"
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
      const response = await createPlatformInstitution(token, {
        ...form,
        logoUrl: form.logoUrl.trim() || undefined
      });
      setInstitutions((current) => [response.institution, ...current]);
      setForm({ ...form, name: "", institutionId: "", sector: "HIGHER_EDUCATION", logoUrl: "" });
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

  async function submitOrganizationUpdate(event: FormEvent) {
    event.preventDefault();
    if (!editForm.tenantId) {
      setNotice("Choose an organization before saving changes.");
      return;
    }

    const currentInstitution = institutions.find((institution) => institution.id === editForm.tenantId);
    if (currentInstitution && currentInstitution.institutionId !== editForm.institutionId && !workspaceIdWarning) {
      setWorkspaceIdWarning(
        `Changing ${currentInstitution.institutionId} to ${editForm.institutionId} changes the sign-in workspace ID.`
      );
      return;
    }

    setNotice("");
    setWorkspaceIdWarning("");
    setIsUpdatingOrganization(true);

    try {
      const response = await updatePlatformInstitution(token, editForm.tenantId, {
        name: editForm.name,
        institutionId: editForm.institutionId,
        sector: editForm.sector,
        productName: editForm.productName,
        logoUrl: editForm.logoUrl,
        primaryColor: editForm.primaryColor,
        accentColor: editForm.accentColor,
        maxCyberChips: editForm.maxCyberChips,
        cyberChipRegenMinutes: editForm.cyberChipRegenMinutes
      });
      setInstitutions((current) =>
        current.map((institution) =>
          institution.id === response.institution.id ? response.institution : institution
        )
      );
      setNotice(`${response.institution.name} organization settings updated.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to update organization right now.");
    } finally {
      setIsUpdatingOrganization(false);
    }
  }

  async function handleEditLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editForm.tenantId) return;

    setNotice("");
    setIsUploadingLogo(true);

    try {
      const { branding } = await uploadPlatformInstitutionLogo(token, editForm.tenantId, file);
      setEditForm((current) => ({ ...current, logoUrl: branding.logoUrl ?? "" }));
      setInstitutions((current) =>
        current.map((institution) =>
          institution.id === editForm.tenantId ? { ...institution, branding } : institution
        )
      );
      setNotice("Logo uploaded. Save the organization to keep this version.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to upload logo right now.");
    } finally {
      setIsUploadingLogo(false);
    }
  }

  async function submitManagerPasswordReset(event: FormEvent) {
    event.preventDefault();
    if (!resetForm.tenantId) {
      setNotice("Choose an organization before resetting a manager password.");
      return;
    }

    setNotice("");
    setIsResettingManager(true);

    try {
      const result = await resetInstitutionAdminPassword(token, resetForm.tenantId, {
        email: resetForm.email,
        password: resetForm.password
      });
      setResetForm({ tenantId: resetForm.tenantId, email: "", password: "CyberAw3hReset!2026" });
      setNotice(`${result.admin.displayName}'s password was reset and active sessions were revoked.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to reset manager password right now.");
    } finally {
      setIsResettingManager(false);
    }
  }

  function chooseInstitutionForEdit(institution: PlatformInstitution) {
    setEditForm({
      tenantId: institution.id,
      name: institution.name,
      institutionId: institution.institutionId,
      sector: institution.sector,
      productName: institution.branding?.productName ?? "CyberAw3h",
      logoUrl: institution.branding?.logoUrl ?? "",
      primaryColor: institution.branding?.primaryColor ?? "#2563eb",
      accentColor: institution.branding?.accentColor ?? "#7c3aed",
      maxCyberChips: institution.maxCyberChips,
      cyberChipRegenMinutes: institution.cyberChipRegenMinutes
    });
    setResetForm((current) => ({ ...current, tenantId: institution.id }));
    setEraseForm({ reason: "", confirmSlug: "" });
  }

  async function submitErase(event: FormEvent) {
    event.preventDefault();
    const institution = institutions.find((item) => item.id === editForm.tenantId);
    if (!institution) return;

    if (eraseForm.confirmSlug !== institution.institutionId) {
      setNotice("Type the workspace ID exactly to confirm erasure.");
      return;
    }

    setNotice("");
    setIsErasing(true);

    try {
      const result = await eraseInstitution(token, institution.id, eraseForm.reason);
      setInstitutions((current) =>
        current.map((item) =>
          item.id === institution.id
            ? { ...item, erasedAt: result.institution.erasedAt, erasedReason: result.institution.erasedReason }
            : item
        )
      );
      setEraseForm({ reason: "", confirmSlug: "" });
      setNotice(
        `${institution.name} erased — ${result.institution.erasedUserCount} account(s) anonymized and signed out.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to erase this organization right now.");
    } finally {
      setIsErasing(false);
    }
  }

  const totalUsers = institutions.reduce((total, institution) => total + institution.counts.users, 0);
  const totalCampaigns = institutions.reduce(
    (total, institution) => total + institution.counts.campaigns,
    0
  );
  const activeInstitutions = institutions.filter((institution) => !institution.erasedAt);
  const selectedEditInstitution = institutions.find((institution) => institution.id === editForm.tenantId);
  const isEditingErasedInstitution = Boolean(selectedEditInstitution?.erasedAt);

  return (
    <>
      <PageHeader
        eyebrow="Operations"
        title="Organization registry"
        description="Create and monitor customer organizations. Each workspace ID is unique and is used at sign-in. Logos appear on the sign-in page after the workspace ID is resolved."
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
              <h2>Identity and branding</h2>
            </div>
            <Plus size={22} />
          </div>
          <form className="form-stack" onSubmit={submit}>
            <input
              placeholder="Organization name, e.g. Acme University"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <input
              placeholder="Unique workspace ID, e.g. acme-u"
              value={form.institutionId}
              onChange={(event) =>
                setForm({ ...form, institutionId: event.target.value.toLowerCase().replace(/\s/g, "") })
              }
            />
            <label className="field-label-stack">
              <span>Organization type</span>
              <select
                value={form.sector}
                onChange={(event) => setForm({ ...form, sector: event.target.value as TenantSector })}
              >
                <option value="HIGHER_EDUCATION">Higher Education</option>
                <option value="FINANCIAL_SERVICES">Financial Services</option>
                <option value="HEALTHCARE">Healthcare</option>
                <option value="GOVERNMENT">Government</option>
                <option value="CORPORATE">Corporate</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <input
              placeholder="Workspace product name, e.g. Acme CyberAw3h"
              value={form.productName}
              onChange={(event) => setForm({ ...form, productName: event.target.value })}
            />
            <label className="field-label-stack">
              <span>Logo URL (shown on sign-in page)</span>
              <input
                placeholder="https://acme.edu/assets/logo.png"
                type="url"
                value={form.logoUrl}
                onChange={(event) => setForm({ ...form, logoUrl: event.target.value })}
              />
            </label>
            {form.logoUrl.trim() ? (
              <div className="logo-preview-shell">
                <img
                  alt="Organization logo preview"
                  className="logo-preview-img"
                  src={form.logoUrl.trim()}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
              </div>
            ) : null}
            <div className="form-grid compact-form-grid">
              <label className="field-label-stack">
                <span>Primary colour</span>
                <input
                  type="color"
                  value={form.primaryColor}
                  onChange={(event) => setForm({ ...form, primaryColor: event.target.value })}
                />
              </label>
              <label className="field-label-stack">
                <span>Accent colour</span>
                <input
                  type="color"
                  value={form.accentColor}
                  onChange={(event) => setForm({ ...form, accentColor: event.target.value })}
                />
              </label>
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
              <span className="kicker">Organization CRUD</span>
              <h2>Edit registry record</h2>
            </div>
            <Building2 size={22} />
          </div>
          <form className="form-stack" onSubmit={submitOrganizationUpdate}>
            <select
              value={editForm.tenantId}
              onChange={(event) => {
                const institution = institutions.find((item) => item.id === event.target.value);
                if (institution) chooseInstitutionForEdit(institution);
              }}
            >
              <option value="">Choose organization</option>
              {institutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.name} ({institution.institutionId})
                </option>
              ))}
            </select>
            <input
              placeholder="Organization name"
              value={editForm.name}
              onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
            />
            <input
              placeholder="Workspace ID"
              value={editForm.institutionId}
              onChange={(event) => {
                setWorkspaceIdWarning("");
                setEditForm({ ...editForm, institutionId: event.target.value.toLowerCase() });
              }}
            />
            <label className="field-label-stack">
              <span>Organization type</span>
              <select
                value={editForm.sector}
                onChange={(event) => setEditForm({ ...editForm, sector: event.target.value as TenantSector })}
              >
                <option value="HIGHER_EDUCATION">Higher Education</option>
                <option value="FINANCIAL_SERVICES">Financial Services</option>
                <option value="HEALTHCARE">Healthcare</option>
                <option value="GOVERNMENT">Government</option>
                <option value="CORPORATE">Corporate</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <input
              placeholder="Workspace product name"
              value={editForm.productName}
              onChange={(event) => setEditForm({ ...editForm, productName: event.target.value })}
            />
            <label className="field-label-stack">
              <span>Logo URL</span>
              <input
                placeholder="https://org.edu/logo.png"
                type="url"
                value={editForm.logoUrl}
                onChange={(event) => setEditForm({ ...editForm, logoUrl: event.target.value })}
              />
            </label>
            <label className="field-label-stack">
              <span>
                <UploadCloud size={14} /> Or upload a logo file (PNG, JPEG, or WebP, up to 2MB)
                {isUploadingLogo ? " — uploading..." : ""}
              </span>
              <input
                accept="image/png,image/jpeg,image/webp"
                disabled={!editForm.tenantId || isUploadingLogo || isEditingErasedInstitution}
                id="edit-logo-file"
                onChange={handleEditLogoFile}
                type="file"
              />
              {!editForm.tenantId ? (
                <span className="field-hint">Choose an organization above first.</span>
              ) : null}
            </label>
            {editForm.logoUrl.trim() ? (
              <div className="logo-preview-shell">
                <img
                  alt="Organization logo preview"
                  className="logo-preview-img"
                  src={editForm.logoUrl.trim()}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
              </div>
            ) : null}
            <div className="form-grid compact-form-grid">
              <label className="field-label-stack">
                <span>Primary colour</span>
                <input
                  type="color"
                  value={editForm.primaryColor}
                  onChange={(event) => setEditForm({ ...editForm, primaryColor: event.target.value })}
                />
              </label>
              <label className="field-label-stack">
                <span>Accent colour</span>
                <input
                  type="color"
                  value={editForm.accentColor}
                  onChange={(event) => setEditForm({ ...editForm, accentColor: event.target.value })}
                />
              </label>
            </div>
            <button
              aria-busy={isUpdatingOrganization}
              className="secondary-action"
              disabled={
                isUpdatingOrganization || !editForm.tenantId || !editForm.name.trim() || isEditingErasedInstitution
              }
              type="submit"
            >
              {isUpdatingOrganization ? "Saving Organization..." : "Save Organization"}
            </button>
          </form>
          {workspaceIdWarning ? (
            <div className="notice warning">
              {workspaceIdWarning}
              <div className="confirmation-actions inline-actions">
                <button className="secondary-action" type="button" onClick={() => setWorkspaceIdWarning("")}>
                  Cancel
                </button>
                <button className="danger-action" type="button" onClick={submitOrganizationUpdate}>
                  Save Workspace ID
                </button>
              </div>
            </div>
          ) : null}

          {selectedEditInstitution && isEditingErasedInstitution ? (
            <div className="notice warning">
              <AlertTriangle size={16} /> This organization was erased
              {selectedEditInstitution.erasedReason ? ` — reason: "${selectedEditInstitution.erasedReason}"` : ""}.
              Its accounts are anonymized and can no longer sign in.
            </div>
          ) : null}

          {selectedEditInstitution && !isEditingErasedInstitution ? (
            <div className="danger-zone">
              <div className="danger-zone-heading">
                <AlertTriangle size={16} /> Erase organization
              </div>
              <p className="panel-copy">
                Anonymizes every user's name, email, and login for{" "}
                <strong>{selectedEditInstitution.name}</strong>, revokes all active sessions, and blocks sign-in.
                This does not delete historical records — evidence and audit rows are kept, but no longer
                identify anyone by name. This cannot be undone from this screen.
              </p>
              <form className="form-stack" onSubmit={submitErase}>
                <label className="field-label-stack">
                  <span>Reason for erasure (required)</span>
                  <textarea
                    placeholder="e.g. Customer offboarded, contract ended 2026-09-01"
                    rows={2}
                    value={eraseForm.reason}
                    onChange={(event) => setEraseForm({ ...eraseForm, reason: event.target.value })}
                  />
                </label>
                <label className="field-label-stack">
                  <span>
                    Type <strong>{selectedEditInstitution.institutionId}</strong> to confirm
                  </span>
                  <input
                    placeholder={selectedEditInstitution.institutionId}
                    value={eraseForm.confirmSlug}
                    onChange={(event) => setEraseForm({ ...eraseForm, confirmSlug: event.target.value })}
                  />
                </label>
                <button
                  aria-busy={isErasing}
                  className="danger-action"
                  disabled={
                    isErasing ||
                    eraseForm.reason.trim().length < 3 ||
                    eraseForm.confirmSlug !== selectedEditInstitution.institutionId
                  }
                  type="submit"
                >
                  <Trash2 size={16} /> {isErasing ? "Erasing..." : "Erase Organization"}
                </button>
              </form>
            </div>
          ) : null}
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
              {activeInstitutions.map((institution) => (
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
              type="email"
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
              type="password"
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

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Manager Recovery</span>
              <h2>Reset workspace manager</h2>
            </div>
            <KeyRound size={22} />
          </div>
          <form className="form-stack" onSubmit={submitManagerPasswordReset}>
            <select
              value={resetForm.tenantId}
              onChange={(event) => setResetForm({ ...resetForm, tenantId: event.target.value })}
            >
              <option value="">Choose organization</option>
              {activeInstitutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.name} ({institution.institutionId})
                </option>
              ))}
            </select>
            <input
              placeholder="Workspace manager email"
              type="email"
              value={resetForm.email}
              onChange={(event) => setResetForm({ ...resetForm, email: event.target.value })}
            />
            <input
              placeholder="New temporary password"
              type="password"
              value={resetForm.password}
              onChange={(event) => setResetForm({ ...resetForm, password: event.target.value })}
            />
            <button
              aria-busy={isResettingManager}
              className="secondary-action"
              disabled={
                isResettingManager ||
                !resetForm.tenantId ||
                !resetForm.email.trim() ||
                resetForm.password.trim().length < 8
              }
              type="submit"
            >
              {isResettingManager ? "Resetting Manager..." : "Reset Manager Password"}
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
            {institutions.length === 0 ? (
              <p className="panel-copy">No organizations registered yet. Create the first one above.</p>
            ) : (
              institutions.map((institution) => (
                <div className="content-module-row institution-row" key={institution.id}>
                  <div className="institution-row-brand">
                    {institution.branding?.logoUrl ? (
                      <img
                        alt={`${institution.name} logo`}
                        className="institution-row-logo"
                        src={institution.branding.logoUrl}
                        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ) : (
                      <div
                        className="institution-row-logo-placeholder"
                        style={{ backgroundColor: institution.branding?.primaryColor ?? "#2563eb" }}
                      >
                        {institution.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="institution-row-info">
                    <strong>{institution.name}</strong>
                    <span className="institution-row-id">{institution.institutionId}</span>
                    <p>
                      {institution.counts.users} users &middot; {institution.counts.departments} departments &middot; {institution.counts.modules} modules &middot; {institution.counts.campaigns} campaigns
                    </p>
                  </div>
                  <div className="content-module-meta">
                    <span>{institution.branding?.productName ?? "CyberAw3h"}</span>
                    <strong className={institution.erasedAt ? "status-erased" : institution.isPilot ? "status-pilot" : "status-active"}>
                      {institution.erasedAt ? "ERASED" : institution.isPilot ? "PILOT" : "ACTIVE"}
                    </strong>
                    <button
                      className="secondary-action compact-action"
                      type="button"
                      onClick={() => chooseInstitutionForEdit(institution)}
                    >
                      Manage
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}

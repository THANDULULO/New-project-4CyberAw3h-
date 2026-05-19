import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  FileText,
  Gauge,
  ShieldAlert,
  UsersRound
} from "lucide-react";
import {
  type ComplianceReportsResponse,
  type ExportFormat,
  exportComplianceReport,
  getComplianceReports
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

const exportFormats: ExportFormat[] = ["csv", "pdf", "xlsx"];

export function ReportsPage({ token }: { token: string }) {
  const [data, setData] = useState<ComplianceReportsResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [exportingId, setExportingId] = useState("");
  const [reportFormats, setReportFormats] = useState<Record<string, ExportFormat>>({});
  const evidenceEntries = useMemo(
    () => Object.entries(data?.riskModel?.evidenceCounts ?? {}),
    [data?.riskModel?.evidenceCounts]
  );
  const readyReports = data?.reports.filter((report) => report.status === "READY").length ?? 0;
  const readinessItems = [
    {
      label: "Campaign evidence",
      complete: (data?.summary.assignedTraining ?? 0) > 0,
      detail: `${data?.summary.assignedTraining ?? 0} assigned item(s)`
    },
    {
      label: "Risk model signals",
      complete: (data?.riskModel?.signalCount ?? 0) > 0,
      detail: `${data?.riskModel?.signalCount ?? 0} evidence signal(s)`
    },
    {
      label: "Department coverage",
      complete: (data?.summary.departments ?? 0) > 0,
      detail: `${data?.summary.departments ?? 0} department(s)`
    },
    {
      label: "Export packs",
      complete: readyReports > 0,
      detail: `${readyReports}/${data?.reports.length ?? 0} ready`
    }
  ];

  useEffect(() => {
    getComplianceReports(token)
      .then(setData)
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  function selectedReportFormat(reportId: string) {
    return reportFormats[reportId] ?? "csv";
  }

  async function downloadReport(reportId: string) {
    const format = selectedReportFormat(reportId);
    const exportKey = `${reportId}-${format}`;
    setExportingId(exportKey);
    setNotice("");

    try {
      const report = await exportComplianceReport(token, reportId, format);
      const blob = report.content;
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = report.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setNotice(`Downloaded ${report.fileName}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to export report.");
    } finally {
      setExportingId("");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Compliance Evidence"
        title="Reports and audit readiness"
        description="Operational reporting for campaigns, risk posture, assessment evidence, and governance review."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard
          label="Users"
          value={`${data?.summary.users ?? 0}`}
          icon={UsersRound}
          tone="cyan"
        />
        <MetricCard
          label="Campaigns"
          value={`${data?.summary.campaigns ?? 0}`}
          icon={FileText}
          tone="green"
        />
        <MetricCard
          label="Completion"
          value={`${data?.summary.completionRate ?? 0}%`}
          icon={BarChart3}
          tone="blue"
        />
        <MetricCard
          label="Average Risk"
          value={data?.summary.averageRisk === null ? "None" : `${data?.summary.averageRisk ?? 0}/100`}
          icon={ShieldAlert}
          tone="violet"
        />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Executive Evidence Brief</span>
              <h2>Report readiness cockpit</h2>
            </div>
            <Gauge size={22} />
          </div>
          <div className="readiness-check-grid">
            {readinessItems.map((item) => (
              <div className={item.complete ? "readiness-check is-complete" : "readiness-check"} key={item.label}>
                <CheckCircle2 size={18} />
                <span>{item.label}</span>
                <strong>{item.detail}</strong>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Evidence</span>
              <h2>{data?.riskModel?.confidence ?? "No"} confidence</h2>
            </div>
            <Cpu size={22} />
          </div>
          <div className="evidence-list">
            {evidenceEntries.length === 0 ? (
              <p className="panel-copy">Evidence counters appear once adaptive signals exist.</p>
            ) : (
              evidenceEntries.map(([source, count]) => (
                <div className="evidence-row" key={source}>
                  <span>
                    <Database size={14} />
                    {formatEvidenceSource(source)}
                  </span>
                  <strong>{count}</strong>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Evidence Library</span>
              <h2>Available report packs</h2>
            </div>
            <Download size={22} />
          </div>
          <div className="module-list">
            {(data?.reports ?? []).map((report) => (
              <div className="content-module-row" key={report.id}>
                <div>
                  <strong>{report.title}</strong>
                  <span>{report.format}</span>
                  <p>{report.description}</p>
                </div>
                <div className="content-module-meta">
                  <strong>{report.status.replace(/_/g, " ")}</strong>
                  <div className="export-format-control">
                    <select
                      aria-label={`${report.title} export format`}
                      disabled={exportingId.startsWith(`${report.id}-`)}
                      onChange={(event) =>
                        setReportFormats((current) => ({
                          ...current,
                          [report.id]: event.target.value as ExportFormat
                        }))
                      }
                      value={selectedReportFormat(report.id)}
                    >
                      {exportFormats.map((format) => (
                        <option key={format} value={format}>
                          {format.toUpperCase()}
                        </option>
                      ))}
                    </select>
                    <button
                      className="secondary-action"
                      disabled={exportingId.startsWith(`${report.id}-`)}
                      onClick={() => void downloadReport(report.id)}
                      type="button"
                    >
                      <Download size={16} />
                      {exportingId.startsWith(`${report.id}-`) ? "Exporting" : "Export"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {data && data.reports.length === 0 ? (
              <div className="empty-state compact">
                <FileText size={24} />
                <strong>No report packs yet</strong>
                <span>Report packs appear as training, risk, and audit evidence is collected.</span>
              </div>
            ) : null}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Risk Register</span>
              <h2>Highest topics</h2>
            </div>
            <ShieldAlert size={22} />
          </div>
          <div className="risk-list">
            {(data?.highRiskTopics ?? []).map((risk) => (
              <div className="risk-item" key={risk.id}>
                <span>{risk.topic}</span>
                <strong>{risk.score}</strong>
              </div>
            ))}
            {data && data.highRiskTopics.length === 0 ? (
              <p className="panel-copy">No risk scores yet. Run baseline assessments to populate this report.</p>
            ) : null}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Executive Snapshot</span>
              <h2>Board-ready summary</h2>
            </div>
            <FileText size={22} />
          </div>
          <div className="report-summary-list">
            <div>
              <span>Assigned training</span>
              <strong>{data?.summary.assignedTraining ?? 0}</strong>
            </div>
            <div>
              <span>Completed training</span>
              <strong>{data?.summary.completedTraining ?? 0}</strong>
            </div>
            <div>
              <span>Departments covered</span>
              <strong>{data?.summary.departments ?? 0}</strong>
            </div>
            <div>
              <span>Average human risk</span>
              <strong>
                {data?.summary.averageRisk === null ? "No baseline" : `${data?.summary.averageRisk ?? 0}/100`}
              </strong>
            </div>
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Assessment Evidence</span>
              <h2>Recent baseline results</h2>
            </div>
            <BarChart3 size={22} />
          </div>
          <div className="module-list">
            {(data?.recentAssessmentResults ?? []).length === 0 ? (
              <p className="panel-copy">Baseline assessment results will appear here as users complete them.</p>
            ) : (
              data?.recentAssessmentResults.map((result) => (
                <div className="content-module-row" key={result.id}>
                  <div>
                    <strong>{result.user.displayName}</strong>
                    <span>{result.user.email}</span>
                    <p>{new Date(result.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="content-module-meta">
                    <strong>{result.score}%</strong>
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

function formatEvidenceSource(source: string) {
  return source
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

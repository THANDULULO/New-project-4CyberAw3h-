import { useEffect, useState } from "react";
import { BarChart3, Download, FileText, ShieldAlert, UsersRound } from "lucide-react";
import {
  type ComplianceReportsResponse,
  exportComplianceReport,
  getComplianceReports
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function ReportsPage({ token }: { token: string }) {
  const [data, setData] = useState<ComplianceReportsResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [exportingId, setExportingId] = useState("");

  useEffect(() => {
    getComplianceReports(token)
      .then(setData)
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function downloadReport(reportId: string) {
    setExportingId(reportId);
    setNotice("");

    try {
      const report = await exportComplianceReport(token, reportId);
      const blob = new Blob([report.content], { type: "text/csv;charset=utf-8" });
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
                  <button
                    className="secondary-action"
                    disabled={exportingId === report.id}
                    onClick={() => void downloadReport(report.id)}
                    type="button"
                  >
                    <Download size={16} />
                    {exportingId === report.id ? "Exporting" : "Export CSV"}
                  </button>
                </div>
              </div>
            ))}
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

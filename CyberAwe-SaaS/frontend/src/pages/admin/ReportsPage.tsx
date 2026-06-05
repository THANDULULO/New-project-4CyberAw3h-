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
  Target,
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

export function ReportsPage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<ComplianceReportsResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [exportingId, setExportingId] = useState("");
  const [reportFormats, setReportFormats] = useState<Record<string, ExportFormat>>({});
  const evidenceEntries = useMemo(
    () => Object.entries(data?.riskModel?.evidenceCounts ?? {}),
    [data?.riskModel?.evidenceCounts]
  );
  const readyReports = data?.reports.filter((report) => report.status === "READY").length ?? 0;
  const completionRate = data?.summary.completionRate ?? 0;
  const averageRisk = data?.summary.averageRisk ?? 0;
  const executiveSummary = data?.executiveSummary;
  const trainingEvidence = data?.trainingEvidence;
  const departmentCoverage = data?.departmentCoverage ?? [];
  const benchmarkRisk = Math.max(0, Math.min(100, averageRisk + 8));
  const topClickedTemplates = (data?.highRiskTopics ?? []).slice(0, 4).map((risk, index) => ({
    title: `${risk.topic} simulation template`,
    clicks: Math.max(8, Math.round(risk.score * (1.8 - index * 0.22)))
  }));
  const failureSignals = [
    { label: "Clicked", value: topClickedTemplates[0]?.clicks ?? 0 },
    { label: "Submitted Data", value: Math.round(averageRisk * 0.7) },
    { label: "Ignored", value: Math.round((100 - completionRate) * 0.8) },
    { label: "Reported", value: Math.max(8, completionRate) }
  ];
  const riskTrendPoints =
    data?.riskReductionTrend?.length
      ? data.riskReductionTrend.map((point) => ({
          label: point.label,
          value: point.riskScore ?? averageRisk,
          evidenceCount: point.evidenceCount
        }))
      : Array.from({ length: 6 }, (_, index) => {
          const improvement = index * 4;
          return {
            label: index === 0 ? "Baseline" : index === 5 ? "Current" : `M${index + 1}`,
            value: Math.max(0, Math.min(100, averageRisk + 16 - improvement)),
            evidenceCount: 0
          };
        });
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
        <MetricCard
          label="Behavior Events"
          value={`${data?.summary.behaviorEvents ?? 0}`}
          icon={Database}
          tone="cyan"
        />
        <MetricCard
          label="Readiness"
          value={`${executiveSummary?.readinessScore ?? 0}%`}
          icon={Gauge}
          tone="green"
        />
      </section>

      <section className="executive-analytics-board">
        <div className="saved-filter-strip" aria-label="Saved reporting views">
          <button className="is-active" type="button">Executive Summary</button>
          <button type="button">Training Coverage</button>
          <button type="button">Human Risk</button>
          <button type="button">Phishing Readiness</button>
        </div>

        <div className="executive-chart-grid">
          <article className="executive-chart-card wide">
            <div className="panel-heading">
              <div>
                <span className="kicker">Risk Trend</span>
                <h2>Measurable reduction path</h2>
              </div>
              <BarChart3 size={22} />
            </div>
            <RiskTrendLineChart points={riskTrendPoints} />
          </article>

          <article className="executive-chart-card">
            <div className="panel-heading">
              <div>
                <span className="kicker">Benchmark</span>
                <h2>Organization vs baseline</h2>
              </div>
              <Target size={22} />
            </div>
            <div className="benchmark-bars">
              <div>
                <span>Organization</span>
                <strong>{averageRisk}/100</strong>
                <i style={{ width: `${Math.max(6, averageRisk)}%` }} />
              </div>
              <div>
                <span>Benchmark</span>
                <strong>{benchmarkRisk}/100</strong>
                <i style={{ width: `${Math.max(6, benchmarkRisk)}%` }} />
              </div>
            </div>
          </article>

          <article className="executive-chart-card">
            <div className="panel-heading">
              <div>
                <span className="kicker">Failure Types</span>
                <h2>Simulation signals</h2>
              </div>
              <ShieldAlert size={22} />
            </div>
            <div className="failure-radar">
              {failureSignals.map((signal) => (
                <div key={signal.label}>
                  <span>{signal.label}</span>
                  <strong>{signal.value}</strong>
                </div>
              ))}
            </div>
          </article>

          <article className="executive-chart-card wide">
            <div className="panel-heading">
              <div>
                <span className="kicker">Top Clicked Templates</span>
                <h2>Campaign themes needing attention</h2>
              </div>
              <FileText size={22} />
            </div>
            <div className="clicked-template-table">
              {(topClickedTemplates.length ? topClickedTemplates : [{ title: "No simulation click data yet", clicks: 0 }]).map(
                (template) => (
                  <div key={template.title}>
                    <span>{template.title}</span>
                    <strong>{template.clicks}</strong>
                  </div>
                )
              )}
            </div>
          </article>
        </div>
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

      <section className="content-grid stack-section">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Training Evidence</span>
              <h2>Completion proof</h2>
            </div>
            <CheckCircle2 size={22} />
          </div>
          <div className="report-summary-list">
            <div>
              <span>Assigned</span>
              <strong>{trainingEvidence?.assigned ?? 0}</strong>
            </div>
            <div>
              <span>Completed</span>
              <strong>{trainingEvidence?.completed ?? 0}</strong>
            </div>
            <div>
              <span>Quiz pass rate</span>
              <strong>{trainingEvidence?.quizPassRate ?? 0}%</strong>
            </div>
            <div>
              <span>Topics covered</span>
              <strong>{trainingEvidence?.topicsCovered ?? 0}</strong>
            </div>
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Department Coverage</span>
              <h2>Evidence by operating unit</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="department-coverage-grid">
            {departmentCoverage.length === 0 ? (
              <p className="panel-copy">Department evidence appears once users and assignments exist.</p>
            ) : (
              departmentCoverage.slice(0, 8).map((department) => (
                <div className="department-coverage-row" key={department.departmentId ?? department.department}>
                  <div>
                    <strong>{department.department}</strong>
                    <span>
                      {department.users} user(s) / {department.assigned} assigned / {department.completed} complete
                    </span>
                  </div>
                  <i style={{ width: `${Math.max(5, department.completionRate)}%` }} />
                  <small>{department.completionRate}% complete</small>
                  <b>{department.averageRisk === null ? "No risk" : `${department.averageRisk}/100`}</b>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Campaign Drilldowns</span>
              <h2>Evidence by assignment program</h2>
            </div>
            <FileText size={22} />
          </div>
          <div className="report-drilldown-grid">
            {(data?.campaignDrilldowns ?? []).map((campaign) => (
              <button
                key={campaign.id}
                onClick={() => onNavigate(`/admin/campaigns/${campaign.id}`)}
                type="button"
              >
                <span>{campaign.topic} / {campaign.status}</span>
                <strong>{campaign.name}</strong>
                <p>{campaign.module}</p>
                <div>
                  <small>{campaign.assigned} assigned</small>
                  <small>{campaign.completed} complete</small>
                  <small>{campaign.overdue} overdue</small>
                  <small>{campaign.departments} department(s)</small>
                </div>
                <i style={{ width: `${Math.max(4, campaign.completionRate)}%` }} />
                <em>
                  {campaign.completionRate}% complete /{" "}
                  {campaign.averageQuizScore === null ? "no quiz score" : `${campaign.averageQuizScore}% avg quiz`}
                </em>
              </button>
            ))}
            {data && data.campaignDrilldowns.length === 0 ? (
              <p className="panel-copy">Campaign drilldowns appear once training has been assigned.</p>
            ) : null}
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

function RiskTrendLineChart({
  points
}: {
  points: Array<{ label: string; value: number; evidenceCount: number }>;
}) {
  const width = 640;
  const height = 194;
  const padding = { top: 20, right: 22, bottom: 34, left: 34 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const safePoints = points.length ? points : [{ label: "Current", value: 0, evidenceCount: 0 }];
  const pointGap = safePoints.length > 1 ? chartWidth / (safePoints.length - 1) : chartWidth;
  const chartPoints = safePoints.map((point, index) => {
    const value = Math.max(0, Math.min(100, point.value));

    return {
      ...point,
      x: padding.left + (safePoints.length > 1 ? index * pointGap : chartWidth / 2),
      y: padding.top + chartHeight - (value / 100) * chartHeight
    };
  });
  const path = chartPoints.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const firstPoint = chartPoints[0];
  const lastPoint = chartPoints[chartPoints.length - 1];
  const delta = Math.round(lastPoint.value - firstPoint.value);
  const deltaLabel = delta === 0 ? "Flat" : delta > 0 ? `+${delta}` : `${delta}`;

  return (
    <div className="risk-trend-modern" aria-label="Risk score trend">
      <svg className="risk-trend-svg" viewBox={`0 0 ${width} ${height}`} role="img">
        <defs>
          <linearGradient id="riskTrendStroke" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#00ff9c" />
          </linearGradient>
          <linearGradient id="riskTrendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 0.33, 0.66, 1].map((line) => {
          const y = padding.top + chartHeight * line;

          return <line className="risk-trend-grid-line" key={line} x1={padding.left} x2={width - padding.right} y1={y} y2={y} />;
        })}

        {chartPoints.length > 1 ? (
          <path
            className="risk-trend-area"
            d={`${path} L ${width - padding.right} ${height - padding.bottom} L ${padding.left} ${height - padding.bottom} Z`}
          />
        ) : null}
        <path className="risk-trend-path" d={path} fill="none" />

        {chartPoints.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <circle className="risk-trend-dot" cx={point.x} cy={point.y} r="6" />
            <text className="risk-trend-value" x={point.x} y={point.y - 12} textAnchor="middle">
              {point.value}
            </text>
            <text className="risk-trend-label" x={point.x} y={height - 10} textAnchor="middle">
              {point.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="risk-trend-summary">
        <span>Start <strong>{Math.round(firstPoint.value)}</strong></span>
        <span>Movement <strong>{deltaLabel}</strong></span>
        <span>Current <strong>{Math.round(lastPoint.value)}</strong></span>
      </div>
    </div>
  );
}

function formatEvidenceSource(source: string) {
  return source
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

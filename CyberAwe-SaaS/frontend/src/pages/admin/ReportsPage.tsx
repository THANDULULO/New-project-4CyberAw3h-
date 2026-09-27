import { type CSSProperties, useEffect, useMemo, useState } from "react";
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
  const [deptSortBy, setDeptSortBy] = useState<"completion" | "risk" | "users">("completion");
  const [deptSortAsc, setDeptSortAsc] = useState(false);
  const [reportView, setReportView] = useState<"executive" | "training" | "risk" | "phishing">("executive");
  const evidenceEntries = useMemo(
    () => Object.entries(data?.riskModel?.evidenceCounts ?? {}),
    [data?.riskModel?.evidenceCounts]
  );
  const readyReports = data?.reports.filter((report) => report.status === "READY").length ?? 0;
  const completionRate = data?.summary.completionRate ?? 0;
  const averageRisk = data?.summary.averageRisk ?? 0;
  const executiveSummary = data?.executiveSummary;
  const trainingEvidence = data?.trainingEvidence;
  const departmentCoverage = useMemo(() => {
    const raw = data?.departmentCoverage ?? [];
    return [...raw].sort((a, b) => {
      let va = 0, vb = 0;
      if (deptSortBy === "completion") { va = a.completionRate; vb = b.completionRate; }
      else if (deptSortBy === "risk") { va = a.averageRisk ?? 0; vb = b.averageRisk ?? 0; }
      else { va = a.users; vb = b.users; }
      return deptSortAsc ? va - vb : vb - va;
    });
  }, [data?.departmentCoverage, deptSortBy, deptSortAsc]);
  const topRiskAreas = (data?.highRiskTopics ?? []).slice(0, 4).map((risk) => ({
    title: risk.topic,
    score: risk.score
  }));
  const hasSimulationSignals = (data?.summary.behaviorEvents ?? 0) > 0;
  const riskTrendPoints = data?.riskReductionTrend?.length
    ? data.riskReductionTrend.map((point) => ({
        label: point.label,
        value: point.riskScore ?? averageRisk,
        evidenceCount: point.evidenceCount
      }))
    : [];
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
          value={executiveSummary?.readinessScore == null ? "—" : `${executiveSummary.readinessScore}%`}
          icon={Gauge}
          tone="green"
        />
      </section>

      <section className="report-chart-section">
        {reportView === "executive" ? (
          <>
            <div className="report-chart-row">
              <div className="report-chart-card">
                <span className="report-chart-kicker">Training Completion</span>
                <p className="report-chart-title">Overall progress</p>
                <DonutChart value={completionRate} color="donut-green" label="Completed" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Human Risk</span>
                <p className="report-chart-title">Average posture</p>
                <DonutChart value={averageRisk} color="donut-violet" label="Risk score" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Audit Readiness</span>
                <p className="report-chart-title">Evidence quality</p>
                <DonutChart value={executiveSummary?.readinessScore ?? 0} color="donut-cyan" label={executiveSummary?.readinessScore == null ? "No activity yet" : "Ready"} />
              </div>
            </div>
            <div className="report-chart-row">
              <div className="report-chart-card span-2">
                <span className="report-chart-kicker">High Risk Topics</span>
                <p className="report-chart-title">Areas needing attention</p>
                {(data?.highRiskTopics ?? []).length > 0 ? (
                  <HBarChart
                    color="hbar-violet"
                    items={(data?.highRiskTopics ?? []).slice(0, 6).map((risk) => ({ label: risk.topic, value: risk.score }))}
                  />
                ) : <p className="panel-copy">Run assessments to surface risk topics.</p>}
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Evidence Signals</span>
                <p className="report-chart-title">Activity counts</p>
                <div className="report-stat-row">
                  <div className="report-stat-item"><span>Assigned</span><strong>{data?.summary.assignedTraining ?? 0}</strong></div>
                  <div className="report-stat-item"><span>Completed</span><strong>{data?.summary.completedTraining ?? 0}</strong></div>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {reportView === "training" ? (
          <>
            <div className="report-chart-row">
              <div className="report-chart-card">
                <span className="report-chart-kicker">Completion</span>
                <p className="report-chart-title">Training rate</p>
                <DonutChart value={completionRate} color="donut-green" label="Completed" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Assessment</span>
                <p className="report-chart-title">Quiz pass rate</p>
                <DonutChart value={trainingEvidence?.quizPassRate ?? 0} color="donut-cyan" label="Pass rate" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Coverage</span>
                <p className="report-chart-title">Training scope</p>
                <div className="report-stat-row">
                  <div className="report-stat-item"><span>Topics</span><strong>{trainingEvidence?.topicsCovered ?? 0}</strong></div>
                  <div className="report-stat-item"><span>Depts</span><strong>{data?.summary.departments ?? 0}</strong></div>
                </div>
              </div>
            </div>
            <div className="report-chart-row">
              <div className="report-chart-card span-2">
                <span className="report-chart-kicker">Department Coverage</span>
                <p className="report-chart-title">Completion by unit</p>
                {departmentCoverage.length > 0 ? (
                  <HBarChart
                    color="hbar-green"
                    items={departmentCoverage.slice(0, 6).map((dept) => ({ label: dept.department, value: dept.completionRate }))}
                  />
                ) : <p className="panel-copy">Department coverage appears once training is assigned.</p>}
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Training Volume</span>
                <p className="report-chart-title">Assigned vs completed</p>
                <div className="report-stat-row">
                  <div className="report-stat-item"><span>Assigned</span><strong>{trainingEvidence?.assigned ?? 0}</strong></div>
                  <div className="report-stat-item"><span>Completed</span><strong>{trainingEvidence?.completed ?? 0}</strong></div>
                </div>
              </div>
            </div>
          </>
        ) : null}

        {reportView === "risk" ? (
          <>
            <div className="report-chart-row cols-2">
              <div className="report-chart-card">
                <span className="report-chart-kicker">Risk Posture</span>
                <p className="report-chart-title">Average risk score</p>
                <DonutChart value={averageRisk} color="donut-rose" label="Risk / 100" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Top Risks</span>
                <p className="report-chart-title">Areas needing attention</p>
                {topRiskAreas.length > 0 ? (
                  <HBarChart
                    color="hbar-rose"
                    items={topRiskAreas.map((area) => ({ label: area.title, value: area.score }))}
                  />
                ) : <p className="panel-copy">Risk areas appear after baseline assessments.</p>}
              </div>
            </div>
            {riskTrendPoints.length > 0 ? (
              <div className="report-chart-row cols-1">
                <div className="report-chart-card">
                  <span className="report-chart-kicker">Risk Reduction Trend</span>
                  <p className="report-chart-title">Score over time — lower is better</p>
                  <SparklineChart
                    color="hbar-violet"
                    points={riskTrendPoints.map((p) => ({ label: p.label, value: p.value }))}
                  />
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {reportView === "phishing" ? (
          <>
            <div className="report-chart-row">
              <div className="report-chart-card">
                <span className="report-chart-kicker">Simulation Activity</span>
                <p className="report-chart-title">Behavior signals</p>
                <div className="report-stat-row">
                  <div className="report-stat-item"><span>Events</span><strong>{data?.summary.behaviorEvents ?? 0}</strong></div>
                  <div className="report-stat-item"><span>Depts</span><strong>{data?.summary.departments ?? 0}</strong></div>
                </div>
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Training Response</span>
                <p className="report-chart-title">Post-simulation completion</p>
                <DonutChart value={completionRate} color="donut-amber" label="Completed" />
              </div>
              <div className="report-chart-card">
                <span className="report-chart-kicker">Coverage</span>
                <p className="report-chart-title">Learner assignment</p>
                <div className="report-stat-row">
                  <div className="report-stat-item"><span>Assigned</span><strong>{data?.summary.assignedTraining ?? 0}</strong></div>
                  <div className="report-stat-item"><span>Done</span><strong>{data?.summary.completedTraining ?? 0}</strong></div>
                </div>
              </div>
            </div>
            {(data?.campaignDrilldowns ?? []).length > 0 ? (
              <div className="report-chart-row cols-1">
                <div className="report-chart-card">
                  <span className="report-chart-kicker">Campaign Performance</span>
                  <p className="report-chart-title">Completion rate by program</p>
                  <HBarChart
                    color="hbar-amber"
                    items={(data?.campaignDrilldowns ?? []).slice(0, 6).map((c) => ({ label: c.name, value: c.completionRate }))}
                  />
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>

      <section className="executive-analytics-board">
        <div className="saved-filter-strip" aria-label="Saved reporting views">
          <button className={reportView === "executive" ? "is-active" : ""} type="button" onClick={() => setReportView("executive")}>Executive Summary</button>
          <button className={reportView === "training" ? "is-active" : ""} type="button" onClick={() => setReportView("training")}>Training Coverage</button>
          <button className={reportView === "risk" ? "is-active" : ""} type="button" onClick={() => setReportView("risk")}>Human Risk</button>
          <button className={reportView === "phishing" ? "is-active" : ""} type="button" onClick={() => setReportView("phishing")}>Phishing Readiness</button>
        </div>

        <div className="executive-chart-grid">
          {(reportView === "executive" || reportView === "risk") ? (
            <article className="executive-chart-card wide">
              <div className="panel-heading">
                <div>
                  <span className="kicker">Risk Trend</span>
                  <h2>Measurable reduction path</h2>
                </div>
                <BarChart3 size={22} />
              </div>
              {riskTrendPoints.length > 0 ? (
                <>
                  <div className="risk-trend-line" aria-label="Risk score trend">
                    {riskTrendPoints.map((point, index) => (
                      <span
                        key={`${point.label}-${index}`}
                        style={{ "--point": point.value, "--index": index } as CSSProperties}
                      >
                        {point.value}
                      </span>
                    ))}
                  </div>
                  <div className="trend-axis">
                    <span>{riskTrendPoints[0]?.label ?? "Baseline"}</span>
                    <span>{riskTrendPoints[riskTrendPoints.length - 1]?.label ?? "Current"}</span>
                  </div>
                </>
              ) : (
                <p className="panel-copy">Risk reduction trend appears once users complete assessments over time.</p>
              )}
            </article>
          ) : null}

          {(reportView === "executive" || reportView === "risk") ? (
            <article className="executive-chart-card">
              <div className="panel-heading">
                <div>
                  <span className="kicker">Risk Score</span>
                  <h2>Current workspace posture</h2>
                </div>
                <Target size={22} />
              </div>
              {averageRisk > 0 ? (
                <div className="benchmark-bars">
                  <div>
                    <span>Average risk</span>
                    <strong>{averageRisk}/100</strong>
                    <i style={{ width: `${Math.max(6, averageRisk)}%` }} />
                  </div>
                  <div>
                    <span>Completion</span>
                    <strong>{completionRate}%</strong>
                    <i style={{ width: `${Math.max(6, completionRate)}%` }} />
                  </div>
                </div>
              ) : (
                <p className="panel-copy">Risk scores appear once users complete baseline assessments.</p>
              )}
            </article>
          ) : null}

          {(reportView === "executive" || reportView === "phishing") ? (
            <article className="executive-chart-card">
              <div className="panel-heading">
                <div>
                  <span className="kicker">Behavior Events</span>
                  <h2>Platform activity signals</h2>
                </div>
                <ShieldAlert size={22} />
              </div>
              {hasSimulationSignals ? (
                <div className="failure-radar">
                  <div>
                    <span>Total events</span>
                    <strong>{data?.summary.behaviorEvents ?? 0}</strong>
                  </div>
                  <div>
                    <span>Training assigned</span>
                    <strong>{data?.summary.assignedTraining ?? 0}</strong>
                  </div>
                  <div>
                    <span>Completed</span>
                    <strong>{data?.summary.completedTraining ?? 0}</strong>
                  </div>
                  <div>
                    <span>Departments</span>
                    <strong>{data?.summary.departments ?? 0}</strong>
                  </div>
                </div>
              ) : (
                <p className="panel-copy">Behavior signals appear once users interact with training and simulations.</p>
              )}
            </article>
          ) : null}

          {(reportView === "executive" || reportView === "phishing" || reportView === "risk") ? (
            <article className="executive-chart-card wide">
              <div className="panel-heading">
                <div>
                  <span className="kicker">High Risk Areas</span>
                  <h2>Topics needing attention</h2>
                </div>
                <FileText size={22} />
              </div>
              <div className="clicked-template-table">
                {topRiskAreas.length > 0 ? topRiskAreas.map((area) => (
                  <div key={area.title}>
                    <span>{area.title}</span>
                    <strong>{area.score}/100</strong>
                  </div>
                )) : (
                  <p className="panel-copy">High risk areas appear once baseline assessments are completed.</p>
                )}
              </div>
            </article>
          ) : null}
        </div>
      </section>

      {(reportView === "executive" || reportView === "risk" || reportView === "training") ? (
        <section className="content-grid">
          {(reportView === "executive" || reportView === "risk") ? (
            <>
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
            </>
          ) : null}

          {(reportView === "training" || reportView === "executive") ? (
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
          ) : null}
        </section>
      ) : null}

      {(reportView === "training" || reportView === "executive") ? (
        <section className="content-grid stack-section">
          <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Department Coverage</span>
              <h2>Evidence by operating unit</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="dept-sort-bar">
            <span>Sort by:</span>
            {(["completion", "risk", "users"] as const).map((col) => (
              <button
                key={col}
                type="button"
                className={deptSortBy === col ? "dept-sort-btn is-active" : "dept-sort-btn"}
                onClick={() => {
                  if (deptSortBy === col) setDeptSortAsc((a) => !a);
                  else { setDeptSortBy(col); setDeptSortAsc(false); }
                }}
              >
                {col === "completion" ? "Completion" : col === "risk" ? "Risk" : "Users"}
                {deptSortBy === col ? (deptSortAsc ? " ↑" : " ↓") : ""}
              </button>
            ))}
          </div>
          <div className="department-coverage-grid">
            {departmentCoverage.length === 0 ? (
              <p className="panel-copy">Department evidence appears once users and assignments exist.</p>
            ) : (
              departmentCoverage.slice(0, 10).map((department) => (
                <div className="department-coverage-row" key={department.departmentId ?? department.department}>
                  <div className="dept-coverage-name">
                    <strong>{department.department}</strong>
                    <span>{department.users} people / {department.assigned} assigned</span>
                  </div>
                  <div className="dept-coverage-bar-wrap">
                    <div className="dept-coverage-bar">
                      <div
                        className="dept-coverage-bar-fill"
                        style={{ width: `${Math.max(3, department.completionRate)}%` }}
                      />
                    </div>
                    <span className="dept-coverage-pct">{department.completionRate}%</span>
                  </div>
                  <b className={department.averageRisk !== null && department.averageRisk >= 60 ? "risk-score-high" : department.averageRisk !== null && department.averageRisk >= 30 ? "risk-score-medium" : "risk-score-low"}>
                    {department.averageRisk === null ? "—" : `${department.averageRisk}/100`}
                  </b>
                </div>
              ))
            )}
          </div>
          </article>
        </section>
      ) : null}

      {(reportView === "training" || reportView === "phishing" || reportView === "executive") ? (
        <section className="stack-section">
          <article className="glass-panel">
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
      ) : null}

      {(reportView === "phishing" || reportView === "executive" || reportView === "risk") ? (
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

        {(reportView === "executive" || reportView === "risk") ? (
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
        ) : null}
        </section>
      ) : null}

      {(reportView === "executive" || reportView === "risk") ? (
        <section className="content-grid stack-section">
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
      ) : null}
    </>
  );
}

function formatEvidenceSource(source: string) {
  return source
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function DonutChart({
  value,
  max = 100,
  color,
  label
}: {
  value: number;
  max?: number;
  color: string;
  label: string;
}) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(1, max > 0 ? value / max : 0);
  const dash = circ * pct;

  return (
    <div className="report-donut-wrap">
      <svg className="report-donut-svg" viewBox="0 0 100 100">
        <circle className="report-donut-track" cx="50" cy="50" r={r} />
        <circle
          className={`report-donut-fill ${color}`}
          cx="50" cy="50" r={r}
          strokeDasharray={`${dash} ${circ}`}
          strokeDashoffset="0"
        />
      </svg>
      <div className="report-donut-label">
        <strong>{value}{max === 100 ? "%" : `/${max}`}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

function HBarChart({
  items,
  color
}: {
  items: { label: string; value: number; max?: number }[];
  color: string;
}) {
  return (
    <div className="report-hbar-chart">
      {items.map((item) => {
        const max = item.max ?? 100;
        const pct = max > 0 ? Math.min(100, Math.round((item.value / max) * 100)) : 0;
        return (
          <div className="report-hbar-row" key={item.label}>
            <span className="report-hbar-label">{item.label}</span>
            <div className="report-hbar-track">
              <div className={`report-hbar-fill ${color}`} style={{ width: `${Math.max(2, pct)}%` }} />
            </div>
            <span className="report-hbar-value">{item.value}{max === 100 ? "%" : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

function SparklineChart({
  points,
  color
}: {
  points: { label: string; value: number }[];
  color: string;
}) {
  const maxVal = Math.max(...points.map((p) => p.value), 1);

  return (
    <div className="report-sparkline">
      {points.map((pt, i) => (
        <div className="report-spark-col" key={`${pt.label}-${i}`}>
          <span className="report-spark-value">{pt.value}</span>
          <div
            className={`report-spark-bar ${color}`}
            style={{ height: `${Math.max(8, (pt.value / maxVal) * 70)}px` }}
          />
          <span className="report-spark-label">{pt.label}</span>
        </div>
      ))}
    </div>
  );
}

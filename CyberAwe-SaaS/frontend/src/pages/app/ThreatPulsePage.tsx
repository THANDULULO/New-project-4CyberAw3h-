import { useEffect, useMemo, useState } from "react";
import { BookOpen, Filter, Flame, Gamepad2, MailWarning, Radar, ShieldAlert, Target } from "lucide-react";
import { type AdaptiveFeed, type LoginResponse, getAdaptiveFeed } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function ThreatPulsePage({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [topicFilter, setTopicFilter] = useState("all");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdaptiveFeed(session.accessToken)
      .then(setFeed)
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  const topics = useMemo(
    () => Array.from(new Set((feed?.threatFeed ?? []).map((item) => item.topic))),
    [feed]
  );
  const filteredThreats = useMemo(
    () =>
      (feed?.threatFeed ?? []).filter((item) => topicFilter === "all" || item.topic === topicFilter),
    [feed, topicFilter]
  );
  const highSeverityCount = useMemo(
    () => (feed?.threatFeed ?? []).filter((item) => ["HIGH", "CRITICAL"].includes(item.severity)).length,
    [feed]
  );
  const riskTopics = feed?.profile.riskTopics ?? [];
  const topRisk = feed?.profile.highestRisk;

  return (
    <>
      <PageHeader
        eyebrow="Threat Pulse"
        title="Threat context mapped to your learning path"
        description="CyberAw3h turns current threat patterns into training nudges, game practice, and simulation priorities."
      />
      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard label="Threat Items" value={`${feed?.threatFeed.length ?? 0}`} icon={Radar} tone="cyan" />
        <MetricCard label="High Severity" value={`${highSeverityCount}`} icon={Flame} tone="violet" />
        <MetricCard label="Top Risk" value={topRisk ? `${topRisk.score}/100` : "Baseline"} icon={ShieldAlert} tone="blue" />
        <MetricCard label="Signals" value={`${feed?.profile.riskModel?.signalCount ?? 0}`} icon={Target} tone="green" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Live Context</span>
              <h2>Threat intelligence queue</h2>
            </div>
            <Radar size={22} />
          </div>
          <div className="section-toolbar">
            <Filter size={16} />
            <button
              className={topicFilter === "all" ? "is-active" : ""}
              onClick={() => setTopicFilter("all")}
              type="button"
            >
              All topics
            </button>
            {topics.map((topic) => (
              <button
                className={topicFilter === topic ? "is-active" : ""}
                key={topic}
                onClick={() => setTopicFilter(topic)}
                type="button"
              >
                {topic}
              </button>
            ))}
          </div>
          <div className="module-list">
            {filteredThreats.length === 0 ? (
              <div className="empty-state">
                <Radar size={24} />
                <strong>No threat items in this view</strong>
                <span>Threat context appears after the adaptive feed has a topic signal.</span>
              </div>
            ) : filteredThreats.map((item) => (
              <div className="content-module-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.topic}</span>
                  <p>{item.trainingNudge}</p>
                </div>
                <div className="content-module-meta">
                  <span className={`status-pill ${severityTone(item.severity)}`}>{item.severity}</span>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Priority</span>
              <h2>{topRisk?.topic ?? "Baseline needed"}</h2>
            </div>
            <ShieldAlert size={22} />
          </div>
          <p className="panel-copy">
            {topRisk
              ? `Current score: ${topRisk.score}/100. This topic is moved to the top of your recommendations and simulations.`
              : "Complete a baseline or behavior event to activate threat-personalized nudges."}
          </p>
          <div className="risk-list">
            {riskTopics.slice(0, 4).map((risk) => (
              <div className="risk-item" key={risk.topic}>
                <span>{risk.topic}</span>
                <strong>{risk.score}</strong>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Response Plan</span>
              <h2>Recommended action path</h2>
            </div>
            <Target size={22} />
          </div>
          <div className="timeline-list">
            <div className="timeline-item">
              <strong>{feed?.gamePlan.stageTitle ?? "Start practice stage"}</strong>
              <span><Gamepad2 size={14} /> {feed?.gamePlan.topic ?? "Password Security"} / {feed?.gamePlan.xpReward ?? 70} XP</span>
            </div>
            <div className="timeline-item">
              <strong>{feed?.simulationPlan.topic ?? "Phishing Awareness"} simulation</strong>
              <span><MailWarning size={14} /> {feed?.simulationPlan.difficulty ?? "Adaptive"} difficulty</span>
            </div>
            <div className="timeline-item">
              <strong>{feed?.recommendedModules[0]?.title ?? "Microlearning queue pending"}</strong>
              <span><BookOpen size={14} /> {feed?.recommendedModules[0]?.topic ?? "Awaiting module signal"}</span>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Recommended Modules</span>
              <h2>Content matched to this threat context</h2>
            </div>
            <BookOpen size={22} />
          </div>
          <div className="module-list">
            {(feed?.recommendedModules ?? []).slice(0, 4).map((module) => (
              <div className="content-module-row" key={module.id}>
                <div>
                  <strong>{module.title}</strong>
                  <span>{module.topic} / {module.difficulty}</span>
                  <p>{module.summary ?? "Adaptive module ready for review."}</p>
                </div>
                <div className="content-module-meta">
                  <span>{module.estimatedMinutes ?? 10} min</span>
                  <span>{module.contentType}</span>
                </div>
              </div>
            ))}
            {feed && feed.recommendedModules.length === 0 ? (
              <div className="empty-state">
                <BookOpen size={24} />
                <strong>No module recommendation yet</strong>
                <span>Assignments and baseline signals will sharpen this panel.</span>
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </>
  );
}

function severityTone(severity: string) {
  if (severity === "CRITICAL" || severity === "HIGH") return "danger";
  if (severity === "MEDIUM") return "warning";
  return "success";
}

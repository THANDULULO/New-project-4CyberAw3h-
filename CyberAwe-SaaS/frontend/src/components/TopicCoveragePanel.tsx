import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, CircleDashed } from "lucide-react";
import { type TopicCoverage, getTopicCoverage } from "../lib/api";

// Admin view of the five core topics: does each one have published content,
// and is a campaign actually assigning it? A learner's quiz step only exists
// when both are true, so gaps here are gaps in the learner journey.
export function TopicCoveragePanel({ token, refreshKey }: { token: string; refreshKey?: unknown }) {
  const [topics, setTopics] = useState<TopicCoverage[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getTopicCoverage(token)
      .then((response) => {
        if (!cancelled) setTopics(response.topics);
      })
      .catch(() => {
        if (!cancelled) setTopics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, refreshKey]);

  if (!topics) return null;
  const gaps = topics.filter((topic) => topic.status !== "covered").length;

  return (
    <section className="glass-panel topic-coverage-panel" aria-label="Topic coverage">
      <div className="panel-heading">
        <div>
          <span className="kicker">Learner journey</span>
          <h2>Topic coverage</h2>
        </div>
      </div>
      <p className="panel-copy">
        {gaps === 0
          ? "Every core topic has an active campaign, so learners will always find a quiz to take."
          : `${gaps} of 5 core topics have no active campaign. Learners are skipped past the quiz step for those until you assign one.`}
      </p>
      <ul className="topic-coverage-list">
        {topics.map((topic) => {
          const Icon = topic.status === "covered" ? CheckCircle2 : topic.status === "ready" ? CircleAlert : CircleDashed;
          return (
            <li className={`topic-coverage-item is-${topic.status}`} key={topic.key}>
              <Icon size={16} />
              <div>
                <strong>{topic.label}</strong>
                <small>
                  {topic.status === "covered"
                    ? `${topic.activeCampaigns} active campaign${topic.activeCampaigns === 1 ? "" : "s"} · ${topic.assignedLearners} learner${topic.assignedLearners === 1 ? "" : "s"} assigned`
                    : topic.status === "ready"
                      ? `${topic.publishedModules} published module${topic.publishedModules === 1 ? "" : "s"} - assign a campaign to open the quiz`
                      : "No published content yet"}
                </small>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { type PhishingSimulation, getJourney } from "../lib/api";
import { CORE_TOPICS, type CoreTopicKey } from "../lib/coreTopics";
import { formatLabel } from "./SimChoiceScenario";

// The Simulation Lab has one scenario per core topic. This strip shows the five,
// weakest first, with which ones have been practised, and jumps to a topic's scenario.
export function TopicPracticeStrip({
  token,
  simulations,
  activeTopicKey,
  onSelect
}: {
  token: string;
  simulations: PhishingSimulation[];
  activeTopicKey: string | null;
  onSelect: (simulation: PhishingSimulation) => void;
}) {
  const [order, setOrder] = useState<CoreTopicKey[]>([]);

  // Weakest topics first, taken from the learner's journey. If it can't load, the
  // fixed order is used.
  useEffect(() => {
    getJourney(token)
      .then((journey) => setOrder(journey.topics.map((topic) => topic.key)))
      .catch(() => setOrder([]));
  }, [token]);

  const cards = useMemo(() => {
    const keys = order.length === CORE_TOPICS.length ? order : CORE_TOPICS.map((topic) => topic.key);
    return keys.map((key) => {
      const core = CORE_TOPICS.find((topic) => topic.key === key)!;
      const forTopic = simulations.filter((simulation) => simulation.topicKey === key);
      // The topic's core scenario first; any other scenario on the topic only as a fallback.
      const ordered = [...forTopic].sort((a, b) => Number(Boolean(b.isCore)) - Number(Boolean(a.isCore)));
      const target = ordered.find((simulation) => !simulation.isLocked) ?? null;
      return {
        key,
        label: core.label,
        target,
        practised: forTopic.some((simulation) => simulation.completedAt),
        kind: target ? formatLabel(target.format) : ""
      };
    });
  }, [order, simulations]);

  const practisedCount = cards.filter((card) => card.practised).length;
  const available = cards.filter((card) => card.target).length;

  return (
    <section aria-label="Practise each topic" className="glass-panel topic-practice">
      <div className="topic-practice-head">
        <div>
          <span className="kicker">Practise each topic</span>
          <strong>
            {practisedCount} of {available || CORE_TOPICS.length} practised
          </strong>
        </div>
      </div>
      <div className="topic-practice-cards">
        {cards.map((card) => (
          <button
            className={[
              "topic-practice-card",
              card.practised ? "is-done" : "",
              card.key === activeTopicKey ? "is-active" : ""
            ]
              .filter(Boolean)
              .join(" ")}
            disabled={!card.target}
            key={card.key}
            onClick={() => card.target && onSelect(card.target)}
            type="button"
          >
            {card.practised ? <CheckCircle2 size={18} /> : <Circle size={18} />}
            <span className="topic-practice-text">
              <strong>{card.label}</strong>
              <small>{card.target ? card.kind : "Coming soon"}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

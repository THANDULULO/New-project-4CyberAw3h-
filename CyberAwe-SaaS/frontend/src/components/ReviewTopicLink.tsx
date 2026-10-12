import { BookOpen } from "lucide-react";
import { getCoreTopic, resolveCoreTopicKey } from "../lib/coreTopics";
import { rememberResumePoint } from "../lib/resumePoint";

// "Review this topic" - the same link on every stage (baseline, quiz, game,
// simulation). Takes any topic text or core key and sends the learner to the
// matching e-learn folder. Renders nothing for a topic that isn't one of the
// five core topics, so callers can drop it in without checking first.
export function ReviewTopicLink({
  topic,
  onNavigate,
  variant = "secondary",
  label
}: {
  topic: string | null | undefined;
  onNavigate: (path: string) => void;
  variant?: "secondary" | "inline";
  label?: string;
}) {
  const key = resolveCoreTopicKey(topic);
  const core = getCoreTopic(key);
  if (!key || !core) return null;

  return (
    <button
      className={variant === "inline" ? "review-topic-link is-inline" : "review-topic-link"}
      onClick={() => {
        rememberResumePoint();
        onNavigate(`/app/learn/${key}`);
      }}
      type="button"
    >
      <BookOpen size={14} />
      <span>{label ?? `Review ${core.label} lessons`}</span>
    </button>
  );
}

// A row of review links for several topics, de-duplicated by core topic.
export function ReviewTopicLinks({
  topics,
  onNavigate,
  heading = "Brush up before you go on"
}: {
  topics: Array<string | null | undefined>;
  onNavigate: (path: string) => void;
  heading?: string;
}) {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const topic of topics) {
    const key = resolveCoreTopicKey(topic);
    if (key && !seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
  }
  if (unique.length === 0) return null;

  return (
    <div className="review-topic-row">
      <span className="kicker">{heading}</span>
      <div className="review-topic-buttons">
        {unique.map((key) => (
          <ReviewTopicLink key={key} onNavigate={onNavigate} topic={key} />
        ))}
      </div>
    </div>
  );
}

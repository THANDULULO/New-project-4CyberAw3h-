import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, CircleDashed, MinusCircle, Sparkles } from "lucide-react";
import { type Journey, type JourneyStage, type JourneyStageId, getJourney } from "../lib/api";
import { getCoreTopic } from "../lib/coreTopics";
import { rememberResumePoint } from "../lib/resumePoint";

// The learner's guided path - baseline > quiz > game > simulation - shown as a
// stepper. Pure guidance: every step stays clickable, nothing is locked. The
// full variant lives on the dashboard; the compact one sits at the top of each
// stage page so the learner always knows where they are and what comes next.
export function JourneyBar({
  token,
  onNavigate,
  variant = "full",
  current,
  refreshKey
}: {
  token: string;
  onNavigate: (path: string) => void;
  variant?: "full" | "compact";
  current?: JourneyStageId;
  // Change this to re-fetch (e.g. after a quiz is submitted).
  refreshKey?: unknown;
}) {
  const [journey, setJourney] = useState<Journey | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJourney(token)
      .then((response) => {
        if (!cancelled) setJourney(response);
      })
      // The stepper is a nicety: if it can't load, the page just doesn't show it.
      .catch(() => {
        if (!cancelled) setJourney(null);
      });
    return () => {
      cancelled = true;
    };
  }, [token, refreshKey]);

  if (!journey) return null;

  const next = journey.stages.find((stage) => stage.id === journey.nextStage) ?? null;
  const recommended = getCoreTopic(journey.recommendedTopicKey);

  if (variant === "compact") {
    const nextElsewhere = next && next.id !== current ? next : null;
    return (
      <nav aria-label="Your learning path" className="journey-bar is-compact">
        <ol className="journey-steps">
          {journey.stages.map((stage, index) => (
            <JourneyStep current={stage.id === current} index={index} key={stage.id} stage={stage} />
          ))}
        </ol>
        {nextElsewhere ? (
          <button className="journey-next-link" onClick={() => onNavigate(nextElsewhere.path)} type="button">
            Next up: {nextElsewhere.label} <ArrowRight size={14} />
          </button>
        ) : null}
      </nav>
    );
  }

  return (
    <section aria-label="Your learning path" className="glass-panel journey-bar is-full">
      <div className="panel-heading">
        <div>
          <span className="kicker">Your path</span>
          <h2>
            {journey.completed
              ? "You've completed every step"
              : next
                ? `Next: ${next.label}`
                : "Nothing to do right now"}
          </h2>
        </div>
        {next ? (
          <button className="gradient-button" onClick={() => onNavigate(next.path)} type="button">
            {next.status === "in_progress" ? "Continue" : "Start"} <ArrowRight size={16} />
          </button>
        ) : null}
      </div>

      <ol className="journey-steps">
        {journey.stages.map((stage, index) => (
          <JourneyStep
            current={stage.id === journey.nextStage}
            index={index}
            key={stage.id}
            onNavigate={onNavigate}
            showDetail
            stage={stage}
          />
        ))}
      </ol>

      {journey.skippedStages.length > 0 ? (
        <p className="panel-copy journey-note">
          {journey.skippedStages.map((id) => journey.stages.find((stage) => stage.id === id)?.label).join(" and ")}{" "}
          {journey.skippedStages.length === 1 ? "isn't" : "aren't"} available yet, so we've moved you on. It will appear
          here once your organisation sets it up.
        </p>
      ) : null}

      {recommended ? (
        <button
          className="journey-recommend"
          onClick={() => {
            rememberResumePoint();
            onNavigate(`/app/learn/${recommended.key}`);
          }}
          type="button"
        >
          <Sparkles size={15} />
          <span>
            Worth a refresher: <strong>{recommended.label}</strong>
          </span>
          <BookOpen size={15} />
        </button>
      ) : null}
    </section>
  );
}

function JourneyStep({
  stage,
  index,
  current,
  showDetail,
  onNavigate
}: {
  stage: JourneyStage;
  index: number;
  current: boolean;
  showDetail?: boolean;
  onNavigate?: (path: string) => void;
}) {
  const Icon = stage.status === "done" ? CheckCircle2 : stage.status === "unavailable" ? MinusCircle : CircleDashed;
  const classes = ["journey-step", `is-${stage.status.replace("_", "-")}`, current ? "is-current" : ""]
    .filter(Boolean)
    .join(" ");
  const body = (
    <>
      <span className="journey-step-marker">
        <Icon size={16} />
      </span>
      <span className="journey-step-text">
        <strong>
          {index + 1}. {stage.label}
        </strong>
        {showDetail ? <small>{stage.detail}</small> : null}
      </span>
    </>
  );

  return (
    <li className={classes} aria-current={current ? "step" : undefined}>
      {onNavigate ? (
        <button className="journey-step-button" onClick={() => onNavigate(stage.path)} type="button">
          {body}
        </button>
      ) : (
        body
      )}
    </li>
  );
}

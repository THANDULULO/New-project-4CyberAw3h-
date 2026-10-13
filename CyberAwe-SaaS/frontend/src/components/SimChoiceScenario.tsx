import { FileText, Flag, Laptop, Smartphone } from "lucide-react";
import { type PhishingSimulation } from "../lib/api";

// The simulation scenarios that aren't a phishing email: a sign-in prompt, a data
// request, a "report it" moment, a device decision. Each looks like the thing it is
// about, and the learner answers by picking one of the choices.
const FORMAT_META = {
  PROMPT: { icon: Smartphone, label: "Sign-in prompt" },
  FILE_SHARE: { icon: FileText, label: "Data request" },
  REPORT: { icon: Flag, label: "Report it" },
  DEVICE: { icon: Laptop, label: "Device check" }
} as const;

export function formatLabel(format: string | undefined) {
  return format === "EMAIL" || !format ? "Phishing email" : FORMAT_META[format as keyof typeof FORMAT_META]?.label ?? "Scenario";
}

export function SimChoiceScenario({
  simulation,
  pendingChoiceId,
  isCompleted,
  onChoose
}: {
  simulation: PhishingSimulation;
  pendingChoiceId: string | null;
  isCompleted: boolean;
  onChoose: (choiceId: string) => void;
}) {
  const screen = simulation.screen;
  const meta = FORMAT_META[simulation.format as keyof typeof FORMAT_META] ?? FORMAT_META.PROMPT;
  const Icon = meta.icon;
  if (!screen) return null;

  return (
    <div className={`sim-choice sim-choice-${String(simulation.format).toLowerCase().replace("_", "-")}`}>
      <div className="sim-choice-toolbar">
        <span className="sim-topic-tag">{simulation.topic}</span>
        <span className="sim-choice-kind">
          <Icon size={14} /> {meta.label}
        </span>
      </div>

      <div aria-label={screen.headline} className="sim-choice-screen" role="group">
        <div className="sim-choice-screen-head">
          <span className="sim-choice-icon">
            <Icon size={22} />
          </span>
          <strong>{screen.headline}</strong>
        </div>
        <ul className="sim-choice-lines">
          {screen.context.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      {isCompleted ? <p className="sim-choice-note">You've practised this one. You can try it again.</p> : null}

      <p className="sim-action-label">What do you do?</p>
      <div className="sim-choice-options">
        {screen.choices.map((choice) => (
          <button
            aria-busy={pendingChoiceId === choice.id}
            className="sim-choice-option"
            disabled={pendingChoiceId !== null}
            key={choice.id}
            onClick={() => onChoose(choice.id)}
            type="button"
          >
            {pendingChoiceId === choice.id ? "Recording..." : choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}

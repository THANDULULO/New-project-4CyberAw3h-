import { type LucideIcon } from "lucide-react";
import { AnimatedNumber } from "../../components/AnimatedNumber";

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
  onClick
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button className={`metric-card ${tone} metric-card-link`} type="button" onClick={onClick}>
        <Icon size={24} />
        <span>{label}</span>
        <strong>
          <AnimatedNumber value={value} />
        </strong>
      </button>
    );
  }

  return (
    <article className={`metric-card ${tone}`}>
      <Icon size={24} />
      <span>{label}</span>
      <strong>
        <AnimatedNumber value={value} />
      </strong>
    </article>
  );
}

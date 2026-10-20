import { type LucideIcon } from "lucide-react";
import { AnimatedNumber } from "../../components/AnimatedNumber";

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone,
  onClick,
  id
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: string;
  onClick?: () => void;
  id?: string;
}) {
  if (onClick) {
    return (
      <button className={`metric-card ${tone} metric-card-link`} id={id} type="button" onClick={onClick}>
        <Icon size={24} />
        <span>{label}</span>
        <strong>
          <AnimatedNumber value={value} />
        </strong>
      </button>
    );
  }

  return (
    <article className={`metric-card ${tone}`} id={id}>
      <Icon size={24} />
      <span>{label}</span>
      <strong>
        <AnimatedNumber value={value} />
      </strong>
    </article>
  );
}

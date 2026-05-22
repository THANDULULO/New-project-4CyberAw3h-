import { type LucideIcon } from "lucide-react";
import { AnimatedNumber } from "../../components/AnimatedNumber";

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: string;
}) {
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

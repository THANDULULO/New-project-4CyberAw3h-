import { ShieldCheck } from "lucide-react";

export function PlaceholderView({
  eyebrow,
  title,
  description
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <article className="glass-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">{eyebrow}</span>
          <h2>{title}</h2>
        </div>
        <ShieldCheck size={22} />
      </div>
      <p className="panel-copy">{description}</p>
    </article>
  );
}

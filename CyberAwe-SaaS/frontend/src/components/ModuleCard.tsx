import type { LucideIcon } from "lucide-react";

type ModuleCardProps = {
  icon: LucideIcon;
  title: string;
  body: string;
};

export function ModuleCard({ icon: Icon, title, body }: ModuleCardProps) {
  return (
    <article className="module-card">
      <Icon size={24} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{body}</p>
    </article>
  );
}


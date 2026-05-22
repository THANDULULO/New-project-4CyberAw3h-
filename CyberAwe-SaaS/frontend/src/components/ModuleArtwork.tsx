import {
  Database,
  FileCheck2,
  Globe2,
  KeyRound,
  LockKeyhole,
  MailWarning,
  MessageSquareWarning,
  MonitorUp,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  type LucideIcon
} from "lucide-react";

type ModuleLike = {
  contentType?: string | null;
  riskTags?: string[] | null;
  title?: string | null;
  topic?: string | null;
};

type ModuleArtworkSize = "small" | "card" | "preview" | "large";

export function ModuleArtwork({
  module,
  size
}: {
  module: ModuleLike | null;
  size: ModuleArtworkSize;
}) {
  const topic = module?.topic ?? "CyberAw3h";
  const visual = getModuleVisual(module);
  const Icon = visual.icon;
  const source = getModuleSourceLabel(module);

  return (
    <div className={`module-cover ${visual.tone} ${visual.scene} is-${size}`}>
      <div className="module-cover-grid" aria-hidden="true" />
      <div className="module-cover-scene" aria-hidden="true">
        <span className="scene-node primary" />
        <span className="scene-node secondary" />
        <span className="scene-line one" />
        <span className="scene-line two" />
      </div>
      <div className="module-cover-mark">
        <Icon size={size === "small" ? 16 : 24} />
      </div>
      {source ? <span className="module-cover-source">{source}</span> : null}
      <div className="module-cover-copy">
        <span>{formatCoverLabel(module?.contentType ?? "Training Module")}</span>
        <strong>{topic}</strong>
      </div>
    </div>
  );
}

export function getModuleSourceLabel(module: ModuleLike | null) {
  return module?.riskTags?.find((tag) => tag.startsWith("source:"))?.replace("source:", "") ?? "Reviewed";
}

export function getModuleSourceUrl(module: ModuleLike | null) {
  return module?.riskTags?.find((tag) => tag.startsWith("sourceUrl:"))?.replace("sourceUrl:", "") ?? null;
}

export function isDisplayRiskTag(tag: string) {
  return !(
    tag.startsWith("source:") ||
    tag.startsWith("sourceUrl:") ||
    tag.startsWith("visual:") ||
    tag.startsWith("role:") ||
    tag.startsWith("awareness-level:")
  );
}

function getModuleVisual(module: ModuleLike | null): {
  icon: LucideIcon;
  scene: string;
  tone: string;
} {
  const topic = module?.topic?.toLowerCase() ?? "";
  const tags = module?.riskTags?.map((tag) => tag.toLowerCase()) ?? [];
  const visualTag = tags.find((tag) => tag.startsWith("visual:")) ?? "";
  const searchText = `${topic} ${tags.join(" ")} ${visualTag}`;

  if (visualTag.includes("credential") || visualTag.includes("mfa") || visualTag.includes("password")) {
    return { icon: KeyRound, scene: "scene-shield", tone: "tone-cyan" };
  }

  if (visualTag.includes("data") || visualTag.includes("vault")) {
    return { icon: Database, scene: "scene-vault", tone: "tone-emerald" };
  }

  if (visualTag.includes("web")) {
    return { icon: Globe2, scene: "scene-network", tone: "tone-indigo" };
  }

  if (visualTag.includes("device") || visualTag.includes("mobile") || visualTag.includes("update")) {
    return { icon: Smartphone, scene: "scene-network", tone: "tone-cyan" };
  }

  if (visualTag.includes("incident") || visualTag.includes("report")) {
    return { icon: MessageSquareWarning, scene: "scene-alert", tone: "tone-rose" };
  }

  if (visualTag.includes("privacy")) {
    return { icon: LockKeyhole, scene: "scene-vault", tone: "tone-emerald" };
  }

  if (visualTag.includes("social")) {
    return { icon: MonitorUp, scene: "scene-inbox", tone: "tone-amber" };
  }

  if (searchText.includes("phishing") || searchText.includes("social")) {
    return { icon: MailWarning, scene: "scene-inbox", tone: "tone-amber" };
  }

  if (searchText.includes("password") || searchText.includes("mfa") || searchText.includes("credential")) {
    return { icon: KeyRound, scene: "scene-shield", tone: "tone-cyan" };
  }

  if (searchText.includes("data") || searchText.includes("privacy")) {
    return { icon: Database, scene: "scene-vault", tone: "tone-emerald" };
  }

  if (searchText.includes("web") || searchText.includes("owasp")) {
    return { icon: Globe2, scene: "scene-network", tone: "tone-indigo" };
  }

  if (searchText.includes("malware") || searchText.includes("ransom")) {
    return { icon: ShieldAlert, scene: "scene-alert", tone: "tone-rose" };
  }

  if (searchText.includes("reporting")) {
    return { icon: ShieldCheck, scene: "scene-shield", tone: "tone-indigo" };
  }

  return { icon: FileCheck2, scene: "scene-network", tone: "tone-indigo" };
}

function formatCoverLabel(value: string) {
  return value
    .replace(/^source:/, "")
    .split(/[_-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

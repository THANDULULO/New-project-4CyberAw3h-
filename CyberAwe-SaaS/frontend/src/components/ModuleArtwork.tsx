import {
  Bot,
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

  if (visualTag.includes("credential") || visualTag.includes("mfa") || visualTag.includes("password") || visualTag.includes("identity-lock")) {
    return { icon: KeyRound, scene: "scene-shield", tone: "tone-cyan" };
  }

  if (visualTag.includes("data") || visualTag.includes("vault") || visualTag.includes("banking") || visualTag.includes("health-data")) {
    return { icon: Database, scene: "scene-vault", tone: "tone-emerald" };
  }

  if (visualTag.includes("web-risk") || visualTag.includes("home-network") || visualTag.includes("smart-home") || visualTag.includes("footprint")) {
    return { icon: Globe2, scene: "scene-network", tone: "tone-indigo" };
  }

  if (visualTag.includes("wifi-danger") || visualTag.includes("web-fake")) {
    return { icon: Globe2, scene: "scene-alert", tone: "tone-rose" };
  }

  if (visualTag.includes("cloud-shield")) {
    return { icon: Globe2, scene: "scene-shield", tone: "tone-cyan" };
  }

  if (visualTag.includes("web")) {
    return { icon: Globe2, scene: "scene-network", tone: "tone-indigo" };
  }

  if (visualTag.includes("mobile-lock") || visualTag.includes("app-permissions")) {
    return { icon: Smartphone, scene: "scene-shield", tone: "tone-cyan" };
  }

  if (visualTag.includes("usb-danger") || visualTag.includes("gaming-risk")) {
    return { icon: Smartphone, scene: "scene-alert", tone: "tone-amber" };
  }

  if (visualTag.includes("device") || visualTag.includes("mobile") || visualTag.includes("update")) {
    return { icon: Smartphone, scene: "scene-network", tone: "tone-cyan" };
  }

  if (visualTag.includes("bullying") || visualTag.includes("disaster-scam") || visualTag.includes("crypto-scam") || visualTag.includes("romance-risk")) {
    return { icon: MessageSquareWarning, scene: "scene-alert", tone: "tone-rose" };
  }

  if (visualTag.includes("job-scam")) {
    return { icon: MessageSquareWarning, scene: "scene-inbox", tone: "tone-amber" };
  }

  if (visualTag.includes("incident") || visualTag.includes("report") || visualTag.includes("insider-risk")) {
    return { icon: MessageSquareWarning, scene: "scene-alert", tone: "tone-rose" };
  }

  if (visualTag.includes("ai-threat")) {
    return { icon: Bot, scene: "scene-network", tone: "tone-violet" };
  }

  if (visualTag.includes("supply-chain")) {
    return { icon: Database, scene: "scene-network", tone: "tone-violet" };
  }

  if (visualTag.includes("zero-trust") || visualTag.includes("remote-work") || visualTag.includes("family-protect") || visualTag.includes("video-secure")) {
    return { icon: ShieldCheck, scene: "scene-shield", tone: "tone-indigo" };
  }

  if (visualTag.includes("shopping-safe")) {
    return { icon: ShieldCheck, scene: "scene-network", tone: "tone-emerald" };
  }

  if (visualTag.includes("ransomware") || visualTag.includes("scam-shield") || visualTag.includes("tech-scam") || visualTag.includes("holiday-scam")) {
    return { icon: ShieldAlert, scene: "scene-alert", tone: "tone-amber" };
  }

  if (visualTag.includes("email-danger")) {
    return { icon: MailWarning, scene: "scene-inbox", tone: "tone-rose" };
  }

  if (visualTag.includes("social-risk")) {
    return { icon: MonitorUp, scene: "scene-inbox", tone: "tone-rose" };
  }

  if (visualTag.includes("tax-scam") || visualTag.includes("info-check")) {
    return { icon: FileCheck2, scene: "scene-alert", tone: "tone-amber" };
  }

  if (visualTag.includes("privacy") || visualTag.includes("privacy-lock")) {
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

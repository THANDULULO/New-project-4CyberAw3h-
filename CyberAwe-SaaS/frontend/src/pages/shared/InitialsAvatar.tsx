const PALETTE = [
  { bg: "rgba(34,211,238,0.18)", color: "#22d3ee" },
  { bg: "rgba(99,102,241,0.18)", color: "#818cf8" },
  { bg: "rgba(251,146,60,0.18)", color: "#fb923c" },
  { bg: "rgba(34,197,94,0.18)", color: "#4ade80" },
  { bg: "rgba(236,72,153,0.18)", color: "#f472b6" },
  { bg: "rgba(245,158,11,0.18)", color: "#fbbf24" },
  { bg: "rgba(20,184,166,0.18)", color: "#2dd4bf" },
];

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPaletteIndex(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % PALETTE.length;
  }
  return Math.abs(hash) % PALETTE.length;
}

export function InitialsAvatar({
  name,
  size = "md"
}: {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const initials = getInitials(name);
  const palette = PALETTE[getPaletteIndex(name)];

  return (
    <span
      className={`initials-avatar size-${size}`}
      aria-hidden="true"
      style={{ background: palette.bg, color: palette.color }}
    >
      {initials}
    </span>
  );
}

import { useEffect, useMemo, useState } from "react";

const numberPattern = /^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/;

export function AnimatedNumber({
  value,
  durationMs = 900
}: {
  value: number | string;
  durationMs?: number;
}) {
  const parsed = useMemo(() => parseAnimatedValue(value), [value]);
  const [displayValue, setDisplayValue] = useState(parsed ? 0 : value);

  useEffect(() => {
    if (!parsed) {
      setDisplayValue(value);
      return;
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setDisplayValue(parsed.number);
      return;
    }

    const target = parsed.number;
    let animationFrame = 0;
    const startedAt = performance.now();

    function tick(now: number) {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(target * eased);

      if (progress < 1) {
        animationFrame = window.requestAnimationFrame(tick);
      }
    }

    setDisplayValue(0);
    animationFrame = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(animationFrame);
  }, [durationMs, parsed, value]);

  if (!parsed) return <>{value}</>;

  return (
    <>
      {parsed.prefix}
      {formatNumber(Number(displayValue), parsed.decimals)}
      {parsed.suffix}
    </>
  );
}

function parseAnimatedValue(value: number | string) {
  if (typeof value === "number") {
    return {
      prefix: "",
      number: value,
      suffix: "",
      decimals: getDecimals(value.toString())
    };
  }

  const match = value.match(numberPattern);
  if (!match) return null;

  return {
    prefix: match[1],
    number: Number(match[2]),
    suffix: match[3],
    decimals: getDecimals(match[2])
  };
}

function getDecimals(value: string) {
  return value.includes(".") ? value.split(".")[1].length : 0;
}

function formatNumber(value: number, decimals: number) {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  });
}

import type { Bias } from "@shared/schema";
import type { ClusterBiasSummary } from "@shared/editorial-utils";

interface BiasBarProps {
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
  height?: "xs" | "sm" | "md" | "lg";
  showLabels?: boolean;
  showMajority?: boolean;
  isSingleSource?: boolean;
  singleSourceBias?: Bias;
  className?: string;
}

const HEIGHT_CLASSES = {
  xs: "h-1",
  sm: "h-1.5",
  md: "h-2.5",
  lg: "h-3.5",
};

export function BiasBar({
  leftPercent,
  centerPercent,
  rightPercent,
  height = "sm",
  showLabels = false,
  showMajority = false,
  isSingleSource = false,
  singleSourceBias,
  className = "",
}: BiasBarProps) {
  const total = leftPercent + centerPercent + rightPercent;
  const lp = total > 0 ? Math.round((leftPercent / total) * 100) : 0;
  const cp = total > 0 ? Math.round((centerPercent / total) * 100) : 0;
  const rp = total > 0 ? Math.max(0, 100 - lp - cp) : 0;

  let majorityText = "Balanced coverage";
  let majorityColor = "bias-center-text";
  if (isSingleSource && singleSourceBias) {
    const label = singleSourceBias === "left" ? "Left" : singleSourceBias === "right" ? "Right" : "Center";
    majorityText = `Single-source report · ${label}`;
    majorityColor =
      singleSourceBias === "left"
        ? "bias-left-text"
        : singleSourceBias === "right"
        ? "bias-right-text"
        : "bias-center-text";
  } else if (lp > cp && lp > rp) {
    majorityText = `${lp}% Left coverage`;
    majorityColor = "bias-left-text";
  } else if (rp > cp && rp > lp) {
    majorityText = `${rp}% Right coverage`;
    majorityColor = "bias-right-text";
  } else if (cp > lp && cp > rp) {
    majorityText = `${cp}% Center coverage`;
    majorityColor = "bias-center-text";
  } else if (total > 0) {
    majorityText = `Evenly split (${lp}L · ${cp}C · ${rp}R)`;
  }

  return (
    <div className={className}>
      <div
        className={`flex w-full overflow-hidden bg-muted ${HEIGHT_CLASSES[height]}`}
        role="img"
        aria-label={
          isSingleSource
            ? majorityText
            : `Coverage distribution: ${lp}% Left, ${cp}% Center, ${rp}% Right`
        }
      >
        {lp > 0 && (
          <div
            className="bias-left transition-all duration-300"
            style={{ width: `${lp}%` }}
            title={`Left: ${lp}%`}
          />
        )}
        {cp > 0 && (
          <div
            className="bias-center transition-all duration-300"
            style={{ width: `${cp}%` }}
            title={`Center: ${cp}%`}
          />
        )}
        {rp > 0 && (
          <div
            className="bias-right transition-all duration-300"
            style={{ width: `${rp}%` }}
            title={`Right: ${rp}%`}
          />
        )}
      </div>

      {showLabels && !isSingleSource && total > 0 && (
        <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono-tabular">
          <span className="bias-left-text font-medium">L {lp}%</span>
          <span className="bias-center-text font-medium">C {cp}%</span>
          <span className="bias-right-text font-medium">R {rp}%</span>
        </div>
      )}

      {showMajority && (
        <div className={`mt-1 text-[11px] font-medium ${majorityColor}`}>
          {majorityText}
        </div>
      )}
    </div>
  );
}

/**
 * Helper to derive honest BiasBar props from an article's clusterBias or single-source bias.
 */
export function getArticleBiasProps(
  bias: Bias,
  clusterBias?: ClusterBiasSummary | null
): {
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
  isSingleSource: boolean;
  singleSourceBias: Bias;
} {
  if (clusterBias && clusterBias.total > 1) {
    return {
      leftPercent: clusterBias.leftPercent,
      centerPercent: clusterBias.centerPercent,
      rightPercent: clusterBias.rightPercent,
      isSingleSource: false,
      singleSourceBias: bias,
    };
  }
  return {
    leftPercent: bias === "left" ? 100 : 0,
    centerPercent: bias === "center" ? 100 : 0,
    rightPercent: bias === "right" ? 100 : 0,
    isSingleSource: true,
    singleSourceBias: bias,
  };
}

export function BiasChip({
  bias,
  size = "sm",
}: {
  bias: string | null | undefined;
  size?: "xs" | "sm";
}) {
  const b = (bias || "center").toLowerCase();
  const config: Record<string, { label: string; cls: string }> = {
    left: {
      label: "Left",
      cls: "bias-left-bg bias-left-text border border-[hsl(var(--bias-left)/0.3)]",
    },
    center: {
      label: "Center",
      cls: "bias-center-bg bias-center-text border border-[hsl(var(--bias-center)/0.3)]",
    },
    right: {
      label: "Right",
      cls: "bias-right-bg bias-right-text border border-[hsl(var(--bias-right)/0.3)]",
    },
  };
  const c = config[b] || config.center;
  const pad = size === "xs" ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-[11px]";
  return (
    <span
      className={`inline-flex items-center font-sans font-semibold uppercase tracking-[0.06em] rounded-[2px] leading-none ${pad} ${c.cls}`}
    >
      {c.label}
    </span>
  );
}

export function FactualityChip({ rating }: { rating: string | null | undefined }) {
  if (!rating) return null;
  const map: Record<string, { label: string; cls: string }> = {
    very_high: {
      label: "Very High Factuality",
      cls: "text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-700/25",
    },
    high: {
      label: "High Factuality",
      cls: "text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-700/20",
    },
    mixed: {
      label: "Mixed Factuality",
      cls: "text-amber-900 dark:text-amber-300 bg-amber-500/12 border border-amber-700/25",
    },
    low: {
      label: "Low Factuality",
      cls: "text-red-800 dark:text-red-300 bg-red-500/10 border border-red-700/25",
    },
    very_low: {
      label: "Very Low Factuality",
      cls: "text-red-900 dark:text-red-300 bg-red-500/15 border border-red-700/30",
    },
  };
  const item = map[rating];
  if (!item) return null;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] rounded-[2px] leading-none ${item.cls}`}
    >
      {item.label}
    </span>
  );
}

export function PublisherAvatar({
  name,
  bias,
  size = "sm",
}: {
  name: string;
  bias?: string | null;
  size?: "xs" | "sm" | "md";
}) {
  const clean = (name || "LT").replace(/^The\s+/i, "").trim();
  const initials = clean
    .split(/[\s.-]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const bg =
    bias === "left"
      ? "bias-left text-white"
      : bias === "right"
      ? "bias-right text-white"
      : "bg-foreground text-background";

  const sz =
    size === "xs"
      ? "w-5 h-5 text-[9px]"
      : size === "md"
      ? "w-9 h-9 text-xs"
      : "w-7 h-7 text-[10px]";

  return (
    <span
      className={`inline-flex items-center justify-center rounded-[2px] font-display font-bold shrink-0 select-none ${sz} ${bg}`}
      title={name}
    >
      {initials || "LT"}
    </span>
  );
}

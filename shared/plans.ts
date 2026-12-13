/**
 * Le Témoin Commercial & Quota Architecture
 *
 * Civic Trust Principle:
 *   Bias spectrum meters, publisher ownership/factuality dossiers,
 *   Angles Morts alerts, and public corrections are ALWAYS free (Citizen tier).
 *   Paid tiers sustain independent journalism through power-reader
 *   research workflows: Dossiers, Narrative Monitors, Custom RSS, and Exports.
 */

export type PlanTierId = "free" | "pro" | "newsroom";

export interface PlanDefinition {
  id: PlanTierId;
  name: string;
  tagline: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  limits: {
    maxDossiers: number;       // -1 = unlimited
    maxMonitors: number;       // -1 = unlimited
    maxHighlights: number;     // -1 = unlimited
    maxExportsPerMonth: number;// -1 = unlimited
    maxCustomFeeds: number;    // -1 = unlimited
  };
  features: string[];
  recommended?: boolean;
}

export const PLAN_CATALOG: Record<PlanTierId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Citizen Reader",
    tagline: "Core media transparency, forever unpaywalled.",
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    limits: {
      maxDossiers: 2,
      maxMonitors: 2,
      maxHighlights: 20,
      maxExportsPerMonth: 5,
      maxCustomFeeds: 1,
    },
    features: [
      "Full Left / Center / Right coverage spectrum & Angles Morts alerts",
      "Unpaywalled Publisher Ownership & Factuality Atlas",
      "Deterministic Story Forensics & Consensus Matrix",
      "Up to 2 active Research Dossiers & 2 Narrative Monitors",
      "5 Markdown / CSV / JSON citation exports per month",
      "Full personal JSON data export & account deletion anytime",
    ],
  },
  pro: {
    id: "pro",
    name: "Analyst Pro",
    tagline: "Research-grade synthesis, alerts, and portable knowledge packs.",
    monthlyPriceUsd: 9,
    annualPriceUsd: 84,
    recommended: true,
    limits: {
      maxDossiers: -1,
      maxMonitors: -1,
      maxHighlights: -1,
      maxExportsPerMonth: -1,
      maxCustomFeeds: 15,
    },
    features: [
      "Everything in Citizen Reader",
      "Unlimited Research Dossiers & verbatim excerpt highlights",
      "Unlimited Narrative Monitors with Share-of-Voice & velocity analytics",
      "Unlimited Obsidian / Notion Markdown, CSV & JSON brief exports",
      "Up to 15 Custom Verified RSS Wire Integrations",
      "High-Factuality preset filtering across all desks",
    ],
  },
  newsroom: {
    id: "newsroom",
    name: "Newsroom & Intelligence",
    tagline: "Editorial oversight, wire diagnostics, and institutional capacity.",
    monthlyPriceUsd: 29,
    annualPriceUsd: 288,
    limits: {
      maxDossiers: -1,
      maxMonitors: -1,
      maxHighlights: -1,
      maxExportsPerMonth: -1,
      maxCustomFeeds: -1,
    },
    features: [
      "Everything in Analyst Pro",
      "Unlimited Custom RSS sources & live wire feed health diagnostics",
      "Full-archive Share-of-Voice & Blindspot CSV intelligence packs",
      "Editorial verification checklist & public correction audit workflows",
      "Priority Managing Editor Desk & institutional licensing",
    ],
  },
};

export interface UsageSnapshot {
  tier: PlanTierId;
  monthKey: string;
  dossiersCount: number;
  monitorsCount: number;
  highlightsCount: number;
  exportsThisMonth: number;
  customFeedsCount: number;
}

export type QuotaResource =
  | "dossiers"
  | "monitors"
  | "highlights"
  | "exports"
  | "customFeeds";

export interface QuotaCheckResult {
  allowed: boolean;
  resource: QuotaResource;
  current: number;
  limit: number; // -1 means unlimited
  tier: PlanTierId;
  reason?: string;
}

export function currentMonthKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function checkPlanQuota(
  usage: UsageSnapshot,
  resource: QuotaResource
): QuotaCheckResult {
  const plan = PLAN_CATALOG[usage.tier] || PLAN_CATALOG.free;
  const map: Record<QuotaResource, { current: number; limit: number; label: string }> = {
    dossiers: {
      current: usage.dossiersCount,
      limit: plan.limits.maxDossiers,
      label: "Research Dossiers",
    },
    monitors: {
      current: usage.monitorsCount,
      limit: plan.limits.maxMonitors,
      label: "Narrative Monitors",
    },
    highlights: {
      current: usage.highlightsCount,
      limit: plan.limits.maxHighlights,
      label: "Saved Highlights",
    },
    exports: {
      current: usage.exportsThisMonth,
      limit: plan.limits.maxExportsPerMonth,
      label: "Monthly Brief Exports",
    },
    customFeeds: {
      current: usage.customFeedsCount,
      limit: plan.limits.maxCustomFeeds,
      label: "Custom RSS Sources",
    },
  };

  const entry = map[resource];
  if (entry.limit === -1 || entry.current < entry.limit) {
    return {
      allowed: true,
      resource,
      current: entry.current,
      limit: entry.limit,
      tier: plan.id,
    };
  }

  return {
    allowed: false,
    resource,
    current: entry.current,
    limit: entry.limit,
    tier: plan.id,
    reason: `${plan.name} limit reached (${entry.current}/${entry.limit} ${entry.label}). Upgrade to Analyst Pro in Membership to unlock higher capacity.`,
  };
}

/**
 * Privacy-Preserving Contextual Partner & Unit-Economics Model.
 *
 * Charter Rules:
 * 1. Core news reading, visual intelligence, and claim audits remain 100% free.
 * 2. Contextual placement matches ONLY on Editorial Desk / Topic & Region.
 *    Political bias ratings, reading ideology, and personal browsing profiles are
 *    architecturally excluded from partner selection.
 * 3. Placements are clearly separated from editorial copy and never disguised as news.
 */

import type { RegionBucket } from "./visual-intelligence";

export interface ContextualPartnerSlot {
  slotId: string;
  deskSlug: string;
  regionScope: "ALL" | RegionBucket;
  partnerName: string;
  headline: string;
  description: string;
  destinationLabel: string;
  destinationPath: string;
  categoryTag: string;
  targetingGuarantee: string;
}

const CONTEXTUAL_CATALOG: ContextualPartnerSlot[] = [
  {
    slotId: "ctx-tech-open-audit",
    deskSlug: "technology",
    regionScope: "ALL",
    partnerName: "Open Compute Standards Library",
    headline: "Inspect Public AI Procurement & Model Reliability Benchmarks",
    description: "Reference documentation and open hardware verification benchmarks for public-sector technology teams.",
    destinationLabel: "View Open Methodology",
    destinationPath: "/methodology",
    categoryTag: "Desk Contextual · Technology",
    targetingGuarantee: "Matched solely to Technology desk copy. Zero behavioral or political profiling.",
  },
  {
    slotId: "ctx-biz-macro-ledger",
    deskSlug: "business",
    regionScope: "ALL",
    partnerName: "Quarterly Sovereign Debt & Central Bank Almanac",
    headline: "Compare G20 & Reserve Bank Rate Cycles Without Market Noise",
    description: "Primary monetary statistics and cross-border industrial trade tables curated for analysts and students.",
    destinationLabel: "Open Visual Atlas",
    destinationPath: "/atlas",
    categoryTag: "Desk Contextual · Markets & Economy",
    targetingGuarantee: "Matched solely to Economy/Business desk copy. Zero behavioral or political profiling.",
  },
  {
    slotId: "ctx-india-civic-brief",
    deskSlug: "world",
    regionScope: "IN",
    partnerName: "South Asia Civic Data Commons",
    headline: "District Infrastructure, Grid & Public Budget Datasets",
    description: "Open-access municipal energy, railway freight, and digital payments telemetry for journalists and researchers.",
    destinationLabel: "Explore India Briefing",
    destinationPath: "/briefing?region=IN",
    categoryTag: "Regional Contextual · India Desk",
    targetingGuarantee: "Matched solely to India/World desk context. Zero ideological targeting.",
  },
  {
    slotId: "ctx-health-climate-archive",
    deskSlug: "health",
    regionScope: "ALL",
    partnerName: "Global Climate & Maritime Telemetry Index",
    headline: "Peer-Reviewed Ocean Carbon & Grid Interconnector Datasets",
    description: "Explore primary oceanographic satellite ledgers and European clean transmission capacity filings.",
    destinationLabel: "Inspect Story Atlas",
    destinationPath: "/atlas",
    categoryTag: "Desk Contextual · Climate & Health",
    targetingGuarantee: "Matched solely to Climate/Health desk copy. Zero behavioral or political profiling.",
  },
  {
    slotId: "ctx-general-supporter",
    deskSlug: "default",
    regionScope: "ALL",
    partnerName: "Le Témoin Open Reader Coalition",
    headline: "100% Free Multi-Perspective Journalism — Supported by Analyst Workspaces",
    description: "Every Story Hub, Claim Ledger, and Daily Briefing remains open to all readers without paywalls.",
    destinationLabel: "Review Sustainability Charter",
    destinationPath: "/membership",
    categoryTag: "Institutional Notice · Non-Tracked",
    targetingGuarantee: "Static civic notice. No third-party cookies, ad pixels, or political audience segments.",
  },
];

/**
 * Selects a contextual placement strictly from topic desk & optional region.
 * Note: Intentionally accepts NO bias, political lean, or user profile parameters.
 */
export function matchContextualPartner(input: {
  deskSlug?: string | null;
  region?: RegionBucket | "ALL";
  placementsEnabled?: boolean;
}): ContextualPartnerSlot | null {
  if (input.placementsEnabled === false) return null;

  const desk = (input.deskSlug || "default").toLowerCase().trim();
  const region = input.region || "ALL";

  if (region !== "ALL") {
    const regionalExact = CONTEXTUAL_CATALOG.find(
      (c) => c.regionScope === region && (c.deskSlug === desk || c.deskSlug === "world")
    );
    if (regionalExact) return regionalExact;
  }

  const deskExact = CONTEXTUAL_CATALOG.find((c) => c.deskSlug === desk && c.regionScope === "ALL");
  if (deskExact) return deskExact;

  return CONTEXTUAL_CATALOG[CONTEXTUAL_CATALOG.length - 1];
}

export interface MonetizationScenarioInput {
  monthlyActiveReaders: number;
  pagesPerReaderMonthly: number;
  tier1SharePercent: number; // US/UK/EU share vs India/Global South
  contextualRpmTier1Usd: number; // e.g. $6.50
  contextualRpmIndiaUsd: number; // e.g. $1.40
  proConversionPercent: number; // e.g. 1.5%
  proPriceMonthlyUsd: number; // e.g. $9
  infraCostPerActiveReaderUsd: number; // e.g. $0.015 (RSS caching + Postgres/JSON read path)
}

export interface MonetizationScenarioResult {
  monthlyPageviews: number;
  blendedContextualRpmUsd: number;
  estimatedContextualAdRevenueUsd: number;
  estimatedProMembershipRevenueUsd: number;
  totalEstimatedRevenueUsd: number;
  estimatedInfraCostUsd: number;
  netMonthlyMarginUsd: number;
  breakEvenReadersAtCurrentMix: number;
  assumptionsNote: string;
}

export function computeMonetizationModel(input: MonetizationScenarioInput): MonetizationScenarioResult {
  const readers = Math.max(0, input.monthlyActiveReaders);
  const pagesPerReader = Math.max(1, input.pagesPerReaderMonthly);
  const tier1Share = Math.min(1, Math.max(0, input.tier1SharePercent / 100));
  const otherShare = 1 - tier1Share;

  const monthlyPageviews = Math.round(readers * pagesPerReader);
  const blendedContextualRpmUsd =
    Math.round((tier1Share * input.contextualRpmTier1Usd + otherShare * input.contextualRpmIndiaUsd) * 100) / 100;

  const estimatedContextualAdRevenueUsd = Math.round((monthlyPageviews / 1000) * blendedContextualRpmUsd * 100) / 100;
  const paidSubscribers = readers * Math.max(0, input.proConversionPercent / 100);
  const estimatedProMembershipRevenueUsd = Math.round(paidSubscribers * input.proPriceMonthlyUsd * 100) / 100;

  const totalEstimatedRevenueUsd =
    Math.round((estimatedContextualAdRevenueUsd + estimatedProMembershipRevenueUsd) * 100) / 100;
  const estimatedInfraCostUsd = Math.round(readers * input.infraCostPerActiveReaderUsd * 100) / 100;
  const netMonthlyMarginUsd = Math.round((totalEstimatedRevenueUsd - estimatedInfraCostUsd) * 100) / 100;

  const revPerReader = readers > 0 ? totalEstimatedRevenueUsd / readers : 0;
  const fixedEditorialFloorUsd = 3500; // Baseline minimal wire/hosting & editor review floor
  const contributionPerReader = Math.max(0.001, revPerReader - input.infraCostPerActiveReaderUsd);
  const breakEvenReadersAtCurrentMix = Math.ceil(fixedEditorialFloorUsd / contributionPerReader);

  return {
    monthlyPageviews,
    blendedContextualRpmUsd,
    estimatedContextualAdRevenueUsd,
    estimatedProMembershipRevenueUsd,
    totalEstimatedRevenueUsd,
    estimatedInfraCostUsd,
    netMonthlyMarginUsd,
    breakEvenReadersAtCurrentMix,
    assumptionsNote:
      "Illustrative sustainability model using conservative 2025–2026 contextual RPM benchmarks (no behavioral tracking) and $3,500/mo fixed editorial & hosting floor.",
  };
}

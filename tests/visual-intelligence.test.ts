import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildEventIntelligence,
  buildDailyBriefing,
  buildStoryAtlas,
  classifySourceType,
  normalizeRegionCode,
  type IntelligenceArticleInput,
} from "../shared/visual-intelligence";
import { matchContextualPartner, computeMonetizationModel } from "../shared/contextual-ads";

const sampleCluster: IntelligenceArticleInput[] = [
  {
    id: "art-reuters",
    title: "Reserve Bank of India Holds Repo Rate at 6.5% Amid Urban Food Inflation Caution",
    excerpt: "The Reserve Bank of India monetary policy committee voted 5-1 to hold the benchmark repo rate at 6.5% in Mumbai while projecting 7.2% GDP growth.",
    bodyHtml: "<p>In Mumbai, the Reserve Bank of India kept the repo rate unchanged at 6.5% following quarterly inflation filings.</p>",
    sourceUrl: "https://reuters.com/rbi-rate",
    bias: "center",
    clusterId: "cluster-rbi-policy",
    publishedAt: "2026-12-10T06:00:00Z",
    categories: [{ id: "cat-biz", name: "Business", slug: "business" }],
    publisher: { id: "p-reuters", name: "Reuters", slug: "reuters", country: "GLOBAL", factualityRating: "very_high", ownerName: "Thomson Reuters", ownerType: "corporation" },
  },
  {
    id: "art-hindu",
    title: "RBI Monetary Policy Holds Rate Steady as Rural Credit Demand Recovers",
    excerpt: "The Reserve Bank of India kept the benchmark repo rate at 6.5% in Mumbai while noting easing wholesale food costs and 7.2% GDP growth.",
    bodyHtml: "<p>Policymakers in Mumbai flagged steady manufacturing orders across Gujarat and Tamil Nadu.</p>",
    sourceUrl: "https://thehindu.com/rbi-rate",
    bias: "center",
    clusterId: "cluster-rbi-policy",
    publishedAt: "2026-12-10T07:30:00Z",
    categories: [{ id: "cat-biz", name: "Business", slug: "business" }],
    publisher: { id: "p-hindu", name: "The Hindu", slug: "the-hindu", country: "IN", factualityRating: "high", ownerName: "The Hindu Group", ownerType: "corporation" },
  },
  {
    id: "art-scroll",
    title: "Household Borrowing Squeeze Persists as RBI Delays Rate Relief",
    excerpt: "Critics warn keeping the repo rate at 6.5% slows small-business hiring and urban household relief despite 7.2% GDP forecasts.",
    bodyHtml: "<p>Consumer economists in New Delhi warned of elevated EMI burdens.</p>",
    sourceUrl: "https://scroll.in/rbi-rate",
    bias: "left",
    clusterId: "cluster-rbi-policy",
    publishedAt: "2026-12-10T09:15:00Z",
    categories: [{ id: "cat-biz", name: "Business", slug: "business" }],
    publisher: { id: "p-scroll", name: "Scroll.in", slug: "scroll-in", country: "IN", factualityRating: "high", ownerName: "Scroll Media", ownerType: "corporation" },
  },
  {
    id: "art-swarajya",
    title: "Rupee Stability and Manufacturing Capex Validate RBI's 6.5% Rate Discipline",
    excerpt: "Analysts credit Reserve Bank of India restraint at 6.5% for anchoring foreign bond inflows and 7.2% industrial expansion.",
    bodyHtml: "<p>Bond traders in Mumbai welcomed predictable policy signals.</p>",
    sourceUrl: "https://swarajyamag.com/rbi-rate",
    bias: "right",
    clusterId: "cluster-rbi-policy",
    publishedAt: "2026-12-10T11:00:00Z",
    categories: [{ id: "cat-biz", name: "Business", slug: "business" }],
    publisher: { id: "p-swarajya", name: "Swarajya", slug: "swarajya", country: "IN", factualityRating: "high", ownerName: "Kovai Media", ownerType: "corporation" },
  },
];

describe("Visual Intelligence Engine", () => {
  it("normalizes Indian & international publisher regions accurately even with legacy country tags", () => {
    assert.equal(normalizeRegionCode("US", "The Hindu"), "IN");
    assert.equal(normalizeRegionCode("US", "NDTV"), "IN");
    assert.equal(normalizeRegionCode("GB", "BBC News"), "GB");
    assert.equal(normalizeRegionCode("FR", "Le Témoin"), "EU");
    assert.equal(normalizeRegionCode("US", "Reuters"), "GLOBAL");
  });

  it("classifies source types into Wire Agency, Public Broadcaster, Broadsheet, Digital, and Commentary", () => {
    assert.equal(classifySourceType("Reuters", "corporation", "reuters"), "wire_agency");
    assert.equal(classifySourceType("BBC News", "government", "bbc-news"), "public_broadcaster");
    assert.equal(classifySourceType("The Hindu", "corporation", "the-hindu"), "broadsheet");
    assert.equal(classifySourceType("Scroll.in", "corporation", "scroll-in"), "digital_policy");
    assert.equal(classifySourceType("Fox News", "corporation", "fox-news"), "opinion_broadcast");
  });

  it("builds structured claims, event geography vs publisher regions, velocity, and delta", () => {
    const report = buildEventIntelligence(sampleCluster, []);

    assert.equal(report.totalSources, 4);
    assert.equal(report.biasSummary.left, 1);
    assert.equal(report.biasSummary.center, 2);
    assert.equal(report.biasSummary.right, 1);

    // Must extract Mumbai/New Delhi event anchor and separate local IN vs international GLOBAL outlets
    assert.ok(report.eventLocations.some((l) => l.region === "IN"));
    assert.equal(report.coverage.localVsInternational.localCount, 3);
    assert.equal(report.coverage.localVsInternational.internationalCount, 1);

    // Must classify at least one independently supported claim and one disputed framing claim
    assert.ok(report.claims.some((c) => c.status === "independently_supported"));
    assert.ok(report.claims.some((c) => c.status === "disputed"));

    // Timeline separates event anchor from publication pickups
    assert.ok(report.timeline.some((t) => t.isEventDateDistinction));
    assert.equal(report.whatChanged.pickupSpanHours, 5);
    assert.equal(report.whatChanged.latestOutletName, "Swarajya");
  });

  it("deduplicates Daily Visual Briefing by clusterId and respects regional focus", () => {
    const extraGlobal: IntelligenceArticleInput = {
      id: "art-geneva",
      title: "Geneva Sovereign Compute Accord Sets Mandatory Audits",
      excerpt: "Twenty-seven nations ratified open compute reliability disclosures in Geneva.",
      bias: "center",
      clusterId: "cluster-ai-geneva",
      publishedAt: "2026-12-10T12:00:00Z",
      categories: [{ id: "cat-tech", name: "Technology", slug: "technology" }],
      publisher: { id: "p-lt", name: "Le Témoin", slug: "le-temoin", country: "FR", factualityRating: "very_high" },
    };

    const briefingAll = buildDailyBriefing([...sampleCluster, extraGlobal], "ALL");
    assert.equal(briefingAll.summaryStats.uniqueEventsCount, 2);
    assert.equal(briefingAll.summaryStats.totalDispatchesAnalyzed, 5);

    const allCardIds = [
      ...briefingAll.topGlobal,
      ...briefingAll.indiaRegional,
      ...briefingAll.economyPolicy,
      ...briefingAll.techScience,
    ].map((c) => c.clusterId);
    assert.equal(new Set(allCardIds).size, allCardIds.length, "Daily briefing sections must never repeat a cluster");

    const briefingIndia = buildDailyBriefing([...sampleCluster, extraGlobal], "IN");
    assert.equal(briefingIndia.summaryStats.uniqueEventsCount, 1);
    assert.equal(briefingIndia.indiaRegional[0]?.clusterId, "cluster-rbi-policy");
  });

  it("builds Story Atlas nodes with coordinates and source-type spectrum matrix", () => {
    const atlas = buildStoryAtlas(sampleCluster);
    assert.equal(atlas.totalMappedEvents, 1);
    assert.equal(atlas.nodes[0].eventLocation.region, "IN");
    assert.ok(atlas.nodes[0].eventLocation.lat > 10);
    assert.ok(atlas.sourceTypeMatrix.some((m) => m.sourceType === "wire_agency" && m.total === 1));
  });
});

describe("Contextual Partner & Unit Economics Model", () => {
  it("matches partners strictly by desk & region and honors opt-out toggle", () => {
    assert.equal(matchContextualPartner({ deskSlug: "technology", placementsEnabled: false }), null);
    const techPartner = matchContextualPartner({ deskSlug: "technology", placementsEnabled: true });
    assert.ok(techPartner && techPartner.deskSlug === "technology");
    const indiaPartner = matchContextualPartner({ deskSlug: "world", region: "IN", placementsEnabled: true });
    assert.ok(indiaPartner && indiaPartner.regionScope === "IN");
  });

  it("computes conservative blended RPM and break-even reader volume cleanly", () => {
    const model = computeMonetizationModel({
      monthlyActiveReaders: 100000,
      pagesPerReaderMonthly: 12,
      tier1SharePercent: 55,
      contextualRpmTier1Usd: 8,
      contextualRpmIndiaUsd: 1.8,
      proConversionPercent: 1.5,
      proPriceMonthlyUsd: 9,
      infraCostPerActiveReaderUsd: 0.015,
    });

    assert.equal(model.monthlyPageviews, 1200000);
    assert.ok(model.blendedContextualRpmUsd > 5 && model.blendedContextualRpmUsd < 6);
    assert.ok(model.netMonthlyMarginUsd > 0);
    assert.ok(model.breakEvenReadersAtCurrentMix > 0);
  });
});

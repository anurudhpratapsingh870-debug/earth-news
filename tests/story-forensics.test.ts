import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeClusterForensics,
  auditSourceRhetoric,
  evaluateTopicMonitor,
  formatDossierAsCsv,
  formatDossierAsMarkdown,
} from "../shared/story-forensics";
import { checkPlanQuota, currentMonthKey } from "../shared/plans";

test("analyzeClusterForensics identifies cross-camp consensus claims and factuality weighting", () => {
  const report = analyzeClusterForensics([
    {
      id: "a1",
      publisher: "Reuters",
      bias: "center",
      factuality: "very_high",
      title: "Twenty-Seven Countries Sign Geneva Compute Audit Framework",
      excerpt: "Representatives from twenty-seven countries signed the Geneva Compute Audit Framework establishing eighteen-month safety audits.",
      bodyText: "Delegates in Geneva finalized binding quarterly reliability audits across twenty-seven signatory countries.",
      url: "https://reuters.com/geneva",
    },
    {
      id: "a2",
      publisher: "The Guardian",
      bias: "left",
      factuality: "high",
      title: "Historic Geneva AI Treaty Reins In Monopolies",
      excerpt: "Civil society groups praised the twenty-seven countries signing the Geneva Compute Audit Framework with eighteen-month safety audits.",
      bodyText: "Labor coalitions welcomed binding quarterly audits for public automation.",
      url: "https://theguardian.com/geneva",
    },
    {
      id: "a3",
      publisher: "Hyperpartisan Tabloid",
      bias: "right",
      factuality: "low",
      title: "Shocking Geneva Crisis Slams Tech Startups",
      excerpt: "Industry warns of steep compliance burdens.",
      url: "https://tabloid.example.com",
    },
  ]);

  assert.equal(report.totalSources, 3);
  assert.equal(report.highFactualitySources, 2);
  assert.equal(report.highFactualityPercent, 67);
  assert.equal(report.evidenceQualityLabel, "Cross-Spectrum Verified");
  assert.ok(report.consensusClaims.length >= 1);
  assert.ok(report.consensusClaims[0].campsCovered.includes("center"));
  assert.ok(report.consensusClaims[0].campsCovered.includes("left"));
  // Factuality weighting downweights low-factuality right tabloid compared to raw 33%
  assert.ok(report.factualityWeightedBias.rightPercent < 25);
});

test("auditSourceRhetoric counts quotes, numbers, and loaded terms accurately", () => {
  const cleanWire = auditSourceRhetoric({
    id: "w1",
    publisher: "Associated Press",
    bias: "center",
    factuality: "very_high",
    title: "Central Banks Hold Benchmark Rate at 4.25 Percent",
    excerpt: "Policymakers held rates steady for 12 months.",
    bodyText: '"We expect gradual normalization through mid-year," Governor Moreau told reporters alongside 27 finance ministers.',
    url: "https://apnews.com/rates",
  });
  assert.equal(cleanWire.namedQuotesCount, 1);
  assert.ok(cleanWire.numericFactsCount >= 2);
  assert.equal(cleanWire.loadedTermsFound.length, 0);
  assert.equal(cleanWire.toneSignal, "matter_of_fact");

  const loaded = auditSourceRhetoric({
    id: "t1",
    publisher: "Tabloid",
    bias: "right",
    factuality: "low",
    title: "Shocking Crisis Slams reckless leaders",
    excerpt: "An explosive scandal creates catastrophic chaos.",
    url: "https://example.com",
  });
  assert.ok(loaded.loadedTermsFound.length >= 3);
  assert.equal(loaded.toneSignal, "emphatic");
});

test("evaluateTopicMonitor computes Share-of-Voice and Blindspot signal", () => {
  const result = evaluateTopicMonitor("nuclear, grid", "high_only", [
    {
      id: "1",
      title: "Midwest States Approve Modular Nuclear Permits",
      excerpt: "Six legislatures cut permitting timelines.",
      bias: "right",
      factualityRating: "high",
      publisherName: "The Wall Street Journal",
      categoryNames: ["Business"],
      publishedAt: new Date(),
    },
    {
      id: "2",
      title: "Utilities Back Nuclear Grid Expansion",
      excerpt: "Capital budgets expand across rural power stations.",
      bias: "right",
      factualityRating: "very_high",
      publisherName: "National Review",
      categoryNames: ["Politics"],
      publishedAt: new Date(),
    },
    {
      id: "3",
      title: "Tabloid Nuclear Rumor",
      excerpt: "Nuclear grid rumor.",
      bias: "left",
      factualityRating: "low",
      publisherName: "LowFact",
      categoryNames: ["Politics"],
      publishedAt: new Date(),
    },
  ]);

  assert.equal(result.totalMatches, 2);
  assert.equal(result.biasDistribution.rightPercent, 100);
  assert.equal(result.blindspotSignal, "missed_by_left");
});

test("formatDossierAsMarkdown & formatDossierAsCsv properly escape quotes and newlines", () => {
  const items = [
    {
      articleId: "art-1",
      title: 'Accord, "Geneva" Draft',
      publisherName: "Le Témoin",
      bias: "center" as const,
      factuality: "very_high",
      ownerName: "Le Témoin Trust",
      publishedAt: "2026-12-12T00:00:00.000Z",
      url: "https://letemoin.press/article/art-1",
      note: 'Contains comma, and "quoted" note',
    },
  ];
  const md = formatDossierAsMarkdown(
    { title: "Compute Brief", description: "EU safety tracking", updatedAt: "2026-12-12" },
    items,
    [
      {
        articleTitle: 'Accord, "Geneva" Draft',
        publisherName: "Le Témoin",
        bias: "center",
        quoteText: "Trust requires open ledgers.",
        note: "Key quote",
        createdAt: "2026-12-12",
      },
    ]
  );
  assert.ok(md.includes("# Compute Brief"));
  assert.ok(md.includes("Trust requires open ledgers."));

  const csv = formatDossierAsCsv("Compute Brief", items);
  assert.ok(csv.includes('"Accord, ""Geneva"" Draft"'));
  assert.ok(csv.includes('"Contains comma, and ""quoted"" note"'));
});

test("checkPlanQuota enforces free limits and allows unlimited on Analyst Pro", () => {
  const freeBlocked = checkPlanQuota(
    {
      tier: "free",
      monthKey: currentMonthKey(),
      dossiersCount: 2,
      monitorsCount: 1,
      highlightsCount: 0,
      exportsThisMonth: 5,
      customFeedsCount: 0,
    },
    "dossiers"
  );
  assert.equal(freeBlocked.allowed, false);
  assert.equal(freeBlocked.limit, 2);

  const freeExportBlocked = checkPlanQuota(
    {
      tier: "free",
      monthKey: currentMonthKey(),
      dossiersCount: 1,
      monitorsCount: 1,
      highlightsCount: 0,
      exportsThisMonth: 5,
      customFeedsCount: 0,
    },
    "exports"
  );
  assert.equal(freeExportBlocked.allowed, false);

  const proAllowed = checkPlanQuota(
    {
      tier: "pro",
      monthKey: currentMonthKey(),
      dossiersCount: 18,
      monitorsCount: 12,
      highlightsCount: 100,
      exportsThisMonth: 45,
      customFeedsCount: 4,
    },
    "dossiers"
  );
  assert.equal(proAllowed.allowed, true);
  assert.equal(proAllowed.limit, -1);
});

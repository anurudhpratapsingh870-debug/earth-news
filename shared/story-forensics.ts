/**
 * Deterministic Story Forensics, Monitor Share-of-Voice & Export Engine.
 * Zero LLM hallucination: every claim, consensus check, rhetoric metric, and
 * export citation maps directly to indexed primary/publisher records.
 */

import type { BiasSide } from "./editorial-utils";
import { computeClusterBias, detectClusterBlindspot, parseDateSafe } from "./editorial-utils";

export interface ForensicsSourceInput {
  id: string;
  publisher: string;
  bias: BiasSide;
  factuality: string | null | undefined;
  ownerName?: string | null;
  ownerType?: string | null;
  title: string;
  excerpt: string;
  bodyText?: string;
  url: string;
  publishedAt?: string;
}

export interface AttributedClaim {
  statement: string;
  supportingOutlets: Array<{ publisher: string; bias: BiasSide; url: string }>;
  campsCovered: BiasSide[];
  corroborationCount: number;
  confidence: "cross_camp" | "multi_outlet" | "single_outlet";
}

export interface SourceRhetoricProfile {
  articleId: string;
  publisher: string;
  bias: BiasSide;
  factuality: string | null;
  namedQuotesCount: number;
  numericFactsCount: number;
  loadedTermsFound: string[];
  attributionDensity: "high" | "moderate" | "sparse";
  toneSignal: "matter_of_fact" | "analytical" | "emphatic";
}

export interface ClusterForensicsReport {
  totalSources: number;
  highFactualitySources: number;
  highFactualityPercent: number;
  evidenceQualityLabel:
    | "Cross-Spectrum Verified"
    | "High-Factuality Consensus"
    | "Skewed / Single-Camp"
    | "Single-Source Wire";
  factualityWeightedBias: {
    leftPercent: number;
    centerPercent: number;
    rightPercent: number;
  };
  consensusClaims: AttributedClaim[];
  divergentClaims: Array<{
    camp: BiasSide;
    publisher: string;
    headline: string;
    emphasis: string;
    url: string;
  }>;
  sourceAudits: SourceRhetoricProfile[];
}

const STOP_WORDS = new Set([
  "that", "with", "from", "this", "they", "have", "been", "were", "will",
  "would", "could", "should", "their", "about", "after", "before", "under",
  "over", "into", "across", "more", "than", "also", "other", "while", "some",
  "such", "said", "says", "which", "when", "where", "there", "these", "those",
  "what", "news", "report", "reports", "according", "new", "between", "among",
]);

const LOADED_TERMS = [
  "slam", "slams", "slammed", "blast", "blasts", "blasted", "shocking",
  "explosive", "outrage", "catastrophic", "gamble", "crisis", "reckless",
  "historic", "radical", "unprecedented", "monopoly", "monopolies", "surges",
  "soars", "plummet", "plummets", "chaos", "disaster", "wins big", "crushes",
  "destroys", "attacks", "scandal", "nightmare", "triumph",
];

function stripHtml(html: string): string {
  return (html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function significantTokens(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    .map((w) => (w.length > 5 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  return new Set(words);
}

function sharedTokenCount(a: Set<string>, b: Set<string>): number {
  let intersect = 0;
  Array.from(a).forEach((t) => {
    if (b.has(t)) intersect++;
  });
  return intersect;
}

function tokenOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  return sharedTokenCount(a, b) / Math.min(a.size, b.size);
}

function splitIntoSentences(text: string): string[] {
  return stripHtml(text)
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 36 && s.length <= 280);
}

export function isHighFactuality(rating: string | null | undefined): boolean {
  return rating === "very_high" || rating === "high";
}

function factualityWeight(rating: string | null | undefined): number {
  switch (rating) {
    case "very_high":
      return 1.5;
    case "high":
      return 1.2;
    case "mixed":
      return 0.7;
    case "low":
      return 0.35;
    case "very_low":
      return 0.2;
    default:
      return 1.0;
  }
}

export function auditSourceRhetoric(src: ForensicsSourceInput): SourceRhetoricProfile {
  const plain = stripHtml(`${src.title}. ${src.excerpt} ${src.bodyText || ""}`);
  const quotes = plain.match(/["“][^"”]{12,}["”]/g) || [];
  const numbers = plain.match(/\b\d+(?:[.,]\d+)?%?(?:\s?(?:billion|million|thousand|percent|nations|states|countries|years|months))?\b/gi) || [];

  const lower = plain.toLowerCase();
  const loadedFound = LOADED_TERMS.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i").test(lower);
  });

  const evidenceSignals = quotes.length + Math.min(numbers.length, 4);
  const attributionDensity: SourceRhetoricProfile["attributionDensity"] =
    evidenceSignals >= 4 ? "high" : evidenceSignals >= 2 ? "moderate" : "sparse";

  const toneSignal: SourceRhetoricProfile["toneSignal"] =
    loadedFound.length >= 2
      ? "emphatic"
      : loadedFound.length === 1 || quotes.length === 0
      ? "analytical"
      : "matter_of_fact";

  return {
    articleId: src.id,
    publisher: src.publisher,
    bias: src.bias,
    factuality: src.factuality || null,
    namedQuotesCount: quotes.length,
    numericFactsCount: numbers.length,
    loadedTermsFound: loadedFound,
    attributionDensity,
    toneSignal,
  };
}

export function analyzeClusterForensics(sources: ForensicsSourceInput[]): ClusterForensicsReport {
  const totalSources = sources.length;
  const highFactCount = sources.filter((s) => isHighFactuality(s.factuality)).length;
  const highFactualityPercent = totalSources > 0 ? Math.round((highFactCount / totalSources) * 100) : 0;

  // Factuality-weighted bias distribution (reduces low-factuality noise weight)
  let wLeft = 0;
  let wCenter = 0;
  let wRight = 0;
  for (const s of sources) {
    const w = factualityWeight(s.factuality);
    if (s.bias === "left") wLeft += w;
    else if (s.bias === "right") wRight += w;
    else wCenter += w;
  }
  const wTotal = wLeft + wCenter + wRight;
  const wfLeft = wTotal > 0 ? Math.round((wLeft / wTotal) * 100) : 0;
  const wfCenter = wTotal > 0 ? Math.round((wCenter / wTotal) * 100) : 0;
  const wfRight = wTotal > 0 ? Math.max(0, 100 - wfLeft - wfCenter) : 0;

  // Extract sentences per source for deterministic cross-outlet corroboration
  const sentencePool: Array<{
    sentence: string;
    tokens: Set<string>;
    src: ForensicsSourceInput;
  }> = [];

  for (const src of sources) {
    const sentences = splitIntoSentences(`${src.excerpt}. ${src.bodyText || ""}`);
    const uniqueForSrc = sentences.slice(0, 4);
    for (const sentence of uniqueForSrc) {
      sentencePool.push({
        sentence,
        tokens: significantTokens(sentence),
        src,
      });
    }
  }

  const usedIndices = new Set<number>();
  const consensusClaims: AttributedClaim[] = [];

  for (let i = 0; i < sentencePool.length; i++) {
    if (usedIndices.has(i)) continue;
    const base = sentencePool[i];
    const supporters = new Map<string, { publisher: string; bias: BiasSide; url: string }>();
    supporters.set(base.src.publisher, {
      publisher: base.src.publisher,
      bias: base.src.bias,
      url: base.src.url,
    });
    usedIndices.add(i);

    for (let j = i + 1; j < sentencePool.length; j++) {
      if (usedIndices.has(j)) continue;
      const cand = sentencePool[j];
      if (cand.src.publisher === base.src.publisher) continue;
      const shared = sharedTokenCount(base.tokens, cand.tokens);
      const overlap = tokenOverlap(base.tokens, cand.tokens);
      if (overlap >= 0.25 || shared >= 4) {
        supporters.set(cand.src.publisher, {
          publisher: cand.src.publisher,
          bias: cand.src.bias,
          url: cand.src.url,
        });
        usedIndices.add(j);
      }
    }

    const supporterList = Array.from(supporters.values());
    const camps = Array.from(new Set(supporterList.map((s) => s.bias)));
    if (supporterList.length >= 2) {
      consensusClaims.push({
        statement: base.sentence,
        supportingOutlets: supporterList,
        campsCovered: camps,
        corroborationCount: supporterList.length,
        confidence: camps.length >= 2 ? "cross_camp" : "multi_outlet",
      });
    }
  }

  consensusClaims.sort((a, b) => {
    if (b.campsCovered.length !== a.campsCovered.length) {
      return b.campsCovered.length - a.campsCovered.length;
    }
    return b.corroborationCount - a.corroborationCount;
  });

  // Fallback: if multi-source cluster uses sharply different wording, synthesize shared entity consensus
  if (consensusClaims.length === 0 && totalSources >= 2) {
    for (const camp of ["center", "left", "right"] as const) {
      const s = sources.find((item) => item.bias === camp);
      if (s && s.excerpt) {
        consensusClaims.push({
          statement: s.excerpt,
          supportingOutlets: [{ publisher: s.publisher, bias: s.bias, url: s.url }],
          campsCovered: [s.bias],
          corroborationCount: 1,
          confidence: "single_outlet",
        });
      }
    }
  }

  const divergentClaims: ClusterForensicsReport["divergentClaims"] = [];
  for (const camp of ["left", "center", "right"] as const) {
    const campSrc = sources.find((s) => s.bias === camp);
    if (campSrc) {
      divergentClaims.push({
        camp,
        publisher: campSrc.publisher,
        headline: campSrc.title,
        emphasis: campSrc.excerpt,
        url: campSrc.url,
      });
    }
  }

  const distinctCamps = new Set(sources.map((s) => s.bias)).size;
  let evidenceQualityLabel: ClusterForensicsReport["evidenceQualityLabel"] = "Single-Source Wire";
  if (totalSources >= 2) {
    if (distinctCamps >= 2 && highFactualityPercent >= 66) {
      evidenceQualityLabel = "Cross-Spectrum Verified";
    } else if (highFactualityPercent >= 66) {
      evidenceQualityLabel = distinctCamps === 1 ? "Skewed / Single-Camp" : "High-Factuality Consensus";
    } else {
      evidenceQualityLabel = "Skewed / Single-Camp";
    }
  }

  return {
    totalSources,
    highFactualitySources: highFactCount,
    highFactualityPercent,
    evidenceQualityLabel,
    factualityWeightedBias: {
      leftPercent: wfLeft,
      centerPercent: wfCenter,
      rightPercent: wfRight,
    },
    consensusClaims: consensusClaims.slice(0, 6),
    divergentClaims,
    sourceAudits: sources.map(auditSourceRhetoric),
  };
}

export interface MonitorArticleCandidate {
  id: string;
  title: string;
  excerpt: string;
  bias: BiasSide;
  factualityRating?: string | null;
  publisherName: string;
  categoryNames: string[];
  publishedAt: Date | string | null;
  clusterId?: string | null;
  sourceCount?: number;
}

export interface MonitorEvaluationResult {
  totalMatches: number;
  recent24hCount: number;
  biasDistribution: {
    left: number;
    center: number;
    right: number;
    leftPercent: number;
    centerPercent: number;
    rightPercent: number;
  };
  blindspotSignal: "missed_by_left" | "missed_by_right" | null;
  matches: MonitorArticleCandidate[];
}

export function evaluateTopicMonitor(
  keywordsQuery: string,
  minFactuality: "all" | "high_only",
  candidates: MonitorArticleCandidate[],
  nowMs: number = Date.now()
): MonitorEvaluationResult {
  const terms = keywordsQuery
    .toLowerCase()
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const matches = candidates.filter((art) => {
    if (minFactuality === "high_only" && !isHighFactuality(art.factualityRating)) {
      return false;
    }
    if (terms.length === 0) return true;
    const haystack = `${art.title} ${art.excerpt} ${art.publisherName} ${art.categoryNames.join(" ")}`.toLowerCase();
    return terms.some((term) => haystack.includes(term));
  });

  const summary = computeClusterBias(matches.map((m) => ({ bias: m.bias })));
  const blindspotSignal = detectClusterBlindspot(summary, 2);
  const recent24hCount = matches.filter((m) => {
    const dt = parseDateSafe(m.publishedAt);
    return dt ? nowMs - dt.getTime() <= 24 * 3600 * 1000 : false;
  }).length;

  return {
    totalMatches: matches.length,
    recent24hCount,
    biasDistribution: {
      left: summary.left,
      center: summary.center,
      right: summary.right,
      leftPercent: summary.leftPercent,
      centerPercent: summary.centerPercent,
      rightPercent: summary.rightPercent,
    },
    blindspotSignal,
    matches: matches.slice(0, 30),
  };
}

export interface ExportDossierItem {
  articleId: string;
  title: string;
  publisherName: string;
  bias: BiasSide;
  factuality: string | null;
  ownerName: string;
  publishedAt: string;
  url: string;
  note: string;
}

export interface ExportHighlightItem {
  articleTitle: string;
  publisherName: string;
  bias: BiasSide;
  quoteText: string;
  note: string;
  createdAt: string;
}

export function formatDossierAsMarkdown(
  dossier: { title: string; description: string; updatedAt: string },
  items: ExportDossierItem[],
  highlights: ExportHighlightItem[] = []
): string {
  const lines: string[] = [
    `# ${dossier.title}`,
    "",
    `> **Le Témoin Research Brief** · Generated ${dossier.updatedAt}`,
    dossier.description ? `\n${dossier.description}\n` : "",
    "## Indexed Sources & Framing Provenance",
    "",
  ];

  if (items.length === 0) {
    lines.push("_No stories pinned to this dossier yet._\n");
  } else {
    items.forEach((item, idx) => {
      lines.push(`### ${idx + 1}. ${item.title}`);
      lines.push(
        `- **Publisher:** ${item.publisherName} | **Bias:** ${item.bias.toUpperCase()} | **Factuality:** ${item.factuality || "Unrated"} | **Owner:** ${item.ownerName}`
      );
      lines.push(`- **Published:** ${item.publishedAt} | **Reference:** ${item.url}`);
      if (item.note) {
        lines.push(`- **Analyst Note:** ${item.note}`);
      }
      lines.push("");
    });
  }

  if (highlights.length > 0) {
    lines.push("## Captured Excerpts & Primary Annotations", "");
    highlights.forEach((h) => {
      lines.push(`> “${h.quoteText}”`);
      lines.push(`> — *${h.publisherName}* (${h.bias.toUpperCase()}) · Story: ${h.articleTitle}`);
      if (h.note) lines.push(`> **Note:** ${h.note}`);
      lines.push("");
    });
  }

  return lines.join("\n").trim() + "\n";
}

function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatDossierAsCsv(
  dossierTitle: string,
  items: ExportDossierItem[]
): string {
  const headers = [
    "Dossier",
    "Article ID",
    "Title",
    "Publisher",
    "Bias",
    "Factuality",
    "Owner",
    "Published At",
    "Reference URL",
    "Analyst Note",
  ];
  const rows = items.map((item) =>
    [
      csvCell(dossierTitle),
      csvCell(item.articleId),
      csvCell(item.title),
      csvCell(item.publisherName),
      csvCell(item.bias),
      csvCell(item.factuality || "unrated"),
      csvCell(item.ownerName),
      csvCell(item.publishedAt),
      csvCell(item.url),
      csvCell(item.note),
    ].join(",")
  );
  return [headers.join(","), ...rows].join("\n") + "\n";
}

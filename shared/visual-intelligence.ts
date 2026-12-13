/**
 * Pure Visual News Intelligence Engine for Le Témoin.
 *
 * Strictly deterministic & evidence-backed (zero LLM hallucinations):
 * - Separates Event Date vs. Publication Date & Editorial Corrections
 * - Separates Event Geography from Publisher Jurisdiction (Local vs International)
 * - Classifies Claims strictly from indexed cluster corroboration & attribution
 * - Aggregates Multi-Dimensional Coverage (Region, Source Type, Factuality, Velocity)
 * - Curates deduplicated Daily Visual Briefings & Geospatial Story Atlas nodes
 */

import { computeClusterBias, detectClusterBlindspot, parseDateSafe, type BiasSide, type ClusterBiasSummary } from "./editorial-utils";
import { analyzeClusterForensics, isHighFactuality, type ForensicsSourceInput } from "./story-forensics";

export type RegionBucket = "IN" | "US" | "GB" | "EU" | "GLOBAL";

export type SourceTypeCategory =
  | "wire_agency"
  | "public_broadcaster"
  | "broadsheet"
  | "digital_policy"
  | "opinion_broadcast";

export type EvidenceStatus =
  | "independently_supported"
  | "primary_evidence"
  | "reported_unverified"
  | "disputed";

export interface IntelligenceArticleInput {
  id: string;
  title: string;
  excerpt: string;
  bodyHtml?: string | null;
  fullContent?: string | null;
  sourceUrl?: string | null;
  heroImageUrl?: string | null;
  bias: BiasSide;
  clusterId?: string | null;
  publishedAt?: Date | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  corrections?: Array<{ id: string; note: string; correctedBy: string; correctedAt: string }> | null;
  categories?: Array<{ id: string; name: string; slug: string }>;
  publisher: {
    id: string;
    name: string;
    slug?: string;
    country?: string | null;
    factualityRating?: string | null;
    ownerName?: string | null;
    ownerType?: string | null;
  };
}

export interface GeoLocationAnchor {
  label: string;
  region: RegionBucket;
  lat: number;
  lon: number;
}

export interface StructuredClaim {
  id: string;
  statement: string;
  status: EvidenceStatus;
  statusLabel: string;
  rationale: string;
  corroborationCount: number;
  campsCovered: BiasSide[];
  supportingOutlets: Array<{
    articleId: string;
    publisher: string;
    bias: BiasSide;
    factuality: string | null;
    url: string;
  }>;
}

export interface TimelineEventItem {
  id: string;
  kind: "event_anchor" | "initial_report" | "cluster_pickup" | "correction";
  timestamp: string;
  dateLabel: string;
  title: string;
  detail: string;
  publisher?: string;
  bias?: BiasSide;
  isEventDateDistinction: boolean;
}

export interface VelocityBucket {
  label: string;
  left: number;
  center: number;
  right: number;
  total: number;
}

export interface EntityConnection {
  name: string;
  type: "institution" | "location" | "person" | "policy";
  mentions: number;
}

export interface MultiDimensionalCoverage {
  byRegion: Array<{ region: RegionBucket; label: string; count: number; percent: number }>;
  bySourceType: Array<{ sourceType: SourceTypeCategory; label: string; count: number; percent: number }>;
  byFactuality: Array<{ tier: string; label: string; count: number; percent: number }>;
  localVsInternational: {
    eventRegion: RegionBucket;
    eventLocationLabel: string;
    localCount: number;
    internationalCount: number;
    summary: string;
  };
}

export interface WhatChangedDelta {
  hasRecentUpdates: boolean;
  latestOutletName: string | null;
  latestPublishedAt: string | null;
  pickupSpanHours: number;
  correctionsCount: number;
  summaryPoints: string[];
  watchNext: string[];
}

export interface EventIntelligenceReport {
  clusterId: string;
  canonicalTitle: string;
  categoryName: string;
  categorySlug: string;
  whatHappened: string;
  confirmedSummary: string;
  uncertainOrDivergentSummary: string;
  totalSources: number;
  biasSummary: ClusterBiasSummary;
  evidenceQualityLabel: string;
  highFactualityPercent: number;
  claims: StructuredClaim[];
  timeline: TimelineEventItem[];
  velocity: VelocityBucket[];
  coverage: MultiDimensionalCoverage;
  eventLocations: GeoLocationAnchor[];
  publisherJurisdictions: Array<{ country: string; region: RegionBucket; count: number }>;
  entities: EntityConnection[];
  whatChanged: WhatChangedDelta;
  commonCoreFacts: string[];
  divergentAngles: Array<{
    camp: BiasSide;
    publisher: string;
    headline: string;
    emphasis: string;
    sourceTypeLabel: string;
    region: RegionBucket;
    articleId: string;
    url: string;
  }>;
  relatedStories: Array<{
    id: string;
    title: string;
    publisherName: string;
    bias: BiasSide;
    region: RegionBucket;
    sharedEntities: string[];
    publishedAt: string;
  }>;
}

export interface BriefingStoryCard {
  id: string;
  clusterId: string;
  title: string;
  summary: string;
  categoryName: string;
  categorySlug: string;
  publisherName: string;
  publisherCountry: string;
  region: RegionBucket;
  eventLocationLabel: string;
  bias: BiasSide;
  factuality: string | null;
  heroImageUrl: string | null;
  publishedAt: string;
  totalSources: number;
  biasSummary: ClusterBiasSummary;
  highFactualityPercent: number;
  evidenceBadge: string;
  whatChangedNote: string | null;
  sparseNote: string | null;
}

export interface DailyVisualBriefing {
  generatedAt: string;
  focusRegion: "ALL" | RegionBucket;
  estimatedReadMinutes: number;
  summaryStats: {
    uniqueEventsCount: number;
    totalDispatchesAnalyzed: number;
    highFactualityPercent: number;
    biasCounts: { left: number; center: number; right: number };
    regionBreakdown: Array<{ region: RegionBucket; label: string; count: number }>;
  };
  topGlobal: BriefingStoryCard[];
  indiaRegional: BriefingStoryCard[];
  economyPolicy: BriefingStoryCard[];
  techScience: BriefingStoryCard[];
  developingDeltas: BriefingStoryCard[];
  sparseCoverageWatch: BriefingStoryCard[];
  categoryTelemetry: Array<{
    desk: string;
    clusters: number;
    sources: number;
    highFactualityPct: number;
    indiaCoverageCount: number;
  }>;
}

export interface StoryAtlasNode {
  id: string;
  clusterId: string;
  title: string;
  summary: string;
  categoryName: string;
  eventLocation: GeoLocationAnchor;
  publisherRegions: Array<{ region: RegionBucket; count: number }>;
  localVsInternational: { localCount: number; internationalCount: number };
  totalSources: number;
  biasSummary: ClusterBiasSummary;
  highFactualityPercent: number;
  isSkewedCoverage: boolean;
  publishedAt: string;
  leadPublisher: string;
}

export interface StoryAtlasPayload {
  generatedAt: string;
  totalMappedEvents: number;
  nodes: StoryAtlasNode[];
  regionSummary: Array<{
    region: RegionBucket;
    label: string;
    eventsOccurringHere: number;
    dispatchesPublishedHere: number;
    avgSourcesPerEvent: number;
  }>;
  sourceTypeMatrix: Array<{
    sourceType: SourceTypeCategory;
    label: string;
    left: number;
    center: number;
    right: number;
    total: number;
  }>;
}

export const REGION_LABELS: Record<RegionBucket, string> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  EU: "Europe",
  GLOBAL: "Global / International",
};

export const SOURCE_TYPE_LABELS: Record<SourceTypeCategory, string> = {
  wire_agency: "Wire Agency",
  public_broadcaster: "Public Broadcaster",
  broadsheet: "Broadsheet & Daily",
  digital_policy: "Digital & Policy Desk",
  opinion_broadcast: "Broadcast & Commentary",
};

const GAZETTEER: Array<{ patterns: RegExp[]; anchor: GeoLocationAnchor }> = [
  { patterns: [/\bnew delhi\b/i, /\bdelhi\b/i, /\brbi\b/i, /\bloksabha\b/i, /\brajya sabha\b/i, /\bsebi\b/i], anchor: { label: "New Delhi, India", region: "IN", lat: 28.61, lon: 77.21 } },
  { patterns: [/\bmumbai\b/i, /\bbombay\b/i, /\bdalal street\b/i, /\bmaharashtra\b/i], anchor: { label: "Mumbai, India", region: "IN", lat: 19.08, lon: 72.88 } },
  { patterns: [/\bbengaluru\b/i, /\bbangalore\b/i, /\bkarnataka\b/i], anchor: { label: "Bengaluru, India", region: "IN", lat: 12.97, lon: 77.59 } },
  { patterns: [/\bchennai\b/i, /\btamil nadu\b/i], anchor: { label: "Chennai, India", region: "IN", lat: 13.08, lon: 80.27 } },
  { patterns: [/\bhyderabad\b/i, /\btelangana\b/i], anchor: { label: "Hyderabad, India", region: "IN", lat: 17.39, lon: 78.49 } },
  { patterns: [/\bkolkata\b/i, /\bwest bengal\b/i], anchor: { label: "Kolkata, India", region: "IN", lat: 22.57, lon: 88.36 } },
  { patterns: [/\bkashmir\b/i, /\bsrinagar\b/i, /\bjammu\b/i], anchor: { label: "Jammu & Kashmir, India", region: "IN", lat: 34.08, lon: 74.8 } },
  { patterns: [/\bindia\b/i, /\bindian\b/i, /\bupi\b/i, /\brupee\b/i, /\bniti aayog\b/i], anchor: { label: "India (National)", region: "IN", lat: 22.5, lon: 79.0 } },
  { patterns: [/\bserbia\b/i, /\bserbian\b/i, /\bbelgrade\b/i], anchor: { label: "Belgrade / Serbia", region: "EU", lat: 44.79, lon: 20.45 } },
  { patterns: [/\bukraine\b/i, /\bkyiv\b/i, /\bkiev\b/i], anchor: { label: "Kyiv / Ukraine", region: "EU", lat: 50.45, lon: 30.52 } },
  { patterns: [/\bgeneva\b/i, /\bpalais des nations\b/i, /\bswitzerland\b/i], anchor: { label: "Geneva, Switzerland", region: "EU", lat: 46.2, lon: 6.14 } },
  { patterns: [/\bbrussels\b/i, /\beuropean union\b/i, /\beu\b/i], anchor: { label: "Brussels, EU", region: "EU", lat: 50.85, lon: 4.35 } },
  { patterns: [/\bfrankfurt\b/i, /\becb\b/i, /\bgermany\b/i, /\bberlin\b/i], anchor: { label: "Frankfurt / Germany", region: "EU", lat: 50.11, lon: 8.68 } },
  { patterns: [/\bparis\b/i, /\bfrance\b/i, /\bmarseille\b/i, /\bmacron\b/i], anchor: { label: "France", region: "EU", lat: 48.86, lon: 2.35 } },
  { patterns: [/\bvalencia\b/i, /\bgenoa\b/i, /\bsouthern europe\b/i, /\bspain\b/i, /\bitaly\b/i], anchor: { label: "Southern Europe", region: "EU", lat: 42.5, lon: 7.0 } },
  { patterns: [/\bnorth sea\b/i, /\boffshore wind\b/i, /\bnorway\b/i], anchor: { label: "North Sea Corridor", region: "EU", lat: 56.5, lon: 3.0 } },
  { patterns: [/\blondon\b/i, /\bbritain\b/i, /\bbritish\b/i, /\buk\b/i, /\bwestminster\b/i, /\bbank of england\b/i], anchor: { label: "London, UK", region: "GB", lat: 51.51, lon: -0.13 } },
  { patterns: [/\bmiami\b/i, /\bdoral\b/i, /\bflorida\b/i], anchor: { label: "Miami / Florida, USA", region: "US", lat: 25.76, lon: -80.19 } },
  { patterns: [/\bwashington\b/i, /\bwhite house\b/i, /\bcongress\b/i, /\bfederal\b/i, /\bfed\b/i, /\bsenate\b/i], anchor: { label: "Washington, D.C.", region: "US", lat: 38.9, lon: -77.04 } },
  { patterns: [/\bnew york\b/i, /\bwall street\b/i, /\bunited nations\b/i], anchor: { label: "New York, USA", region: "US", lat: 40.71, lon: -74.01 } },
  { patterns: [/\bsilicon valley\b/i, /\bsan francisco\b/i, /\bcalifornia\b/i], anchor: { label: "California, USA", region: "US", lat: 37.77, lon: -122.42 } },
  { patterns: [/\bmidwest\b/i, /\bheartland\b/i, /\bsix state/i, /\brural\b/i], anchor: { label: "Midwest United States", region: "US", lat: 41.6, lon: -93.6 } },
  { patterns: [/\bcanada\b/i, /\bottawa\b/i, /\btoronto\b/i], anchor: { label: "Ottawa / Canada", region: "GLOBAL", lat: 45.42, lon: -75.7 } },
  { patterns: [/\bisrael\b/i, /\bisraeli\b/i, /\bgaza\b/i, /\bjerusalem\b/i, /\btel aviv\b/i], anchor: { label: "Israel & Gaza", region: "GLOBAL", lat: 31.77, lon: 35.21 } },
  { patterns: [/\bwest africa\b/i, /\bafrica\b/i], anchor: { label: "West Africa", region: "GLOBAL", lat: 9.0, lon: -5.0 } },
  { patterns: [/\bsouth asia\b/i, /\basia\b/i, /\bsingapore\b/i, /\btokyo\b/i, /\bbeijing\b/i, /\bchina\b/i, /\bjapan\b/i], anchor: { label: "Asia-Pacific", region: "GLOBAL", lat: 24.0, lon: 108.0 } },
  { patterns: [/\bhigh seas\b/i, /\binternational waters\b/i, /\bocean\b/i, /\bmaritime\b/i], anchor: { label: "International Waters", region: "GLOBAL", lat: 18.0, lon: -28.0 } },
];

export function normalizeRegionCode(countryOrRegion: string | null | undefined, publisherName?: string): RegionBucket {
  const c = (countryOrRegion || "").trim().toUpperCase();
  const p = (publisherName || "").toLowerCase();

  if (/\b(reuters|associated press|al jazeera|scmp|south china morning post|straits times|japan times)\b/.test(p)) {
    return "GLOBAL";
  }

  // Check explicit Indian outlets first so legacy seeds tagged incorrectly are still properly classified
  if (
    c === "IN" ||
    c === "INDIA" ||
    /\b(the hindu|indian express|ndtv|times of india|hindustan times|economic times|business standard|news18|zee news|scroll|quint|the wire|opindia|swarajya|theprint|livemint|mint|deccan herald|tribuneindia|greater kashmir|firstpost|businessline|financial express)\b/.test(
      p
    )
  ) {
    return "IN";
  }
  if (c === "GB" || c === "UK" || /\b(bbc|the guardian|telegraph|independent|sky news|financial times|economist)\b/.test(p)) {
    return "GB";
  }
  if (c === "FR" || c === "DE" || c === "EU" || /\b(le témoin|le temoin|france 24|deutsche welle|euronews|le monde|le figaro|irish times)\b/.test(p)) {
    return "EU";
  }
  if (c === "US" || c === "USA" || /\b(new york times|washington post|wall street journal|fox news|cnn|npr|pbs|national review|politico|propublica|axios|the hill|msnbc|breitbart|daily wire|new york post|abc news|cbs news|usa today|forbes|bloomberg|cnbc|vox|the atlantic)\b/.test(p)) {
    return "US";
  }
  return "GLOBAL";
}

export function classifySourceType(
  publisherName: string,
  ownerType?: string | null,
  slug?: string | null
): SourceTypeCategory {
  const name = (publisherName || "").toLowerCase();
  const s = (slug || "").toLowerCase();

  if (/\b(reuters|associated press|ap news|afp|pti|xinhua|tass)\b/.test(name) || s.includes("reuters")) {
    return "wire_agency";
  }
  if (
    ownerType === "government" ||
    /\b(bbc|npr|pbs|france 24|deutsche welle|dw|cbc|abc news australia)\b/.test(name)
  ) {
    return "public_broadcaster";
  }
  if (
    /\b(fox news|msnbc|cnn|news18|zee news|ndtv|sky news|al jazeera|opindia|breitbart|daily wire|national review|huffpost|new york post|daily caller|newsmax|salon|raw story)\b/.test(
      name
    )
  ) {
    return "opinion_broadcast";
  }
  if (
    /\b(axios|politico|vox|propublica|scroll|theprint|the quint|the wire|swarajya|firstpost|the intercept|the atlantic|the economist|foreign affairs|techcrunch|wired|ars technica|the verge|nature|scientific american|mother jones|slate)\b/.test(
      name
    )
  ) {
    return "digital_policy";
  }
  return "broadsheet";
}

function stripHtmlPlain(html: string): string {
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

export function extractEventLocations(
  articles: ReadonlyArray<Pick<IntelligenceArticleInput, "title" | "excerpt" | "bodyHtml" | "publisher">>
): GeoLocationAnchor[] {
  const headlineExcerpt = articles.map((a) => `${a.title} ${a.excerpt}`).join(" ");
  const bodyOnly = articles.map((a) => stripHtmlPlain(a.bodyHtml || "")).join(" ");

  const found: GeoLocationAnchor[] = [];
  const seenLabels = new Set<string>();

  for (const entry of GAZETTEER) {
    if (entry.patterns.some((rx) => rx.test(headlineExcerpt))) {
      if (!seenLabels.has(entry.anchor.label)) {
        seenLabels.add(entry.anchor.label);
        found.push(entry.anchor);
      }
    }
    if (found.length >= 4) break;
  }

  if (found.length === 0) {
    for (const entry of GAZETTEER) {
      if (entry.patterns.some((rx) => rx.test(bodyOnly))) {
        if (!seenLabels.has(entry.anchor.label)) {
          seenLabels.add(entry.anchor.label);
          found.push(entry.anchor);
        }
      }
      if (found.length >= 4) break;
    }
  }

  // Fallback to lead publisher region only when no geographic token appears in copy
  if (found.length === 0 && articles[0]) {
    const fallbackRegion = normalizeRegionCode(articles[0].publisher.country, articles[0].publisher.name);
    const defaultAnchors: Record<RegionBucket, GeoLocationAnchor> = {
      IN: { label: "India", region: "IN", lat: 22.5, lon: 79.0 },
      US: { label: "United States", region: "US", lat: 39.5, lon: -98.35 },
      GB: { label: "United Kingdom", region: "GB", lat: 52.5, lon: -1.5 },
      EU: { label: "Europe", region: "EU", lat: 48.8, lon: 9.0 },
      GLOBAL: { label: "International", region: "GLOBAL", lat: 25.0, lon: 15.0 },
    };
    found.push(defaultAnchors[fallbackRegion]);
  }

  return found;
}

export function extractClusterEntities(
  articles: ReadonlyArray<Pick<IntelligenceArticleInput, "title" | "excerpt" | "bodyHtml">>
): EntityConnection[] {
  const counts = new Map<string, { type: EntityConnection["type"]; mentions: number }>();

  const institutionRx =
    /\b(Reserve Bank of India|RBI|SEBI|European Union|EU|United Nations|UN|High Seas Biodiversity Treaty|Federal Reserve|Central Banks|Ministry of [A-Z][a-z]+|Supreme Court|Parliament|Palais des Nations|NITI Aayog|Le Témoin|UPI)\b/g;
  const policyRx =
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\s+(?:Accord|Treaty|Framework|Charter|Compact|Pact|Bill|Act|Mission|Corridor|Registry|Ledger))\b/g;
  const properNounRx = /\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,}){1,2})\b/g;

  const ignorePhrases = new Set([
    "The Hindu", "The Guardian", "New York", "Wall Street", "Fox News", "National Review",
    "The Telegraph", "The Print", "Business Standard", "Indian Express", "BBC News",
    "Associated Press", "While Central", "Unlike Earlier", "Inside The", "Six States",
    "This Week", "Next Month", "Read Original", "Managing Editor", "Monetary Policy",
    "The Reserve", "Reserve Bank", "Central Bank",
  ]);
  const titleNoiseRx = /^(The|In|On|At|For|With|From|While|Unlike|Inside|Amid|Over|Under|After|Before|Against|Between)\b|\b(Holds|Keeps|Signals|Pushes|Targets|Clears|Warns|Finds|Wins|Plans|Says|Amid|Into|With)$/i;

  for (const art of articles) {
    const fullPlain = `${art.title}. ${art.excerpt} ${stripHtmlPlain(art.bodyHtml || "")}`;
    // Only extract generic proper-noun spans from sentence-case excerpt & body, never Title-Case headlines
    const sentencePlain = `${art.excerpt} ${stripHtmlPlain(art.bodyHtml || "")}`;

    for (const m of fullPlain.match(institutionRx) || []) {
      const key = m.trim();
      const prev = counts.get(key) || { type: "institution" as const, mentions: 0 };
      prev.mentions++;
      counts.set(key, prev);
    }

    for (const m of sentencePlain.match(policyRx) || []) {
      const key = m.trim();
      if (key.length > 48 || titleNoiseRx.test(key)) continue;
      const prev = counts.get(key) || { type: "policy" as const, mentions: 0 };
      prev.mentions++;
      counts.set(key, prev);
    }

    for (const m of sentencePlain.match(properNounRx) || []) {
      const key = m.trim();
      if (ignorePhrases.has(key) || counts.has(key) || key.length < 5 || titleNoiseRx.test(key)) continue;
      const isLoc = GAZETTEER.some((g) => g.patterns.some((rx) => rx.test(key)));
      if (!isLoc && key.split(/\s+/).length < 2) continue;
      const prev = counts.get(key) || { type: isLoc ? ("location" as const) : ("person" as const), mentions: 0 };
      prev.mentions++;
      counts.set(key, prev);
    }
  }

  return Array.from(counts.entries())
    .map(([name, info]) => ({ name, type: info.type, mentions: info.mentions }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, 10);
}

const PRIMARY_EVIDENCE_RX =
  /\b(draft annex|annex|filings?|manifest|statutory|gazette|data|percent|%|\$\d+|₹\d+|€\d+|billion|million|crore|lakh|audit|registry|ledger|parliament|committee|reserve bank|rbi|court|treaty|statute)\b|["“][^"”]{15,}["”]/i;

const DISPUTE_FRAMING_RX =
  /\b(critics warn|opponents argue|warn|questioned|disputed|feared|skeptics|risks|gamble|compliance costs|bottlenecks|burden|critics)\b/i;

export function buildClaimsEvidenceMatrix(
  articles: ReadonlyArray<IntelligenceArticleInput>
): StructuredClaim[] {
  const forensicsInputs: ForensicsSourceInput[] = articles.map((a) => ({
    id: a.id,
    publisher: a.publisher.name,
    bias: a.bias,
    factuality: a.publisher.factualityRating,
    ownerName: a.publisher.ownerName,
    ownerType: a.publisher.ownerType,
    title: a.title,
    excerpt: a.excerpt,
    bodyText: a.fullContent || a.bodyHtml || "",
    url: a.sourceUrl || `/article/${a.id}`,
    publishedAt: parseDateSafe(a.publishedAt || a.createdAt)?.toISOString(),
  }));

  const forensics = analyzeClusterForensics(forensicsInputs);
  const byPublisherName = new Map(articles.map((a) => [a.publisher.name, a]));
  const claims: StructuredClaim[] = [];
  const seenStatements = new Set<string>();

  for (const c of forensics.consensusClaims) {
    const key = c.statement.slice(0, 50).toLowerCase();
    if (seenStatements.has(key)) continue;
    seenStatements.add(key);

    const hasPrimary = PRIMARY_EVIDENCE_RX.test(c.statement);
    let status: EvidenceStatus;
    let statusLabel: string;
    let rationale: string;

    if (c.corroborationCount >= 2 && c.campsCovered.length >= 2) {
      status = "independently_supported";
      statusLabel = "Independently Supported";
      rationale = `Corroborated across ${c.corroborationCount} outlets spanning ${c.campsCovered.map((x) => x.toUpperCase()).join(" & ")} desks.`;
    } else if (c.corroborationCount >= 2) {
      status = "independently_supported";
      statusLabel = "Multi-Outlet Reported";
      rationale = `Reported independently by ${c.corroborationCount} outlets within the same coverage cluster.`;
    } else if (hasPrimary) {
      status = "primary_evidence";
      statusLabel = "Primary Record / Quantitative";
      rationale = "Cites specific official filings, numeric figures, or direct named quotation.";
    } else {
      status = "reported_unverified";
      statusLabel = "Reported — Single Source";
      rationale = "Reported by a single indexed outlet without secondary cluster corroboration yet.";
    }

    claims.push({
      id: `claim-${claims.length + 1}`,
      statement: c.statement,
      status,
      statusLabel,
      rationale,
      corroborationCount: c.corroborationCount,
      campsCovered: c.campsCovered,
      supportingOutlets: c.supportingOutlets.map((s) => {
        const matched = byPublisherName.get(s.publisher);
        return {
          articleId: matched?.id || "",
          publisher: s.publisher,
          bias: s.bias,
          factuality: matched?.publisher.factualityRating || null,
          url: s.url,
        };
      }),
    });
  }

  // Add divergent / disputed framing claims when contrasting camps emphasize opposing risks/outcomes
  for (const div of forensics.divergentClaims) {
    if (DISPUTE_FRAMING_RX.test(div.headline) || DISPUTE_FRAMING_RX.test(div.emphasis)) {
      const statement = `${div.publisher} (${div.camp.toUpperCase()}): ${div.emphasis || div.headline}`;
      const key = statement.slice(0, 50).toLowerCase();
      if (seenStatements.has(key)) continue;
      seenStatements.add(key);

      const matched = byPublisherName.get(div.publisher);
      claims.push({
        id: `claim-${claims.length + 1}`,
        statement,
        status: "disputed",
        statusLabel: "Contested / Framing Divergence",
        rationale: "Reflects interpretive disagreement or contested policy impact across different editorial camps.",
        corroborationCount: 1,
        campsCovered: [div.camp],
        supportingOutlets: [
          {
            articleId: matched?.id || "",
            publisher: div.publisher,
            bias: div.camp,
            factuality: matched?.publisher.factualityRating || null,
            url: div.url,
          },
        ],
      });
    }
  }

  // Ensure even a single-source article surfaces at least 1 honest structured claim
  if (claims.length === 0 && articles[0]) {
    const a = articles[0];
    const hasPrimary = PRIMARY_EVIDENCE_RX.test(`${a.title} ${a.excerpt}`);
    claims.push({
      id: "claim-1",
      statement: a.excerpt || a.title,
      status: hasPrimary ? "primary_evidence" : "reported_unverified",
      statusLabel: hasPrimary ? "Primary Record / Quantitative" : "Reported — Single Source",
      rationale: hasPrimary
        ? "Contains direct official/quantitative attribution from the primary dispatch."
        : "Single-source wire report; awaiting independent secondary pickup.",
      corroborationCount: 1,
      campsCovered: [a.bias],
      supportingOutlets: [
        {
          articleId: a.id,
          publisher: a.publisher.name,
          bias: a.bias,
          factuality: a.publisher.factualityRating || null,
          url: a.sourceUrl || `/article/${a.id}`,
        },
      ],
    });
  }

  return claims.slice(0, 8);
}

export function buildEventTimeline(
  articles: ReadonlyArray<IntelligenceArticleInput>
): { timeline: TimelineEventItem[]; velocity: VelocityBucket[] } {
  const sorted = [...articles].sort((a, b) => {
    const ta = parseDateSafe(a.publishedAt || a.createdAt)?.getTime() || 0;
    const tb = parseDateSafe(b.publishedAt || b.createdAt)?.getTime() || 0;
    return ta - tb;
  });

  const timeline: TimelineEventItem[] = [];
  const earliest = sorted[0];
  const earliestDate = parseDateSafe(earliest?.publishedAt || earliest?.createdAt) || new Date();

  // Check if copy references an explicit historical/event anchor ("earlier", "this week", "on Sunday", "18-month")
  const combinedCopy = articles.map((a) => `${a.title} ${a.excerpt} ${stripHtmlPlain(a.bodyHtml || "")}`).join(" ");
  const datePhraseMatch = combinedCopy.match(
    /\b(on (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|over the past twelve months|this week|next month|last year|quarterly)\b/i
  );

  if (earliest) {
    timeline.push({
      id: "tl-event-anchor",
      kind: "event_anchor",
      timestamp: earliestDate.toISOString(),
      dateLabel: datePhraseMatch ? `Event Window (${datePhraseMatch[0]})` : "Event Window",
      title: "Event Anchor vs. Dispatch Timestamp",
      detail: `Earliest indexed report filed by ${earliest.publisher.name}. Event developments referenced (${datePhraseMatch ? datePhraseMatch[0] : "concurrent reporting window"}) precede or coincide with wire publication.`,
      publisher: earliest.publisher.name,
      bias: earliest.bias,
      isEventDateDistinction: true,
    });
  }

  sorted.forEach((art, idx) => {
    const dt = parseDateSafe(art.publishedAt || art.createdAt) || earliestDate;
    timeline.push({
      id: `tl-pub-${art.id}`,
      kind: idx === 0 ? "initial_report" : "cluster_pickup",
      timestamp: dt.toISOString(),
      dateLabel: dt.toISOString().slice(0, 16).replace("T", " ") + " UTC",
      title: `${art.publisher.name} published (${art.bias.toUpperCase()})`,
      detail: art.title,
      publisher: art.publisher.name,
      bias: art.bias,
      isEventDateDistinction: false,
    });

    for (const corr of art.corrections || []) {
      const cDt = parseDateSafe(corr.correctedAt) || dt;
      timeline.push({
        id: `tl-corr-${corr.id}`,
        kind: "correction",
        timestamp: cDt.toISOString(),
        dateLabel: cDt.toISOString().slice(0, 16).replace("T", " ") + " UTC",
        title: `Correction Logged (${art.publisher.name})`,
        detail: `${corr.note} — ${corr.correctedBy}`,
        publisher: art.publisher.name,
        bias: art.bias,
        isEventDateDistinction: false,
      });
    }
  });

  timeline.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  // Build publication velocity buckets (in relative windows from earliest report)
  const bucketDefs = [
    { label: "0–1h", minH: -1, maxH: 1 },
    { label: "1–3h", minH: 1, maxH: 3 },
    { label: "3–6h", minH: 3, maxH: 6 },
    { label: "6–24h", minH: 6, maxH: 24 },
    { label: "24h+", minH: 24, maxH: Infinity },
  ];

  const earliestMs = earliestDate.getTime();
  const velocity: VelocityBucket[] = bucketDefs.map((b) => ({
    label: b.label,
    left: 0,
    center: 0,
    right: 0,
    total: 0,
  }));

  for (const art of sorted) {
    const dtMs = (parseDateSafe(art.publishedAt || art.createdAt) || earliestDate).getTime();
    const diffH = Math.max(0, (dtMs - earliestMs) / 3600000);
    const bIdx = bucketDefs.findIndex((b) => diffH >= b.minH && diffH < b.maxH);
    const target = velocity[bIdx >= 0 ? bIdx : velocity.length - 1];
    target[art.bias]++;
    target.total++;
  }

  return { timeline, velocity };
}

export function buildCoverageMatrix(
  articles: ReadonlyArray<IntelligenceArticleInput>,
  eventLocations: GeoLocationAnchor[]
): MultiDimensionalCoverage {
  const total = Math.max(1, articles.length);

  const regionCounts = new Map<RegionBucket, number>();
  const sourceTypeCounts = new Map<SourceTypeCategory, number>();
  const factCounts = new Map<string, number>();

  for (const art of articles) {
    const reg = normalizeRegionCode(art.publisher.country, art.publisher.name);
    regionCounts.set(reg, (regionCounts.get(reg) || 0) + 1);

    const st = classifySourceType(art.publisher.name, art.publisher.ownerType, art.publisher.slug);
    sourceTypeCounts.set(st, (sourceTypeCounts.get(st) || 0) + 1);

    const fTier = art.publisher.factualityRating || "high";
    factCounts.set(fTier, (factCounts.get(fTier) || 0) + 1);
  }

  const byRegion = (["IN", "US", "GB", "EU", "GLOBAL"] as RegionBucket[])
    .filter((r) => (regionCounts.get(r) || 0) > 0)
    .map((region) => {
      const count = regionCounts.get(region) || 0;
      return {
        region,
        label: REGION_LABELS[region],
        count,
        percent: Math.round((count / total) * 100),
      };
    })
    .sort((a, b) => b.count - a.count);

  const bySourceType = (Object.keys(SOURCE_TYPE_LABELS) as SourceTypeCategory[])
    .filter((st) => (sourceTypeCounts.get(st) || 0) > 0)
    .map((sourceType) => {
      const count = sourceTypeCounts.get(sourceType) || 0;
      return {
        sourceType,
        label: SOURCE_TYPE_LABELS[sourceType],
        count,
        percent: Math.round((count / total) * 100),
      };
    })
    .sort((a, b) => b.count - a.count);

  const factLabels: Record<string, string> = {
    very_high: "Very High Factuality",
    high: "High Factuality",
    mixed: "Mixed Factuality",
    low: "Low Factuality",
    very_low: "Very Low Factuality",
  };
  const byFactuality = ["very_high", "high", "mixed", "low", "very_low"]
    .filter((t) => (factCounts.get(t) || 0) > 0)
    .map((tier) => {
      const count = factCounts.get(tier) || 0;
      return {
        tier,
        label: factLabels[tier] || tier,
        count,
        percent: Math.round((count / total) * 100),
      };
    });

  const primaryEvent = eventLocations[0] || { label: "Global", region: "GLOBAL" as RegionBucket, lat: 20, lon: 0 };
  const localCount = articles.filter(
    (a) => normalizeRegionCode(a.publisher.country, a.publisher.name) === primaryEvent.region
  ).length;
  const internationalCount = articles.length - localCount;

  const summary =
    primaryEvent.region === "GLOBAL"
      ? `Event spans international jurisdictions; ${articles.length} outlets reporting across ${byRegion.length} regions.`
      : localCount > 0 && internationalCount > 0
      ? `${localCount} domestic (${REGION_LABELS[primaryEvent.region]}) vs. ${internationalCount} international outlets covering this event.`
      : localCount === 0
      ? `Event centered in ${primaryEvent.label} is currently covered by ${internationalCount} foreign/international outlets in our index.`
      : `Covered locally by ${localCount} ${REGION_LABELS[primaryEvent.region]} outlet${localCount === 1 ? "" : "s"}; minimal foreign pickup indexed yet.`;

  return {
    byRegion,
    bySourceType,
    byFactuality,
    localVsInternational: {
      eventRegion: primaryEvent.region,
      eventLocationLabel: primaryEvent.label,
      localCount,
      internationalCount,
      summary,
    },
  };
}

export function buildWhatChangedDelta(articles: ReadonlyArray<IntelligenceArticleInput>): WhatChangedDelta {
  const sorted = [...articles].sort((a, b) => {
    const ta = parseDateSafe(a.publishedAt || a.createdAt)?.getTime() || 0;
    const tb = parseDateSafe(b.publishedAt || b.createdAt)?.getTime() || 0;
    return tb - ta;
  });

  const newest = sorted[0];
  const oldest = sorted[sorted.length - 1];
  const newestMs = parseDateSafe(newest?.publishedAt || newest?.createdAt)?.getTime() || 0;
  const oldestMs = parseDateSafe(oldest?.publishedAt || oldest?.createdAt)?.getTime() || 0;
  const pickupSpanHours = newestMs && oldestMs ? Math.max(0, Math.round(((newestMs - oldestMs) / 3600000) * 10) / 10) : 0;

  const correctionsCount = articles.reduce((acc, a) => acc + (a.corrections?.length || 0), 0);
  const summaryPoints: string[] = [];

  if (articles.length > 1 && newest && oldest && newest.id !== oldest.id) {
    summaryPoints.push(
      `Latest angle filed by ${newest.publisher.name} (${newest.bias.toUpperCase()}) ${pickupSpanHours > 0 ? `${pickupSpanHours}h after initial report by ${oldest.publisher.name}` : "concurrently"}.`
    );
  }
  if (correctionsCount > 0) {
    summaryPoints.push(`${correctionsCount} signed editorial clarification${correctionsCount === 1 ? "" : "s"} logged on record.`);
  }
  const camps = new Set(articles.map((a) => a.bias));
  if (camps.size >= 2) {
    summaryPoints.push(`Cluster spans ${Array.from(camps).map((c) => c.toUpperCase()).join(", ")} perspectives across ${articles.length} outlets.`);
  } else if (articles.length === 1 && newest) {
    summaryPoints.push(`Single-outlet dispatch from ${newest.publisher.name}; monitoring wires for corroborating coverage.`);
  }

  const combined = articles.map((a) => `${a.title} ${a.excerpt} ${stripHtmlPlain(a.bodyHtml || "")}`).join(" ");
  const watchNext: string[] = [];
  if (/18-month|eighteen-month/i.test(combined)) {
    watchNext.push("Monitor 18-month regulatory compliance schedule and academic open-weight exemption filings.");
  }
  if (/rate pause|benchmark rate|monetary policy|inflation|rbi|fed/i.test(combined)) {
    watchNext.push("Watch upcoming central bank policy minutes, CPI prints, and sovereign bond yield reaction.");
  }
  if (/treaty|parliament|legislat|vote|summit|ministers/i.test(combined)) {
    watchNext.push("Track parliamentary ratification, committee annex disclosures, and opposing coalition responses.");
  }
  if (/grid|nuclear|wind|emissions|carbon|trawling|freight/i.test(combined)) {
    watchNext.push("Follow infrastructure financing milestones, tariff impact notices, and environmental audit releases.");
  }
  if (watchNext.length === 0) {
    watchNext.push("Watch for independent wire corroboration and primary official documentation on this developing event.");
  }

  return {
    hasRecentUpdates: articles.length > 1 || correctionsCount > 0,
    latestOutletName: newest?.publisher.name || null,
    latestPublishedAt: newest ? (parseDateSafe(newest.publishedAt || newest.createdAt)?.toISOString() || null) : null,
    pickupSpanHours,
    correctionsCount,
    summaryPoints,
    watchNext: watchNext.slice(0, 3),
  };
}

export function buildEventIntelligence(
  clusterArticles: ReadonlyArray<IntelligenceArticleInput>,
  corpusArticles: ReadonlyArray<IntelligenceArticleInput> = []
): EventIntelligenceReport {
  const primary = clusterArticles[0];
  const clusterId = primary?.clusterId || primary?.id || "unknown";
  const categoryName = primary?.categories?.[0]?.name || "World";
  const categorySlug = primary?.categories?.[0]?.slug || "world";

  const biasSummary = computeClusterBias(clusterArticles.map((a) => ({ bias: a.bias })));
  const claims = buildClaimsEvidenceMatrix(clusterArticles);
  const { timeline, velocity } = buildEventTimeline(clusterArticles);
  const eventLocations = extractEventLocations(clusterArticles);
  const coverage = buildCoverageMatrix(clusterArticles, eventLocations);
  const entities = extractClusterEntities(clusterArticles);
  const whatChanged = buildWhatChangedDelta(clusterArticles);

  const highFactCount = clusterArticles.filter((a) => isHighFactuality(a.publisher.factualityRating)).length;
  const highFactualityPercent = clusterArticles.length > 0 ? Math.round((highFactCount / clusterArticles.length) * 100) : 0;

  const jurisdictionMap = new Map<string, { country: string; region: RegionBucket; count: number }>();
  for (const a of clusterArticles) {
    const country = (a.publisher.country || "GLOBAL").toUpperCase();
    const region = normalizeRegionCode(country, a.publisher.name);
    const prev = jurisdictionMap.get(region) || { country, region, count: 0 };
    prev.count++;
    jurisdictionMap.set(region, prev);
  }

  const supportedClaims = claims.filter((c) => c.status === "independently_supported" || c.status === "primary_evidence");
  const disputedClaims = claims.filter((c) => c.status === "disputed");
  const unverifiedClaims = claims.filter((c) => c.status === "reported_unverified");

  const leadCenter = clusterArticles.find((a) => a.bias === "center") || primary;
  const whatHappened = leadCenter?.excerpt || primary?.title || "";

  const confirmedSummary =
    supportedClaims.length > 0
      ? `${supportedClaims.length} factual element${supportedClaims.length === 1 ? " is" : "s are"} supported by multiple outlets or primary documents across ${clusterArticles.length} indexed dispatches.`
      : "Single-source reporting; awaiting cross-outlet confirmation.";

  const uncertainOrDivergentSummary =
    disputedClaims.length > 0
      ? `${disputedClaims.length} framing or policy impact contention${disputedClaims.length === 1 ? "" : "s"} identified between editorial camps.`
      : unverifiedClaims.length > 0
      ? `${unverifiedClaims.length} single-source detail${unverifiedClaims.length === 1 ? "" : "s"} awaiting independent second-outlet verification.`
      : "No major factual contradictions flagged across indexed sources.";

  const commonCoreFacts = supportedClaims.map((c) => c.statement).slice(0, 4);

  const divergentAngles: EventIntelligenceReport["divergentAngles"] = [];
  for (const camp of ["left", "center", "right"] as const) {
    const match = clusterArticles.find((a) => a.bias === camp);
    if (match) {
      const st = classifySourceType(match.publisher.name, match.publisher.ownerType, match.publisher.slug);
      divergentAngles.push({
        camp,
        publisher: match.publisher.name,
        headline: match.title,
        emphasis: match.excerpt,
        sourceTypeLabel: SOURCE_TYPE_LABELS[st],
        region: normalizeRegionCode(match.publisher.country, match.publisher.name),
        articleId: match.id,
        url: match.sourceUrl || `/article/${match.id}`,
      });
    }
  }

  // Related stories connected via shared entities or category (excluding this cluster)
  const entityRegexes = entities.map((e) => {
    const escaped = e.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i");
  });
  const clusterIdsSet = new Set(clusterArticles.map((a) => a.id));
  const seenRelatedClusters = new Set<string>();
  const relatedScored: Array<{ item: EventIntelligenceReport["relatedStories"][number]; score: number }> = [];

  for (const cand of corpusArticles) {
    if (clusterIdsSet.has(cand.id) || cand.clusterId === clusterId) continue;
    const rKey = cand.clusterId || cand.id;
    if (seenRelatedClusters.has(rKey)) continue;

    const text = `${cand.title} ${cand.excerpt}`;
    const sharedEntities = entities
      .filter((_e, idx) => entityRegexes[idx].test(text))
      .map((e) => e.name);
    const sameCategory = (cand.categories || []).some((c) => c.slug === categorySlug);

    if (sharedEntities.length > 0 || sameCategory) {
      seenRelatedClusters.add(rKey);
      relatedScored.push({
        score: sharedEntities.length * 10 + (sameCategory ? 2 : 0),
        item: {
          id: cand.id,
          title: cand.title,
          publisherName: cand.publisher.name,
          bias: cand.bias,
          region: normalizeRegionCode(cand.publisher.country, cand.publisher.name),
          sharedEntities: sharedEntities.slice(0, 3),
          publishedAt: (parseDateSafe(cand.publishedAt || cand.createdAt) || new Date()).toISOString(),
        },
      });
    }
  }
  relatedScored.sort((a, b) => b.score - a.score);

  const forensicsInputs: ForensicsSourceInput[] = clusterArticles.map((a) => ({
    id: a.id,
    publisher: a.publisher.name,
    bias: a.bias,
    factuality: a.publisher.factualityRating,
    title: a.title,
    excerpt: a.excerpt,
    url: a.sourceUrl || `/article/${a.id}`,
  }));
  const forensics = analyzeClusterForensics(forensicsInputs);

  return {
    clusterId,
    canonicalTitle: leadCenter?.title || primary?.title || "",
    categoryName,
    categorySlug,
    whatHappened,
    confirmedSummary,
    uncertainOrDivergentSummary,
    totalSources: clusterArticles.length,
    biasSummary,
    evidenceQualityLabel: forensics.evidenceQualityLabel,
    highFactualityPercent,
    claims,
    timeline,
    velocity,
    coverage,
    eventLocations,
    publisherJurisdictions: Array.from(jurisdictionMap.values()),
    entities,
    whatChanged,
    commonCoreFacts,
    divergentAngles,
    relatedStories: relatedScored.slice(0, 4).map((r) => r.item),
  };
}

function groupArticlesByCluster(articles: ReadonlyArray<IntelligenceArticleInput>): Map<string, IntelligenceArticleInput[]> {
  const clusters = new Map<string, IntelligenceArticleInput[]>();
  for (const art of articles) {
    const key = art.clusterId || art.id;
    const list = clusters.get(key) || [];
    // Deduplicate same publisher in cluster
    if (!list.some((existing) => existing.publisher.id === art.publisher.id)) {
      list.push(art);
    }
    clusters.set(key, list);
  }
  return clusters;
}

function pickBestRepresentative(cluster: IntelligenceArticleInput[]): IntelligenceArticleInput {
  return [...cluster].sort((a, b) => {
    const score = (x: IntelligenceArticleInput) =>
      (x.publisher.slug === "le-temoin" ? 40 : 0) +
      (x.bias === "center" ? 20 : 0) +
      (x.heroImageUrl ? 15 : 0) +
      (isHighFactuality(x.publisher.factualityRating) ? 10 : 0);
    return score(b) - score(a);
  })[0];
}

function toBriefingCard(cluster: IntelligenceArticleInput[]): BriefingStoryCard {
  const rep = pickBestRepresentative(cluster);
  const biasSummary = computeClusterBias(cluster.map((a) => ({ bias: a.bias })));
  const highFactCount = cluster.filter((a) => isHighFactuality(a.publisher.factualityRating)).length;
  const highFactualityPercent = Math.round((highFactCount / Math.max(1, cluster.length)) * 100);
  const locations = extractEventLocations(cluster);
  const delta = buildWhatChangedDelta(cluster);
  const region = normalizeRegionCode(rep.publisher.country, rep.publisher.name);
  const distinctCamps = new Set(cluster.map((a) => a.bias)).size;

  const evidenceBadge =
    cluster.length >= 2 && distinctCamps >= 2
      ? "Cross-Spectrum Corroborated"
      : cluster.length >= 2
      ? "Multi-Outlet Dispatch"
      : isHighFactuality(rep.publisher.factualityRating)
      ? "High-Factuality Single Wire"
      : "Single-Source Wire";

  const blindspot = detectClusterBlindspot(biasSummary, 2);
  let sparseNote: string | null = null;
  if (blindspot === "missed_by_left") {
    sparseNote = `Covered by ${biasSummary.right} Right-leaning outlet(s); minimal Left pickup in indexed feeds.`;
  } else if (blindspot === "missed_by_right") {
    sparseNote = `Covered by ${biasSummary.left} Left-leaning outlet(s); minimal Right pickup in indexed feeds.`;
  }

  return {
    id: rep.id,
    clusterId: rep.clusterId || rep.id,
    title: rep.title,
    summary: rep.excerpt,
    categoryName: rep.categories?.[0]?.name || "World",
    categorySlug: rep.categories?.[0]?.slug || "world",
    publisherName: rep.publisher.name,
    publisherCountry: (rep.publisher.country || "GLOBAL").toUpperCase(),
    region,
    eventLocationLabel: locations[0]?.label || "International",
    bias: rep.bias,
    factuality: rep.publisher.factualityRating || null,
    heroImageUrl: rep.heroImageUrl || null,
    publishedAt: (parseDateSafe(rep.publishedAt || rep.createdAt) || new Date()).toISOString(),
    totalSources: cluster.length,
    biasSummary,
    highFactualityPercent,
    evidenceBadge,
    whatChangedNote: delta.summaryPoints[0] || null,
    sparseNote,
  };
}

export function buildDailyBriefing(
  articles: ReadonlyArray<IntelligenceArticleInput>,
  focusRegion: "ALL" | RegionBucket = "ALL"
): DailyVisualBriefing {
  const clustersMap = groupArticlesByCluster(articles);
  const allClusters = Array.from(clustersMap.values());

  const filteredClusters =
    focusRegion === "ALL"
      ? allClusters
      : allClusters.filter((cluster) =>
          cluster.some((a) => normalizeRegionCode(a.publisher.country, a.publisher.name) === focusRegion) ||
          extractEventLocations(cluster).some((loc) => loc.region === focusRegion)
        );

  const cards = filteredClusters
    .map(toBriefingCard)
    .sort((a, b) => {
      if (b.totalSources !== a.totalSources) return b.totalSources - a.totalSources;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

  const usedClusterIds = new Set<string>();
  const takeUnique = (predicate: (c: BriefingStoryCard) => boolean, max: number): BriefingStoryCard[] => {
    const out: BriefingStoryCard[] = [];
    for (const c of cards) {
      if (usedClusterIds.has(c.clusterId)) continue;
      if (predicate(c)) {
        usedClusterIds.add(c.clusterId);
        out.push(c);
        if (out.length >= max) break;
      }
    }
    return out;
  };

  const indiaRegional = takeUnique(
    (c) => c.region === "IN" || c.eventLocationLabel.includes("India"),
    4
  );
  const economyPolicy = takeUnique(
    (c) => ["business", "politics"].includes(c.categorySlug),
    4
  );
  const techScience = takeUnique(
    (c) => ["technology", "health"].includes(c.categorySlug),
    4
  );
  const topGlobal = takeUnique(() => true, 4);

  // Developing deltas & sparse coverage are analytical views across all filtered clusters (can overlap with sections cleanly)
  const developingDeltas = cards
    .filter((c) => c.totalSources >= 2 || Boolean(c.whatChangedNote))
    .slice(0, 5);
  const sparseCoverageWatch = cards.filter((c) => Boolean(c.sparseNote)).slice(0, 4);

  // Compute summary stats across the curated corpus
  const regionMap = new Map<RegionBucket, number>();
  const deskMap = new Map<string, { clusters: number; sources: number; highFact: number; indiaCount: number }>();

  let leftTotal = 0;
  let centerTotal = 0;
  let rightTotal = 0;
  let highFactArticles = 0;

  for (const cluster of filteredClusters) {
    const rep = pickBestRepresentative(cluster);
    const desk = rep.categories?.[0]?.name || "World";
    const prevDesk = deskMap.get(desk) || { clusters: 0, sources: 0, highFact: 0, indiaCount: 0 };
    prevDesk.clusters++;
    prevDesk.sources += cluster.length;
    if (cluster.some((a) => normalizeRegionCode(a.publisher.country, a.publisher.name) === "IN")) {
      prevDesk.indiaCount++;
    }
    for (const a of cluster) {
      if (a.bias === "left") leftTotal++;
      else if (a.bias === "right") rightTotal++;
      else centerTotal++;
      if (isHighFactuality(a.publisher.factualityRating)) {
        highFactArticles++;
        prevDesk.highFact++;
      }
      const reg = normalizeRegionCode(a.publisher.country, a.publisher.name);
      regionMap.set(reg, (regionMap.get(reg) || 0) + 1);
    }
    deskMap.set(desk, prevDesk);
  }

  const totalDispatchesAnalyzed = leftTotal + centerTotal + rightTotal;
  const highFactualityPercent = totalDispatchesAnalyzed > 0 ? Math.round((highFactArticles / totalDispatchesAnalyzed) * 100) : 0;

  const regionBreakdown = (["IN", "US", "GB", "EU", "GLOBAL"] as RegionBucket[])
    .filter((r) => (regionMap.get(r) || 0) > 0)
    .map((region) => ({ region, label: REGION_LABELS[region], count: regionMap.get(region) || 0 }))
    .sort((a, b) => b.count - a.count);

  const categoryTelemetry = Array.from(deskMap.entries())
    .map(([desk, d]) => ({
      desk,
      clusters: d.clusters,
      sources: d.sources,
      highFactualityPct: d.sources > 0 ? Math.round((d.highFact / d.sources) * 100) : 0,
      indiaCoverageCount: d.indiaCount,
    }))
    .sort((a, b) => b.sources - a.sources);

  const totalCardsShown = topGlobal.length + indiaRegional.length + economyPolicy.length + techScience.length;
  const estimatedReadMinutes = Math.max(2, Math.min(8, Math.round(totalCardsShown * 0.45) + 1));

  return {
    generatedAt: new Date().toISOString(),
    focusRegion,
    estimatedReadMinutes,
    summaryStats: {
      uniqueEventsCount: filteredClusters.length,
      totalDispatchesAnalyzed,
      highFactualityPercent,
      biasCounts: { left: leftTotal, center: centerTotal, right: rightTotal },
      regionBreakdown,
    },
    topGlobal,
    indiaRegional,
    economyPolicy,
    techScience,
    developingDeltas,
    sparseCoverageWatch,
    categoryTelemetry,
  };
}

export function buildStoryAtlas(articles: ReadonlyArray<IntelligenceArticleInput>): StoryAtlasPayload {
  const clustersMap = groupArticlesByCluster(articles);
  const nodes: StoryAtlasNode[] = [];

  const eventsInRegion = new Map<RegionBucket, number>();
  const dispatchesInRegion = new Map<RegionBucket, number>();
  const sourcesInRegionForEvents = new Map<RegionBucket, number>();
  const sourceTypeMatrixMap = new Map<SourceTypeCategory, { left: number; center: number; right: number; total: number }>();

  for (const art of articles) {
    const reg = normalizeRegionCode(art.publisher.country, art.publisher.name);
    dispatchesInRegion.set(reg, (dispatchesInRegion.get(reg) || 0) + 1);

    const st = classifySourceType(art.publisher.name, art.publisher.ownerType, art.publisher.slug);
    const prevSt = sourceTypeMatrixMap.get(st) || { left: 0, center: 0, right: 0, total: 0 };
    prevSt[art.bias]++;
    prevSt.total++;
    sourceTypeMatrixMap.set(st, prevSt);
  }

  for (const [clusterId, cluster] of Array.from(clustersMap.entries())) {
    const rep = pickBestRepresentative(cluster);
    const locs = extractEventLocations(cluster);
    const eventLocation = locs[0];
    const biasSummary = computeClusterBias(cluster.map((a) => ({ bias: a.bias })));
    const highFactCount = cluster.filter((a) => isHighFactuality(a.publisher.factualityRating)).length;
    const highFactualityPercent = Math.round((highFactCount / Math.max(1, cluster.length)) * 100);

    const pubRegMap = new Map<RegionBucket, number>();
    for (const a of cluster) {
      const r = normalizeRegionCode(a.publisher.country, a.publisher.name);
      pubRegMap.set(r, (pubRegMap.get(r) || 0) + 1);
    }

    const localCount = pubRegMap.get(eventLocation.region) || 0;
    const internationalCount = cluster.length - localCount;

    eventsInRegion.set(eventLocation.region, (eventsInRegion.get(eventLocation.region) || 0) + 1);
    sourcesInRegionForEvents.set(
      eventLocation.region,
      (sourcesInRegionForEvents.get(eventLocation.region) || 0) + cluster.length
    );

    nodes.push({
      id: rep.id,
      clusterId,
      title: rep.title,
      summary: rep.excerpt,
      categoryName: rep.categories?.[0]?.name || "World",
      eventLocation,
      publisherRegions: Array.from(pubRegMap.entries()).map(([region, count]) => ({ region, count })),
      localVsInternational: { localCount, internationalCount },
      totalSources: cluster.length,
      biasSummary,
      highFactualityPercent,
      isSkewedCoverage: Boolean(detectClusterBlindspot(biasSummary, 2)),
      publishedAt: (parseDateSafe(rep.publishedAt || rep.createdAt) || new Date()).toISOString(),
      leadPublisher: rep.publisher.name,
    });
  }

  nodes.sort((a, b) => b.totalSources - a.totalSources);

  const regionSummary = (["IN", "US", "GB", "EU", "GLOBAL"] as RegionBucket[]).map((region) => {
    const evCount = eventsInRegion.get(region) || 0;
    const srcCount = sourcesInRegionForEvents.get(region) || 0;
    return {
      region,
      label: REGION_LABELS[region],
      eventsOccurringHere: evCount,
      dispatchesPublishedHere: dispatchesInRegion.get(region) || 0,
      avgSourcesPerEvent: evCount > 0 ? Math.round((srcCount / evCount) * 10) / 10 : 0,
    };
  });

  const sourceTypeMatrix = (Object.keys(SOURCE_TYPE_LABELS) as SourceTypeCategory[]).map((sourceType) => {
    const m = sourceTypeMatrixMap.get(sourceType) || { left: 0, center: 0, right: 0, total: 0 };
    return {
      sourceType,
      label: SOURCE_TYPE_LABELS[sourceType],
      ...m,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    totalMappedEvents: nodes.length,
    nodes: nodes.slice(0, 48),
    regionSummary,
    sourceTypeMatrix,
  };
}

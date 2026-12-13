/**
 * Honest Same-Story Source Discovery & Framing Comparison Engine
 *
 * Strictly separates verified Same-Story sources (used for bias math)
 * from loosely related Desk Context articles (never contaminates bias bars).
 */

import { storage } from "./storage";
import { type ArticleWithDetails } from "@shared/schema";
import { computeClusterBias, toIsoSafe } from "@shared/editorial-utils";

const STOP_WORDS = new Set([
  "this", "that", "with", "from", "they", "will", "would", "could", "should",
  "what", "when", "where", "which", "there", "their", "have", "been", "were",
  "also", "into", "over", "after", "some", "them", "because", "about", "these",
  "only", "more", "than", "other", "just", "like", "says", "said", "news",
  "report", "reports", "according", "year", "years", "make", "made", "time",
  "first", "last", "back", "much", "most",
]);

function extractTokens(text: string): Set<string> {
  const normalized = text.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const words = normalized.split(/\s+/).filter((w) => w.length > 3);
  return new Set(words.filter((w) => !STOP_WORDS.has(w)));
}

function extractEntities(text: string): Set<string> {
  const matches = text.match(/\b[A-Z][a-z]{2,}\b/g) || [];
  return new Set(matches);
}

export function computeTopicSimilarity(
  titleA: string, excerptA: string,
  titleB: string, excerptB: string
): number {
  const tokA = extractTokens(titleA);
  const tokB = extractTokens(titleB);
  const tokIntersect = Array.from(tokA).filter((t) => tokB.has(t)).length;
  const tokUnion = new Set([...Array.from(tokA), ...Array.from(tokB)]).size;
  const titleJaccard = tokUnion > 0 ? tokIntersect / tokUnion : 0;

  const entA = extractEntities(`${titleA} ${excerptA}`);
  const entB = extractEntities(`${titleB} ${excerptB}`);
  const entIntersect = Array.from(entA).filter((e) => entB.has(e)).length;
  const entUnion = new Set([...Array.from(entA), ...Array.from(entB)]).size;
  const entityJaccard = entUnion > 0 ? entIntersect / entUnion : 0;

  const normA = titleA.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const normB = titleB.toLowerCase().replace(/[^\w\s]/g, "").trim();
  let substringBonus = 0;
  if (normA.length > 15 && normB.length > 15 && (normA.includes(normB) || normB.includes(normA))) {
    substringBonus = 1.0;
  }

  return 0.5 * titleJaccard + 0.35 * entityJaccard + 0.15 * substringBonus;
}

export interface SourceResult {
  id: string;
  publisher: string;
  publisher_id: string;
  title: string;
  url: string;
  published_at: string;
  bias_label: "LEFT" | "CENTER" | "RIGHT";
  bias: "left" | "center" | "right";
  factuality: string | null;
  ownerName: string;
  ownerType: string;
  country: string;
  excerpt: string;
  is_original: boolean;
  relevance: number;
  hero_image?: string | null;
  match_reason: "cluster" | "similarity";
}

export interface AttributedKeyFact {
  fact: string;
  publisher: string;
  bias: "left" | "center" | "right";
  published_at: string;
  article_id: string;
  url: string;
}

export interface SourceDiscoveryResult {
  story_id: string;
  canonical_title: string;
  total_sources: number;
  is_single_source: boolean;
  bias_distribution: {
    left: number;
    center: number;
    right: number;
    left_count: number;
    center_count: number;
    right_count: number;
    left_percent: number;
    center_percent: number;
    right_percent: number;
    dominant_bias: "left" | "center" | "right" | "balanced";
  };
  sources: SourceResult[];
  framing_comparison: {
    left: SourceResult | null;
    center: SourceResult | null;
    right: SourceResult | null;
  };
  key_facts: AttributedKeyFact[];
  related_context: SourceResult[];
}

const SAME_STORY_SIMILARITY_THRESHOLD = 0.22;

function toSourceResult(article: ArticleWithDetails, score: number, reason: "cluster" | "similarity"): SourceResult {
  return {
    id: article.id,
    publisher: article.publisher?.name || "Independent Wire",
    publisher_id: article.publisherId,
    title: article.title,
    url: article.sourceUrl || `/article/${article.id}`,
    published_at: toIsoSafe(article.publishedAt || article.createdAt),
    bias_label: (article.bias?.toUpperCase() || "CENTER") as "LEFT" | "CENTER" | "RIGHT",
    bias: article.bias || "center",
    factuality: article.publisher?.factualityRating || null,
    ownerName: article.publisher?.ownerName || article.publisher?.name || "Independent",
    ownerType: article.publisher?.ownerType || "unknown",
    country: article.publisher?.country || "GLOBAL",
    excerpt: article.excerpt || "",
    is_original: Boolean(article.isOriginal || article.publisher?.slug === "le-temoin"),
    relevance: Math.round(score * 100) / 100,
    hero_image: article.heroImageUrl,
    match_reason: reason,
  };
}

export async function findSourcesForArticle(articleId: string): Promise<SourceDiscoveryResult | null> {
  const article = await storage.getArticle(articleId);
  if (!article) return null;

  const allArticles = await storage.listAllArticlesRaw(2000);

  const sameStory: Array<{ article: ArticleWithDetails; score: number; reason: "cluster" | "similarity" }> = [
    { article, score: 1.0, reason: "cluster" },
  ];
  const seenPublishers = new Set<string>([article.publisherId]);
  const seenIds = new Set<string>([article.id]);

  // PASS 1: Same verified clusterId
  if (article.clusterId) {
    for (const candidate of allArticles) {
      if (candidate.clusterId === article.clusterId && !seenIds.has(candidate.id) && !seenPublishers.has(candidate.publisherId)) {
        seenPublishers.add(candidate.publisherId);
        seenIds.add(candidate.id);
        sameStory.push({ article: candidate, score: 1.0, reason: "cluster" });
      }
    }
  }

  // PASS 2: High-confidence lexical + entity match (same event only — no fake filler!)
  for (const candidate of allArticles) {
    if (seenIds.has(candidate.id) || seenPublishers.has(candidate.publisherId)) continue;
    const score = computeTopicSimilarity(
      article.title, article.excerpt || "",
      candidate.title, candidate.excerpt || ""
    );
    if (score >= SAME_STORY_SIMILARITY_THRESHOLD) {
      seenPublishers.add(candidate.publisherId);
      seenIds.add(candidate.id);
      sameStory.push({ article: candidate, score, reason: "similarity" });
    }
  }

  sameStory.sort((a, b) => b.score - a.score);
  const sources = sameStory.map((s) => toSourceResult(s.article, s.score, s.reason));

  // Separate Related Desk Context (same category — NEVER included in bias_distribution!)
  const articleCatIds = new Set((article.categories || []).map((c) => c.id));
  const relatedContext: SourceResult[] = [];
  for (const candidate of allArticles) {
    if (seenIds.has(candidate.id)) continue;
    const candCatIds = (candidate.categories || []).map((c) => c.id);
    if (candCatIds.some((cid) => articleCatIds.has(cid))) {
      relatedContext.push(toSourceResult(candidate, 0.1, "similarity"));
      if (relatedContext.length >= 6) break;
    }
  }

  // Real cluster bias calculation (strictly from verified same-story sources)
  const summary = computeClusterBias(sources.map((s) => ({ bias: s.bias })));

  // Attributed Cross-Desk Key Facts (verbatim excerpts linked to their outlet — zero AI fabrication)
  const keyFacts: AttributedKeyFact[] = [];
  const seenFactSnippets = new Set<string>();
  const orderedForBalance = [
    ...sources.filter((s) => s.bias === "center").slice(0, 2),
    ...sources.filter((s) => s.bias === "left").slice(0, 2),
    ...sources.filter((s) => s.bias === "right").slice(0, 2),
  ];
  for (const src of orderedForBalance) {
    const clean = (src.excerpt || "").replace(/\s+/g, " ").trim();
    if (clean.length >= 30 && !seenFactSnippets.has(clean.slice(0, 45).toLowerCase())) {
      seenFactSnippets.add(clean.slice(0, 45).toLowerCase());
      keyFacts.push({
        fact: clean.length > 240 ? `${clean.slice(0, 237)}…` : clean,
        publisher: src.publisher,
        bias: src.bias,
        published_at: src.published_at,
        article_id: src.id,
        url: src.url,
      });
    }
    if (keyFacts.length >= 5) break;
  }

  const leftSources = sources.filter((s) => s.bias === "left");
  const centerSources = sources.filter((s) => s.bias === "center");
  const rightSources = sources.filter((s) => s.bias === "right");

  return {
    story_id: article.clusterId || article.id,
    canonical_title: article.title,
    total_sources: summary.total,
    is_single_source: summary.isSingleSource,
    bias_distribution: {
      left: summary.leftPercent,
      center: summary.centerPercent,
      right: summary.rightPercent,
      left_count: summary.left,
      center_count: summary.center,
      right_count: summary.right,
      left_percent: summary.leftPercent,
      center_percent: summary.centerPercent,
      right_percent: summary.rightPercent,
      dominant_bias: summary.dominantBias,
    },
    sources,
    framing_comparison: {
      left: leftSources[0] ?? null,
      center: centerSources[0] ?? null,
      right: rightSources[0] ?? null,
    },
    key_facts: keyFacts,
    related_context: relatedContext,
  };
}

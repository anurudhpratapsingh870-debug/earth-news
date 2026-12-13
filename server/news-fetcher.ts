/**
 * Le Témoin Wire Ingestion Engine
 *
 * Pulls live global RSS feeds honoring Admin Edition settings, preserves true
 * publication timestamps (rejecting stale archive feeds > 14 days old),
 * normalizes outlet names, sanitizes HTML, and exposes live feed health telemetry.
 */

import { storage } from "./storage";
import { type Publisher } from "@shared/schema";
import Parser from "rss-parser";
import { RSS_SOURCES } from "./rss-sources";
import { EXTENDED_PUBLISHER_BIAS_DB, type PublisherInfo } from "./publisher-bias-db";
import { isPromotionalHeadline, normalizePublisherName, parseDateSafe } from "@shared/editorial-utils";
import { escapeHtmlText, sanitizeEditorialHtml } from "./sanitize";
import crypto from "crypto";

const parser = new Parser({
  timeout: 9000,
  customFields: {
    item: [["media:content", "media"], ["media:thumbnail", "mediaThumb"], ["content:encoded", "contentEncoded"]],
  },
});

const PUBLISHER_BIAS_DB: Record<string, PublisherInfo> = EXTENDED_PUBLISHER_BIAS_DB;
const MAX_ARTICLE_AGE_DAYS = 14;

export interface FeedHealthEntry {
  publisherName: string;
  region: string;
  url: string;
  status: "ok" | "error";
  articlesAdded: number;
  error?: string;
  checkedAt: string;
}

export interface WireHealthStatus {
  lastRunAt: string | null;
  running: boolean;
  totalFeedsChecked: number;
  succeeded: number;
  failed: number;
  articlesAddedLastRun: number;
  activeRegionFilter: string;
  feeds: FeedHealthEntry[];
}

let wireHealth: WireHealthStatus = {
  lastRunAt: null,
  running: false,
  totalFeedsChecked: 0,
  succeeded: 0,
  failed: 0,
  articlesAddedLastRun: 0,
  activeRegionFilter: "GLOBAL",
  feeds: [],
};

export function getWireHealth(): WireHealthStatus {
  return wireHealth;
}

function lookupPublisherInfo(sourceName: string, sourceUrl?: string) {
  const nameLower = sourceName.toLowerCase().trim();
  if (PUBLISHER_BIAS_DB[nameLower]) return PUBLISHER_BIAS_DB[nameLower];

  if (sourceUrl) {
    try {
      const domain = new URL(sourceUrl).hostname.replace("www.", "");
      if (PUBLISHER_BIAS_DB[domain]) return PUBLISHER_BIAS_DB[domain];
    } catch {
      // ignore invalid URL
    }
  }

  for (const [key, value] of Object.entries(PUBLISHER_BIAS_DB)) {
    if (nameLower.includes(key) || key.includes(nameLower)) return value;
  }

  return {
    bias: "center" as const,
    factuality: "high" as const,
    ownerName: normalizePublisherName(sourceName),
    ownerType: "unknown" as const,
  };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .substring(0, 180)
    .replace(/^-|-$/g, "") || "story";
}

function guessCategory(title: string, description?: string): string {
  const text = `${title} ${description || ""}`.toLowerCase();
  if (/politic|election|congress|senate|white house|parliament|government|democrat|republican|vote|legislat|sanctions|treaty|modi|bjp|minister|president|immigration|h-1b|border/.test(text)) return "politics";
  if (/tech|ai |artificial intelligence|software|algorithm|semiconductor|cloud|startup|cyber|robot|iphone|android|chip|quantum/.test(text)) return "technology";
  if (/business|economy|stock|market|nasdaq|gdp|inflation|trade|finance|bank|crypto|bitcoin|earnings|ceo|tariff|interest rate|fed /.test(text)) return "business";
  if (/health|medical|doctor|hospital|vaccine|drug|disease|mental|covid|cancer|climate|carbon|emissions|wildfire/.test(text)) return "health";
  if (/sport|game|team|player|league|championship|cup|tournament|stadium|football|basketball|soccer|tennis|cricket|olympic|formula 1/.test(text)) return "sports";
  if (/movie|film|actor|music|album|concert|celebrity|hollywood|bollywood|netflix|streaming|theater|culture|book|museum/.test(text)) return "entertainment";
  return "world";
}

interface ArticleToProcess {
  title: string;
  description?: string;
  content?: string;
  url: string;
  image?: string | null;
  publishedAt: string;
  source: { name: string; url?: string; region?: string };
}

interface ArticleContext {
  id: string;
  title: string;
  description: string;
  publishedAt: string | null;
  clusterId: string;
}

function extractTokens(text: string): Set<string> {
  const normalized = text.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const words = normalized.split(/\s+/).filter((w) => w.length > 3);
  const stopWords = new Set(["this", "that", "with", "from", "they", "will", "would", "could", "should", "what", "when", "where", "which", "there", "their", "have", "been", "were", "also", "into", "over", "after", "some", "them", "because", "about", "these", "only"]);
  return new Set(words.filter((w) => !stopWords.has(w)));
}

function extractEntities(title: string, description: string): Set<string> {
  const matches = `${title} ${description || ""}`.match(/\b[A-Z][a-z]{2,}\b/g) || [];
  return new Set(matches);
}

function findCluster(art: ArticleToProcess, existingMap: Map<string, ArticleContext>): string | null {
  let bestClusterId: string | null = null;
  let highestScore = 0;

  for (const existing of Array.from(existingMap.values())) {
    if (art.title === existing.title) return existing.clusterId;

    const tokA = extractTokens(art.title);
    const tokB = extractTokens(existing.title);
    const tInt = Array.from(tokA).filter((t) => tokB.has(t)).length;
    const tUni = new Set([...Array.from(tokA), ...Array.from(tokB)]).size;
    const titleJaccard = tUni > 0 ? tInt / tUni : 0;

    const entA = extractEntities(art.title, art.description || "");
    const entB = extractEntities(existing.title, existing.description || "");
    const eInt = Array.from(entA).filter((e) => entB.has(e)).length;
    const eUni = new Set([...Array.from(entA), ...Array.from(entB)]).size;
    const entityJaccard = eUni > 0 ? eInt / eUni : 0;

    let timeScore = 0.5;
    const tA = parseDateSafe(art.publishedAt)?.getTime();
    const tB = parseDateSafe(existing.publishedAt)?.getTime();
    if (tA && tB) {
      const diffHours = Math.abs(tA - tB) / 36e5;
      timeScore = Math.max(0, 1 - diffHours / 72);
    }

    const score = 0.45 * titleJaccard + 0.4 * entityJaccard + 0.15 * timeScore;
    if (score > highestScore) {
      highestScore = score;
      bestClusterId = existing.clusterId;
    }
  }

  return highestScore >= 0.24 ? bestClusterId : null;
}

async function processArticle(
  art: ArticleToProcess,
  catMap: Record<string, string>,
  systemUser: any,
  publisherCache: Map<string, Publisher>,
  publisherArticles: Map<string, Set<string>>,
  existingGroups: Map<string, ArticleContext>
): Promise<boolean> {
  if (!art.title || art.title === "[Removed]" || !art.url || isPromotionalHeadline(art.title)) return false;

  // Reject stale archive items (> 14 days old) so old stories never pose as breaking news
  const parsedPubDate = parseDateSafe(art.publishedAt);
  if (parsedPubDate) {
    const ageDays = (Date.now() - parsedPubDate.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > MAX_ARTICLE_AGE_DAYS || ageDays < -2) {
      return false;
    }
  }

  const normalizedName = normalizePublisherName(art.source.name);
  const pubInfo = lookupPublisherInfo(art.source.name, art.source.url);
  const pubSlug = slugify(normalizedName);

  let publisher = publisherCache.get(pubSlug);
  if (!publisher) {
    publisher = await storage.createPublisher({
      name: normalizedName,
      slug: pubSlug,
      description: `${normalizedName} — international wire source.`,
      logoUrl: null,
      website: art.source.url ? (() => { try { return new URL(art.source.url).origin; } catch { return null; } })() : null,
      rssUrl: art.source.url || null,
      biasRating: pubInfo.bias,
      factualityRating: pubInfo.factuality,
      ownerName: pubInfo.ownerName,
      ownerType: pubInfo.ownerType,
      country: art.source.region === "India" ? "IN" : art.source.region === "USA" ? "US" : art.source.region === "UK" ? "GB" : "GLOBAL",
      language: "en",
    });
    publisherCache.set(pubSlug, publisher);
  }

  // Deduplicate same publisher reporting same headline
  const existingPubTitles = publisherArticles.get(publisher.id);
  if (existingPubTitles && existingPubTitles.has(art.title.toLowerCase())) {
    return false;
  }

  const articleId = crypto.createHash("md5").update(art.url + art.title).digest("hex");
  const alreadyExists = await storage.getArticle(articleId);
  if (alreadyExists) return false;

  const clusterId = findCluster(art, existingGroups) || crypto.randomUUID();
  const categorySlug = guessCategory(art.title, art.description);
  const categoryId = catMap[categorySlug] || catMap["world"] || Object.values(catMap)[0];
  const articleSlug = `${slugify(art.title)}-${articleId.slice(0, 6)}`;

  const safeDesc = escapeHtmlText((art.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  const safeUrl = escapeHtmlText(art.url);
  const safeName = escapeHtmlText(normalizedName);
  const bodyHtml = sanitizeEditorialHtml(
    `<p>${safeDesc || escapeHtmlText(art.title)}</p><p><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">Read original dispatch at ${safeName} →</a></p>`
  );

  const effectivePublishedAt = parsedPubDate || new Date();

  const created = await storage.createArticle(
    {
      id: articleId,
      publisherId: publisher.id,
      authorId: systemUser.id,
      title: art.title.trim(),
      slug: articleSlug,
      excerpt: (art.description || art.title).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 320),
      bodyHtml,
      heroImageUrl: art.image || null,
      sourceUrl: art.url,
      status: "published",
      bias: pubInfo.bias,
      clusterId,
      importanceScore: 0,
      publishedAt: effectivePublishedAt,
      biasHistory: [{
        timestamp: effectivePublishedAt.toISOString(),
        left: pubInfo.bias === "left" ? 1 : 0,
        center: pubInfo.bias === "center" ? 1 : 0,
        right: pubInfo.bias === "right" ? 1 : 0,
      }],
      aiInsights: [],
      corrections: [],
    },
    categoryId ? [categoryId] : [],
    []
  );

  await storage.publishArticle(created.id, true);

  existingGroups.set(created.id, {
    id: created.id,
    title: created.title,
    description: created.excerpt,
    publishedAt: effectivePublishedAt.toISOString(),
    clusterId,
  });

  if (!publisherArticles.has(publisher.id)) {
    publisherArticles.set(publisher.id, new Set());
  }
  publisherArticles.get(publisher.id)!.add(art.title.toLowerCase());
  return true;
}

export async function fetchRealNews(): Promise<number> {
  if (wireHealth.running) return 0;
  wireHealth.running = true;

  try {
    const settings = await storage.getSystemSettings();
    const countryFilter = (settings.fetchCountry || "GLOBAL").toUpperCase();

    const systemUser =
      (await storage.getUserByEmail("admin@letemoin.press")) ||
      (await storage.getUserByEmail("claire@letemoin.press")) ||
      (await storage.listUsers())[0];

    if (!systemUser) {
      wireHealth.running = false;
      return 0;
    }

    const categories = await storage.listCategories();
    const catMap: Record<string, string> = {};
    categories.forEach((c) => { catMap[c.slug] = c.id; });

    // O(1) publisher lookup cache
    const allPublishers = await storage.listPublishers();
    const publisherCache = new Map<string, Publisher>();
    allPublishers.forEach((p) => publisherCache.set(p.slug, p));

    const existing = await storage.listAllArticlesRaw(2000);
    const existingGroups = new Map<string, ArticleContext>();
    const publisherArticles = new Map<string, Set<string>>();

    existing.forEach((a) => {
      existingGroups.set(a.id, {
        id: a.id,
        title: a.title,
        description: a.excerpt || "",
        publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : null,
        clusterId: a.clusterId || a.id,
      });
      if (!publisherArticles.has(a.publisherId)) publisherArticles.set(a.publisherId, new Set());
      publisherArticles.get(a.publisherId)!.add(a.title.toLowerCase());
    });

    // Honor Admin Edition region filter when selecting feeds
    const regionMap: Record<string, string[]> = {
      US: ["USA", "Global"],
      IN: ["India", "Global"],
      GB: ["UK", "Global"],
      UK: ["UK", "Global"],
      EU: ["Europe", "UK", "Global"],
      GLOBAL: ["USA", "UK", "Europe", "India", "Global", "Asia", "Middle East", "World"],
    };
    const allowedRegions = regionMap[countryFilter] || regionMap.GLOBAL;
    const selectedFeeds = RSS_SOURCES.filter(
      (s) => countryFilter === "GLOBAL" || allowedRegions.some((r) => (s.region || "Global").toLowerCase().includes(r.toLowerCase()))
    );
    const feedsToRun = (selectedFeeds.length > 0 ? selectedFeeds : RSS_SOURCES).slice(0, 24);

    let articlesAdded = 0;
    const feedEntries: FeedHealthEntry[] = [];
    const CONCURRENCY = 6;

    for (let i = 0; i < feedsToRun.length; i += CONCURRENCY) {
      const chunk = feedsToRun.slice(i, i + CONCURRENCY);
      await Promise.all(
        chunk.map(async (source) => {
          let addedForFeed = 0;
          try {
            const feed = await parser.parseURL(source.url);
            // Cap to 8 fresh items per outlet so no single publisher floods the front page
            for (const item of (feed.items || []).slice(0, 8)) {
              const image =
                item.enclosure?.url ||
                (item as any).media?.["$"]?.url ||
                (item as any).mediaThumb?.["$"]?.url ||
                null;
              const ok = await processArticle(
                {
                  title: item.title || "",
                  description: item.contentSnippet || (item as any).description || "",
                  url: item.link || "",
                  image,
                  publishedAt: item.isoDate || item.pubDate || new Date().toISOString(),
                  source: { name: source.publisherName, url: source.url, region: source.region },
                },
                catMap,
                systemUser,
                publisherCache,
                publisherArticles,
                existingGroups
              );
              if (ok) {
                addedForFeed++;
                articlesAdded++;
              }
            }
            feedEntries.push({
              publisherName: normalizePublisherName(source.publisherName),
              region: source.region || "Global",
              url: source.url,
              status: "ok",
              articlesAdded: addedForFeed,
              checkedAt: new Date().toISOString(),
            });
          } catch (err: any) {
            feedEntries.push({
              publisherName: normalizePublisherName(source.publisherName),
              region: source.region || "Global",
              url: source.url,
              status: "error",
              articlesAdded: 0,
              error: err?.message || "Feed timeout",
              checkedAt: new Date().toISOString(),
            });
          }
        })
      );
    }

    wireHealth = {
      lastRunAt: new Date().toISOString(),
      running: false,
      totalFeedsChecked: feedEntries.length,
      succeeded: feedEntries.filter((f) => f.status === "ok").length,
      failed: feedEntries.filter((f) => f.status === "error").length,
      articlesAddedLastRun: articlesAdded,
      activeRegionFilter: countryFilter,
      feeds: feedEntries,
    };

    console.log(`[wire-fetcher] Synced ${wireHealth.succeeded}/${wireHealth.totalFeedsChecked} feeds (+${articlesAdded} fresh dispatches, region=${countryFilter}).`);
    return articlesAdded;
  } catch (err) {
    console.error("[wire-fetcher] Sync error:", err);
    wireHealth.running = false;
    return 0;
  }
}

const FETCH_INTERVAL_MS = 15 * 60 * 1000;
let fetchTimer: NodeJS.Timeout | null = null;

export function startAutoFetch() {
  setTimeout(() => {
    fetchRealNews().catch((err) => console.error("[wire-fetcher] Initial sync failed:", err));
  }, 4000);

  fetchTimer = setInterval(() => {
    fetchRealNews().catch((err) => console.error("[wire-fetcher] Scheduled sync failed:", err));
  }, FETCH_INTERVAL_MS);
}

export function stopAutoFetch() {
  if (fetchTimer) {
    clearInterval(fetchTimer);
    fetchTimer = null;
  }
}

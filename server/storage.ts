import {
  type User, type InsertUser, type UserProfile, type InsertUserProfile,
  type Publisher, type InsertPublisher,
  type Category, type InsertCategory,
  type Tag, type InsertTag,
  type Article, type InsertArticle, type ArticleWithDetails,
  type ArticleView, type InsertArticleView,
  type Bookmark, type InsertBookmark,
  type Session, type InsertSession,
  type ArticleStatus, type Bias,
  type ReadingHistoryEntry, type UserPreference, type ShareEvent, type MyBiasStats,
  type SystemSettings,
  type ArticleCorrection, type ArticleReport, type ArticleReportType, type ArticleReportStatus,
  type BlindspotStory, type AdminStats, type UserWithProfile, type VerificationChecklist,
  type ResearchDossier, type ArticleHighlight, type TopicMonitor, type UserUsageRecord,
  users, userProfiles, publishers, categories, tags,
  articles, articleCategories, articleTags, articleViews,
  bookmarks, sessions, fetchQueue, readingHistory,
  userPreferences, shareEvents, systemSettings,
} from "@shared/schema";
import {
  computeClusterBias,
  detectClusterBlindspot,
  normalizePublisherName,
  parseDateSafe,
  type ClusterBiasSummary,
} from "@shared/editorial-utils";
import { currentMonthKey, type PlanTierId, type UsageSnapshot } from "@shared/plans";
import { isHighFactuality } from "@shared/story-forensics";
import { normalizeRegionCode } from "@shared/visual-intelligence";
import { db } from "./db";
import { eq, and, or, like, desc, sql, inArray } from "drizzle-orm";
import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";

export interface ArticleListResult {
  articles: ArticleWithDetails[];
  total: number;
  biasCounts: { left: number; center: number; right: number; total: number };
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  listUsers(): Promise<UserWithProfile[]>;
  createUser(user: InsertUser, profile: InsertUserProfile): Promise<{ user: User; profile: UserProfile }>;
  updateUser(id: string, data: Partial<User>): Promise<User>;

  getUserProfile(userId: string): Promise<UserProfile | undefined>;
  updateUserProfile(userId: string, data: Partial<UserProfile>): Promise<UserProfile>;

  getPublisher(id: string): Promise<Publisher | undefined>;
  getPublisherBySlug(slug: string): Promise<Publisher | undefined>;
  listPublishers(): Promise<Publisher[]>;
  createPublisher(publisher: InsertPublisher): Promise<Publisher>;
  updatePublisher(id: string, data: Partial<Publisher>): Promise<Publisher>;
  deletePublisher(id: string): Promise<void>;

  getCategory(id: string): Promise<Category | undefined>;
  getCategoryBySlug(slug: string): Promise<Category | undefined>;
  listCategories(): Promise<Category[]>;
  createCategory(category: InsertCategory): Promise<Category>;
  updateCategory(id: string, data: Partial<Category>): Promise<Category>;
  deleteCategory(id: string): Promise<void>;

  getTag(id: string): Promise<Tag | undefined>;
  getTagBySlug(slug: string): Promise<Tag | undefined>;
  listTags(): Promise<Tag[]>;
  createTag(tag: InsertTag): Promise<Tag>;

  getArticle(id: string): Promise<ArticleWithDetails | undefined>;
  getArticleBySlug(slug: string): Promise<ArticleWithDetails | undefined>;
  getRelatedArticles(id: string): Promise<ArticleWithDetails[]>;
  listArticles(params: {
    status?: ArticleStatus | "all";
    authorId?: string;
    publisherId?: string;
    categoryId?: string;
    bias?: Bias;
    search?: string;
    clusterId?: string;
    region?: string;
    highFactualityOnly?: boolean;
    limit?: number;
    offset?: number;
    deduplicateClusters?: boolean;
  }): Promise<ArticleListResult>;
  listAllArticlesRaw(limit?: number): Promise<ArticleWithDetails[]>;
  createArticle(article: InsertArticle, categoryIds: string[], tagIds: string[]): Promise<Article>;
  updateArticle(id: string, data: Partial<Article>, categoryIds?: string[], tagIds?: string[]): Promise<Article>;
  reassignArticleCluster(id: string, clusterId: string | null): Promise<Article>;
  deleteArticle(id: string): Promise<void>;
  publishArticle(id: string, preservePublishedAt?: boolean): Promise<Article>;

  // Trust-first editorial governance
  submitForReview(id: string, checklist: VerificationChecklist): Promise<Article>;
  approveArticle(id: string, reviewerName: string): Promise<Article>;
  requestRevision(id: string, reviewerName: string, notes: string): Promise<Article>;
  addCorrection(id: string, note: string, correctedBy: string): Promise<Article>;

  // Reader error & bias flag reports
  createArticleReport(data: {
    articleId: string;
    reporterId: string | null;
    reporterEmail: string | null;
    reportType: ArticleReportType;
    details: string;
  }): Promise<ArticleReport>;
  listArticleReports(): Promise<ArticleReport[]>;
  updateArticleReport(id: string, data: { status: ArticleReportStatus; resolutionNote?: string | null }): Promise<ArticleReport>;

  trackArticleView(view: InsertArticleView): Promise<ArticleView>;
  getArticleViews(articleId: string): Promise<number>;

  isBookmarked(userId: string, articleId: string): Promise<boolean>;
  addBookmark(bookmark: InsertBookmark): Promise<Bookmark>;
  removeBookmark(userId: string, articleId: string): Promise<void>;
  getUserBookmarks(userId: string): Promise<ArticleWithDetails[]>;

  createSession(session: InsertSession): Promise<Session>;
  getSession(id: string): Promise<Session | undefined>;
  deleteSession(id: string): Promise<void>;
  deleteUserSessions(userId: string): Promise<void>;

  getTrendingArticles(limit: number): Promise<ArticleWithDetails[]>;
  getBlindspotArticles(): Promise<{ missedByLeft: BlindspotStory[]; missedByRight: BlindspotStory[] }>;
  trackReadingHistory(userId: string, articleId: string): Promise<ReadingHistoryEntry>;
  getReadingHistory(userId: string, limit: number): Promise<(ReadingHistoryEntry & { article: ArticleWithDetails })[]>;
  getMyNewsBias(userId: string): Promise<MyBiasStats>;
  getUserPreferences(userId: string): Promise<UserPreference | undefined>;
  updateUserPreferences(userId: string, data: Partial<UserPreference>): Promise<UserPreference>;
  trackShare(articleId: string, userId: string | null, platform: string): Promise<ShareEvent>;
  getArticleShareCount(articleId: string): Promise<number>;
  getForYouArticles(userId: string, limit: number): Promise<ArticleWithDetails[]>;
  updateArticleContent(id: string, bodyHtml: string): Promise<void>;

  getAdminStats(): Promise<AdminStats>;
  getSystemSettings(): Promise<SystemSettings>;
  updateSystemSettings(data: Partial<SystemSettings>): Promise<SystemSettings>;
  resetFetchQueue(): Promise<void>;

  // Research Dossiers, Highlights, Narrative Monitors & Commercial Quotas
  listUserDossiers(userId: string): Promise<ResearchDossier[]>;
  getDossier(id: string): Promise<ResearchDossier | undefined>;
  createDossier(userId: string, data: { title: string; description: string; tags: string[] }): Promise<ResearchDossier>;
  updateDossier(id: string, userId: string, data: Partial<{ title: string; description: string; tags: string[] }>): Promise<ResearchDossier>;
  deleteDossier(id: string, userId: string): Promise<void>;
  pinArticleToDossier(dossierId: string, userId: string, articleId: string, note: string): Promise<ResearchDossier>;
  removeArticleFromDossier(dossierId: string, userId: string, articleId: string): Promise<ResearchDossier>;

  listUserHighlights(userId: string, articleId?: string): Promise<ArticleHighlight[]>;
  createHighlight(userId: string, data: Omit<ArticleHighlight, "id" | "userId" | "createdAt">): Promise<ArticleHighlight>;
  deleteHighlight(id: string, userId: string): Promise<void>;

  listUserMonitors(userId: string): Promise<TopicMonitor[]>;
  getMonitor(id: string): Promise<TopicMonitor | undefined>;
  createMonitor(userId: string, data: { name: string; keywords: string; minFactuality: "all" | "high_only" }): Promise<TopicMonitor>;
  deleteMonitor(id: string, userId: string): Promise<void>;

  getUserUsage(userId: string): Promise<UsageSnapshot>;
  setUserPlanTier(userId: string, tier: PlanTierId): Promise<UsageSnapshot>;
  incrementExportCount(userId: string): Promise<UsageSnapshot>;
  incrementCustomFeedCount(userId: string): Promise<UsageSnapshot>;

  exportAllUserData(userId: string): Promise<Record<string, any>>;
  deleteUserAndData(userId: string): Promise<void>;
}

const SNAPSHOT_PATH = path.join(process.cwd(), "data", "letemoin-state.json");

function reviveDates<T extends Record<string, any>>(obj: T, dateFields: string[]): T {
  const copy: any = { ...obj };
  for (const field of dateFields) {
    if (copy[field]) {
      const parsed = new Date(copy[field]);
      if (!Number.isNaN(parsed.getTime())) copy[field] = parsed;
    }
  }
  return copy;
}

export class MemStorage implements IStorage {
  private users: Map<string, User> = new Map();
  private userProfiles: Map<string, UserProfile> = new Map();
  private publishers: Map<string, Publisher> = new Map();
  private categories: Map<string, Category> = new Map();
  private tags: Map<string, Tag> = new Map();
  private articles: Map<string, Article> = new Map();
  private articleCategories: Map<string, string[]> = new Map();
  private articleTags: Map<string, string[]> = new Map();
  private articleViews: Map<string, ArticleView[]> = new Map();
  private bookmarks: Map<string, Set<string>> = new Map();
  private sessions: Map<string, Session> = new Map();
  private fetchQueueStore: Map<string, any> = new Map();
  private readingHistoryStore: ReadingHistoryEntry[] = [];
  private userPreferencesStore: Map<string, UserPreference> = new Map();
  private shareEventsStore: ShareEvent[] = [];
  private articleReportsStore: Map<string, ArticleReport> = new Map();
  private dossiersStore: Map<string, ResearchDossier> = new Map();
  private highlightsStore: Map<string, ArticleHighlight> = new Map();
  private monitorsStore: Map<string, TopicMonitor> = new Map();
  private usageStore: Map<string, UserUsageRecord> = new Map();
  private systemSettingsStore: SystemSettings;
  private persistTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.systemSettingsStore = {
      id: "global",
      fetchCountry: "GLOBAL",
      fetchLanguage: "en",
      localNewsKeywords: "",
      activeTopics: ["World", "Politics", "Economy", "Technology", "Climate", "Europe"],
      useBrowserLocation: false,
      updatedAt: new Date(),
    };

    const hydrated = this.loadSnapshot();
    if (!hydrated) {
      this.initializeDefaults();
    }

    const flush = () => this.persistNowSync();
    process.once("SIGINT", flush);
    process.once("SIGTERM", flush);
  }

  private persistNowSync() {
    try {
      const dir = path.dirname(SNAPSHOT_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const payload = {
        version: 3,
        users: Array.from(this.users.values()),
        userProfiles: Array.from(this.userProfiles.values()),
        publishers: Array.from(this.publishers.values()),
        categories: Array.from(this.categories.values()),
        tags: Array.from(this.tags.values()),
        articles: Array.from(this.articles.values()),
        articleCategories: Array.from(this.articleCategories.entries()),
        articleTags: Array.from(this.articleTags.entries()),
        articleViews: Array.from(this.articleViews.entries()).map(([aid, list]) => [aid, list.slice(-120)]),
        bookmarks: Array.from(this.bookmarks.entries()).map(([uid, set]) => [uid, Array.from(set)]),
        sessions: Array.from(this.sessions.values()),
        readingHistory: this.readingHistoryStore.slice(-500),
        userPreferences: Array.from(this.userPreferencesStore.values()),
        shareEvents: this.shareEventsStore.slice(-500),
        articleReports: Array.from(this.articleReportsStore.values()),
        dossiers: Array.from(this.dossiersStore.values()),
        highlights: Array.from(this.highlightsStore.values()),
        monitors: Array.from(this.monitorsStore.values()),
        usageRecords: Array.from(this.usageStore.values()),
        systemSettings: this.systemSettingsStore,
      };
      const tmp = `${SNAPSHOT_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload));
      fs.renameSync(tmp, SNAPSHOT_PATH);
    } catch (err) {
      console.warn("[storage] Failed to persist local snapshot:", err);
    }
  }

  private schedulePersist() {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistNowSync();
    }, 350);
  }

  private loadSnapshot(): boolean {
    try {
      if (!fs.existsSync(SNAPSHOT_PATH)) return false;
      const raw = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf-8"));
      if (raw?.version !== 3 || !Array.isArray(raw.users) || raw.users.length === 0) return false;

      raw.users.forEach((u: any) => this.users.set(u.id, reviveDates(u, ["createdAt", "updatedAt"])));
      (raw.userProfiles || []).forEach((p: any) => this.userProfiles.set(p.userId, reviveDates(p, ["updatedAt"])));
      (raw.publishers || []).forEach((p: any) => this.publishers.set(p.id, reviveDates(p, ["createdAt", "updatedAt", "lastFetchedAt"])));
      (raw.categories || []).forEach((c: any) => this.categories.set(c.id, reviveDates(c, ["createdAt"])));
      (raw.tags || []).forEach((t: any) => this.tags.set(t.id, reviveDates(t, ["createdAt"])));
      (raw.articles || []).forEach((a: any) => this.articles.set(a.id, reviveDates(a, ["publishedAt", "fetchedAt", "createdAt", "updatedAt", "reviewedAt"])));
      (raw.articleCategories || []).forEach(([k, v]: [string, string[]]) => this.articleCategories.set(k, v));
      (raw.articleTags || []).forEach(([k, v]: [string, string[]]) => this.articleTags.set(k, v));
      (raw.articleViews || []).forEach(([k, list]: [string, any[]]) =>
        this.articleViews.set(k, list.map((v) => reviveDates(v, ["viewedAt"])))
      );
      (raw.bookmarks || []).forEach(([uid, ids]: [string, string[]]) => this.bookmarks.set(uid, new Set(ids)));
      (raw.sessions || []).forEach((s: any) => this.sessions.set(s.id, reviveDates(s, ["expiresAt", "createdAt"])));
      this.readingHistoryStore = (raw.readingHistory || []).map((h: any) => reviveDates(h, ["readAt"]));
      (raw.userPreferences || []).forEach((p: any) => this.userPreferencesStore.set(p.userId, reviveDates(p, ["updatedAt"])));
      this.shareEventsStore = (raw.shareEvents || []).map((s: any) => reviveDates(s, ["sharedAt"]));
      (raw.articleReports || []).forEach((r: any) => this.articleReportsStore.set(r.id, reviveDates(r, ["createdAt", "resolvedAt"])));
      (raw.dossiers || []).forEach((d: any) => this.dossiersStore.set(d.id, reviveDates(d, ["createdAt", "updatedAt"])));
      (raw.highlights || []).forEach((h: any) => this.highlightsStore.set(h.id, reviveDates(h, ["createdAt"])));
      (raw.monitors || []).forEach((m: any) => this.monitorsStore.set(m.id, reviveDates(m, ["createdAt", "updatedAt"])));
      (raw.usageRecords || []).forEach((u: any) => this.usageStore.set(u.userId, reviveDates(u, ["updatedAt"])));
      if (raw.systemSettings) {
        this.systemSettingsStore = reviveDates(raw.systemSettings, ["updatedAt"]);
      }
      console.log(`[storage] Restored persistent v3 state (${this.articles.size} articles, ${this.dossiersStore.size} dossiers, ${this.monitorsStore.size} monitors).`);
      return true;
    } catch (err) {
      console.warn("[storage] Could not load snapshot, starting fresh:", err);
      return false;
    }
  }

  private initializeDefaults() {
    const categoryData = [
      { name: "Politics", slug: "politics", description: "Governance, elections, and public policy" },
      { name: "World", slug: "world", description: "International diplomacy and global affairs" },
      { name: "Business", slug: "business", description: "Markets, trade, and macroeconomics" },
      { name: "Technology", slug: "technology", description: "Computing, infrastructure, and science" },
      { name: "Health", slug: "health", description: "Public health, medicine, and climate" },
      { name: "Sports", slug: "sports", description: "International athletics and tournaments" },
      { name: "Culture", slug: "entertainment", description: "Arts, media, cinema, and society" },
    ];
    categoryData.forEach((cat) => {
      const id = randomUUID();
      this.categories.set(id, { id, ...cat, createdAt: new Date() });
    });
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const lower = email.toLowerCase().trim();
    return Array.from(this.users.values()).find((u) => u.email.toLowerCase() === lower);
  }

  async listUsers(): Promise<UserWithProfile[]> {
    const allArticles = Array.from(this.articles.values());
    return Array.from(this.users.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((u) => {
        const { passwordHash: _, ...safeUser } = u;
        return {
          ...safeUser,
          profile: this.userProfiles.get(u.id) || null,
          articleCount: allArticles.filter((a) => a.authorId === u.id).length,
        };
      });
  }

  async createUser(insertUser: InsertUser, insertProfile: InsertUserProfile): Promise<{ user: User; profile: UserProfile }> {
    const id = randomUUID();
    const user: User = {
      id,
      email: insertUser.email.toLowerCase().trim(),
      passwordHash: insertUser.passwordHash,
      role: insertUser.role || "reader",
      status: insertUser.status || "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(id, user);

    const profile: UserProfile = {
      userId: id,
      displayName: insertProfile.displayName,
      avatarUrl: insertProfile.avatarUrl || null,
      bio: insertProfile.bio || null,
      updatedAt: new Date(),
    };
    this.userProfiles.set(id, profile);
    this.schedulePersist();
    return { user, profile };
  }

  async updateUser(id: string, data: Partial<User>): Promise<User> {
    const user = this.users.get(id);
    if (!user) throw new Error("User not found");
    const updated = { ...user, ...data, updatedAt: new Date() };
    this.users.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async getUserProfile(userId: string): Promise<UserProfile | undefined> {
    return this.userProfiles.get(userId);
  }

  async updateUserProfile(userId: string, data: Partial<UserProfile>): Promise<UserProfile> {
    const profile = this.userProfiles.get(userId);
    if (!profile) throw new Error("Profile not found");
    const updated = { ...profile, ...data, updatedAt: new Date() };
    this.userProfiles.set(userId, updated);
    this.schedulePersist();
    return updated;
  }

  async getPublisher(id: string): Promise<Publisher | undefined> {
    return this.publishers.get(id);
  }

  async getPublisherBySlug(slug: string): Promise<Publisher | undefined> {
    return Array.from(this.publishers.values()).find((p) => p.slug === slug);
  }

  async listPublishers(): Promise<Publisher[]> {
    return Array.from(this.publishers.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  async createPublisher(insertPublisher: InsertPublisher): Promise<Publisher> {
    const id = insertPublisher.id || randomUUID();
    const publisher: Publisher = {
      ...insertPublisher,
      id,
      name: normalizePublisherName(insertPublisher.name),
      description: insertPublisher.description || null,
      logoUrl: insertPublisher.logoUrl || null,
      website: insertPublisher.website || null,
      rssUrl: insertPublisher.rssUrl || null,
      biasRating: insertPublisher.biasRating || null,
      factualityRating: insertPublisher.factualityRating || null,
      ownerName: insertPublisher.ownerName || null,
      ownerType: insertPublisher.ownerType || null,
      country: insertPublisher.country || "US",
      language: insertPublisher.language || "en",
      active: insertPublisher.active ?? true,
      failCount: insertPublisher.failCount ?? 0,
      lastFetchedAt: insertPublisher.lastFetchedAt || null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.publishers.set(id, publisher);
    this.schedulePersist();
    return publisher;
  }

  async updatePublisher(id: string, data: Partial<Publisher>): Promise<Publisher> {
    const publisher = this.publishers.get(id);
    if (!publisher) throw new Error("Publisher not found");
    const updated = { ...publisher, ...data, updatedAt: new Date() };
    this.publishers.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async deletePublisher(id: string): Promise<void> {
    this.publishers.delete(id);
    this.schedulePersist();
  }

  async getCategory(id: string): Promise<Category | undefined> {
    return this.categories.get(id);
  }

  async getCategoryBySlug(slug: string): Promise<Category | undefined> {
    return Array.from(this.categories.values()).find((c) => c.slug === slug);
  }

  async listCategories(): Promise<Category[]> {
    return Array.from(this.categories.values());
  }

  async createCategory(insertCategory: InsertCategory): Promise<Category> {
    const id = randomUUID();
    const category: Category = {
      id,
      name: insertCategory.name,
      slug: insertCategory.slug,
      description: insertCategory.description || null,
      createdAt: new Date(),
    };
    this.categories.set(id, category);
    this.schedulePersist();
    return category;
  }

  async updateCategory(id: string, data: Partial<Category>): Promise<Category> {
    const category = this.categories.get(id);
    if (!category) throw new Error("Category not found");
    const updated = { ...category, ...data };
    this.categories.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async deleteCategory(id: string): Promise<void> {
    this.categories.delete(id);
    this.schedulePersist();
  }

  async getTag(id: string): Promise<Tag | undefined> {
    return this.tags.get(id);
  }

  async getTagBySlug(slug: string): Promise<Tag | undefined> {
    return Array.from(this.tags.values()).find((t) => t.slug === slug);
  }

  async listTags(): Promise<Tag[]> {
    return Array.from(this.tags.values());
  }

  async createTag(insertTag: InsertTag): Promise<Tag> {
    const id = randomUUID();
    const tag: Tag = { id, ...insertTag, createdAt: new Date() };
    this.tags.set(id, tag);
    this.schedulePersist();
    return tag;
  }

  private getClusterSourcesFor(article: Article, allPublished: Article[]): Article[] {
    if (!article.clusterId) return [article];
    const seenPub = new Set<string>([article.publisherId]);
    const clusterArticles: Article[] = [article];
    for (const other of allPublished) {
      if (other.id !== article.id && other.clusterId === article.clusterId && !seenPub.has(other.publisherId)) {
        seenPub.add(other.publisherId);
        clusterArticles.push(other);
      }
    }
    return clusterArticles;
  }

  private async enrichArticle(article: Article, cachedPublished?: Article[]): Promise<ArticleWithDetails> {
    const publisher = this.publishers.get(article.publisherId) || {
      id: article.publisherId,
      name: "Independent Wire",
      slug: "independent-wire",
      description: null,
      logoUrl: null,
      website: null,
      rssUrl: null,
      biasRating: article.bias,
      factualityRating: "high",
      ownerName: "Independent",
      ownerType: "unknown",
      country: "GLOBAL",
      language: "en",
      active: true,
      failCount: 0,
      lastFetchedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const authorProfile = this.userProfiles.get(article.authorId) || {
      userId: article.authorId,
      displayName: "Le Témoin Wire Desk",
      avatarUrl: null,
      bio: null,
      updatedAt: new Date(),
    };
    const categoryIds = this.articleCategories.get(article.id) || [];
    const tagIds = this.articleTags.get(article.id) || [];
    const views = this.articleViews.get(article.id) || [];
    const shareCount = this.shareEventsStore.filter((s) => s.articleId === article.id).length;

    const allPublished = cachedPublished ?? Array.from(this.articles.values()).filter((a) => a.status === "published");
    const clusterSources = this.getClusterSourcesFor(article, allPublished);
    const clusterBias = computeClusterBias(clusterSources.map((s) => ({ bias: s.bias })));

    return {
      ...article,
      publisher,
      author: authorProfile,
      categories: categoryIds.map((cid) => this.categories.get(cid)!).filter(Boolean),
      tags: tagIds.map((tid) => this.tags.get(tid)!).filter(Boolean),
      viewCount: views.length,
      shareCount,
      sourceCount: clusterBias.total,
      clusterBias,
      isOriginal: publisher.slug === "le-temoin",
    };
  }

  async getArticle(id: string): Promise<ArticleWithDetails | undefined> {
    const article = this.articles.get(id);
    if (!article) return undefined;
    return this.enrichArticle(article);
  }

  async getArticleBySlug(slug: string): Promise<ArticleWithDetails | undefined> {
    const article = Array.from(this.articles.values()).find((a) => a.slug === slug);
    if (!article) return undefined;
    return this.enrichArticle(article);
  }

  async getRelatedArticles(id: string): Promise<ArticleWithDetails[]> {
    const article = this.articles.get(id);
    if (!article || !article.clusterId) return [];
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    const related = allPublished
      .filter((a) => a.clusterId === article.clusterId && a.id !== id)
      .sort((a, b) => (parseDateSafe(b.publishedAt || b.createdAt)?.getTime() || 0) - (parseDateSafe(a.publishedAt || a.createdAt)?.getTime() || 0));
    return Promise.all(related.map((a) => this.enrichArticle(a, allPublished)));
  }

  async listAllArticlesRaw(limit: number = 5000): Promise<ArticleWithDetails[]> {
    const allPublished = Array.from(this.articles.values())
      .filter((a) => a.status === "published")
      .sort((a, b) => (parseDateSafe(b.publishedAt || b.createdAt)?.getTime() || 0) - (parseDateSafe(a.publishedAt || a.createdAt)?.getTime() || 0));
    return Promise.all(allPublished.slice(0, limit).map((a) => this.enrichArticle(a, allPublished)));
  }

  async listArticles(params: {
    status?: ArticleStatus | "all";
    authorId?: string;
    publisherId?: string;
    categoryId?: string;
    bias?: Bias;
    search?: string;
    clusterId?: string;
    region?: string;
    highFactualityOnly?: boolean;
    limit?: number;
    offset?: number;
    deduplicateClusters?: boolean;
  }): Promise<ArticleListResult> {
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    let items = Array.from(this.articles.values());

    if (params.status && params.status !== "all") {
      items = items.filter((a) => a.status === params.status);
    }
    if (params.authorId) {
      items = items.filter((a) => a.authorId === params.authorId);
    }
    if (params.publisherId) {
      items = items.filter((a) => a.publisherId === params.publisherId);
    }
    if (params.categoryId) {
      // Allow matching by category ID or slug
      const catBySlug = Array.from(this.categories.values()).find((c) => c.slug === params.categoryId);
      const targetId = catBySlug ? catBySlug.id : params.categoryId;
      items = items.filter((a) => (this.articleCategories.get(a.id) || []).includes(targetId));
    }
    if (params.clusterId) {
      items = items.filter((a) => a.clusterId === params.clusterId);
    }
    if (params.region && params.region.toUpperCase() !== "ALL") {
      const targetReg = params.region.toUpperCase();
      items = items.filter((a) => {
        const pub = this.publishers.get(a.publisherId);
        return normalizeRegionCode(pub?.country, pub?.name) === targetReg;
      });
    }
    if (params.highFactualityOnly) {
      items = items.filter((a) => {
        const pub = this.publishers.get(a.publisherId);
        return isHighFactuality(pub?.factualityRating);
      });
    }
    if (params.search) {
      const q = params.search.toLowerCase().trim();
      items = items.filter((a) => {
        const pubName = this.publishers.get(a.publisherId)?.name?.toLowerCase() || "";
        return (
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          pubName.includes(q)
        );
      });
    }

    // Sort newest first by real publishedAt / createdAt
    items.sort((a, b) => {
      const ta = parseDateSafe(a.publishedAt || a.createdAt)?.getTime() || 0;
      const tb = parseDateSafe(b.publishedAt || b.createdAt)?.getTime() || 0;
      return tb - ta;
    });

    // Deduplicate clusters for public front-page feed unless querying specific cluster/author/publisher/all-statuses
    const shouldDedupe =
      params.deduplicateClusters ??
      (!params.clusterId && !params.authorId && !params.publisherId && params.status !== "all");

    if (shouldDedupe) {
      const seenClusters = new Set<string>();
      const deduped: Article[] = [];
      for (const item of items) {
        if (item.clusterId) {
          if (seenClusters.has(item.clusterId)) continue;
          seenClusters.add(item.clusterId);
        }
        deduped.push(item);
      }
      items = deduped;
    }

    // Compute accurate bias counts BEFORE applying single-bias filter? Or on the filtered set:
    const biasCountsBeforeBiasFilter = {
      left: items.filter((a) => a.bias === "left").length,
      center: items.filter((a) => a.bias === "center").length,
      right: items.filter((a) => a.bias === "right").length,
      total: items.length,
    };

    if (params.bias) {
      items = items.filter((a) => a.bias === params.bias);
    }

    const total = items.length;
    const offset = params.offset || 0;
    const limit = params.limit || 20;
    const page = items.slice(offset, offset + limit);
    const enriched = await Promise.all(page.map((a) => this.enrichArticle(a, allPublished)));

    return {
      articles: enriched,
      total,
      biasCounts: biasCountsBeforeBiasFilter,
    };
  }

  async createArticle(insertArticle: InsertArticle, categoryIds: string[], tagIds: string[]): Promise<Article> {
    const id = insertArticle.id || randomUUID();
    const publishedDate = parseDateSafe(insertArticle.publishedAt);
    const article: Article = {
      id,
      publisherId: insertArticle.publisherId,
      authorId: insertArticle.authorId,
      title: insertArticle.title,
      slug: insertArticle.slug,
      excerpt: insertArticle.excerpt,
      bodyHtml: insertArticle.bodyHtml,
      heroImageUrl: insertArticle.heroImageUrl || null,
      heroImageCaption: insertArticle.heroImageCaption || null,
      heroImageCredit: insertArticle.heroImageCredit || null,
      sourceUrl: insertArticle.sourceUrl || null,
      fullContent: insertArticle.fullContent || null,
      status: insertArticle.status || "draft",
      bias: insertArticle.bias,
      clusterId: insertArticle.clusterId || null,
      importanceScore: insertArticle.importanceScore ?? 0,
      biasHistory: insertArticle.biasHistory || [],
      aiInsights: insertArticle.aiInsights || [],
      verificationChecklist: insertArticle.verificationChecklist || null,
      reviewNotes: insertArticle.reviewNotes || null,
      reviewedBy: insertArticle.reviewedBy || null,
      reviewedAt: parseDateSafe(insertArticle.reviewedAt),
      corrections: insertArticle.corrections || [],
      publishedAt: publishedDate,
      fetchedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.articles.set(id, article);
    this.articleCategories.set(id, categoryIds);
    this.articleTags.set(id, tagIds);
    this.schedulePersist();
    return article;
  }

  async updateArticle(id: string, data: Partial<Article>, categoryIds?: string[], tagIds?: string[]): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = { ...existing, ...data, updatedAt: new Date() };
    this.articles.set(id, updated);
    if (categoryIds !== undefined) this.articleCategories.set(id, categoryIds);
    if (tagIds !== undefined) this.articleTags.set(id, tagIds);
    this.schedulePersist();
    return updated;
  }

  async reassignArticleCluster(id: string, clusterId: string | null): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = { ...existing, clusterId, updatedAt: new Date() };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async deleteArticle(id: string): Promise<void> {
    this.articles.delete(id);
    this.articleCategories.delete(id);
    this.articleTags.delete(id);
    this.articleViews.delete(id);
    this.schedulePersist();
  }

  async publishArticle(id: string, preservePublishedAt: boolean = false): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = {
      ...existing,
      status: "published",
      publishedAt: preservePublishedAt && existing.publishedAt ? existing.publishedAt : existing.publishedAt || new Date(),
      updatedAt: new Date(),
    };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async submitForReview(id: string, checklist: VerificationChecklist): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = {
      ...existing,
      status: "review",
      verificationChecklist: checklist,
      reviewNotes: null,
      updatedAt: new Date(),
    };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async approveArticle(id: string, reviewerName: string): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = {
      ...existing,
      status: "published",
      reviewedBy: reviewerName,
      reviewedAt: new Date(),
      reviewNotes: null,
      publishedAt: existing.publishedAt || new Date(),
      updatedAt: new Date(),
    };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async requestRevision(id: string, reviewerName: string, notes: string): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const updated: Article = {
      ...existing,
      status: "draft",
      reviewedBy: reviewerName,
      reviewedAt: new Date(),
      reviewNotes: notes,
      updatedAt: new Date(),
    };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async addCorrection(id: string, note: string, correctedBy: string): Promise<Article> {
    const existing = this.articles.get(id);
    if (!existing) throw new Error("Article not found");
    const nextCorrection: ArticleCorrection = {
      id: randomUUID(),
      note: note.trim(),
      correctedBy,
      correctedAt: new Date().toISOString(),
    };
    const corrections = [nextCorrection, ...((existing.corrections as ArticleCorrection[]) || [])];
    const updated: Article = {
      ...existing,
      corrections,
      updatedAt: new Date(),
    };
    this.articles.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async createArticleReport(data: {
    articleId: string;
    reporterId: string | null;
    reporterEmail: string | null;
    reportType: ArticleReportType;
    details: string;
  }): Promise<ArticleReport> {
    const article = this.articles.get(data.articleId);
    const report: ArticleReport = {
      id: randomUUID(),
      articleId: data.articleId,
      articleTitle: article?.title,
      reporterId: data.reporterId,
      reporterEmail: data.reporterEmail,
      reportType: data.reportType,
      details: data.details,
      status: "open",
      resolutionNote: null,
      createdAt: new Date(),
      resolvedAt: null,
    };
    this.articleReportsStore.set(report.id, report);
    this.schedulePersist();
    return report;
  }

  async listArticleReports(): Promise<ArticleReport[]> {
    return Array.from(this.articleReportsStore.values())
      .map((r) => ({ ...r, articleTitle: this.articles.get(r.articleId)?.title || r.articleTitle || "Deleted article" }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async updateArticleReport(
    id: string,
    data: { status: ArticleReportStatus; resolutionNote?: string | null }
  ): Promise<ArticleReport> {
    const existing = this.articleReportsStore.get(id);
    if (!existing) throw new Error("Report not found");
    const updated: ArticleReport = {
      ...existing,
      status: data.status,
      resolutionNote: data.resolutionNote ?? existing.resolutionNote,
      resolvedAt: data.status === "resolved" || data.status === "dismissed" ? new Date() : existing.resolvedAt,
    };
    this.articleReportsStore.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async trackArticleView(insertView: InsertArticleView): Promise<ArticleView> {
    const view: ArticleView = {
      id: randomUUID(),
      articleId: insertView.articleId,
      viewerId: insertView.viewerId || null,
      viewedAt: new Date(),
      referrer: insertView.referrer || null,
      metadata: insertView.metadata || null,
    };
    const existing = this.articleViews.get(insertView.articleId) || [];
    existing.push(view);
    this.articleViews.set(insertView.articleId, existing);
    return view;
  }

  async getArticleViews(articleId: string): Promise<number> {
    return (this.articleViews.get(articleId) || []).length;
  }

  async isBookmarked(userId: string, articleId: string): Promise<boolean> {
    return this.bookmarks.get(userId)?.has(articleId) || false;
  }

  async addBookmark(insertBookmark: InsertBookmark): Promise<Bookmark> {
    if (!this.bookmarks.has(insertBookmark.userId)) {
      this.bookmarks.set(insertBookmark.userId, new Set());
    }
    this.bookmarks.get(insertBookmark.userId)!.add(insertBookmark.articleId);
    this.schedulePersist();
    return { ...insertBookmark, createdAt: new Date() };
  }

  async removeBookmark(userId: string, articleId: string): Promise<void> {
    this.bookmarks.get(userId)?.delete(articleId);
    this.schedulePersist();
  }

  async getUserBookmarks(userId: string): Promise<ArticleWithDetails[]> {
    const ids = Array.from(this.bookmarks.get(userId) || []);
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    const results: ArticleWithDetails[] = [];
    for (const id of ids) {
      const a = this.articles.get(id);
      if (a) results.push(await this.enrichArticle(a, allPublished));
    }
    return results;
  }

  async createSession(insertSession: InsertSession): Promise<Session> {
    const id = randomUUID();
    const session: Session = {
      id,
      userId: insertSession.userId,
      refreshTokenHash: insertSession.refreshTokenHash,
      expiresAt: insertSession.expiresAt,
      userAgent: insertSession.userAgent || null,
      ipAddress: insertSession.ipAddress || null,
      createdAt: new Date(),
    };
    this.sessions.set(id, session);
    this.schedulePersist();
    return session;
  }

  async getSession(id: string): Promise<Session | undefined> {
    return this.sessions.get(id);
  }

  async deleteSession(id: string): Promise<void> {
    this.sessions.delete(id);
    this.schedulePersist();
  }

  async deleteUserSessions(userId: string): Promise<void> {
    for (const [id, s] of Array.from(this.sessions.entries())) {
      if (s.userId === userId) this.sessions.delete(id);
    }
    this.schedulePersist();
  }

  async updateArticleContent(id: string, bodyHtml: string): Promise<void> {
    const existing = this.articles.get(id);
    if (existing) {
      this.articles.set(id, { ...existing, fullContent: bodyHtml, updatedAt: new Date() });
      this.schedulePersist();
    }
  }

  async getTrendingArticles(limit: number = 10): Promise<ArticleWithDetails[]> {
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    // Deduplicate clusters and score by (sourceCount * 25 + views + shares * 5)
    const seenClusters = new Set<string>();
    const candidates: Array<{ article: Article; score: number }> = [];
    for (const art of allPublished) {
      if (art.clusterId) {
        if (seenClusters.has(art.clusterId)) continue;
        seenClusters.add(art.clusterId);
      }
      const views = (this.articleViews.get(art.id) || []).length;
      const shares = this.shareEventsStore.filter((s) => s.articleId === art.id).length;
      const clusterSize = this.getClusterSourcesFor(art, allPublished).length;
      candidates.push({ article: art, score: clusterSize * 25 + views + shares * 5 });
    }
    candidates.sort((a, b) => b.score - a.score);
    return Promise.all(candidates.slice(0, limit).map((c) => this.enrichArticle(c.article, allPublished)));
  }

  async getBlindspotArticles(): Promise<{ missedByLeft: BlindspotStory[]; missedByRight: BlindspotStory[] }> {
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    const seenClusters = new Set<string>();
    const missedByLeft: BlindspotStory[] = [];
    const missedByRight: BlindspotStory[] = [];

    // First pass: true multi-source clusters (>= 2 sources)
    for (const art of allPublished) {
      const clusterKey = art.clusterId || art.id;
      if (seenClusters.has(clusterKey)) continue;
      seenClusters.add(clusterKey);

      const sources = this.getClusterSourcesFor(art, allPublished);
      const summary = computeClusterBias(sources.map((s) => ({ bias: s.bias })));
      const side = detectClusterBlindspot(summary, 2);
      if (side === "missed_by_left") {
        const enriched = await this.enrichArticle(art, allPublished);
        missedByLeft.push({ ...enriched, clusterBias: summary, blindspotSide: "missed_by_left" });
      } else if (side === "missed_by_right") {
        const enriched = await this.enrichArticle(art, allPublished);
        missedByRight.push({ ...enriched, clusterBias: summary, blindspotSide: "missed_by_right" });
      }
    }

    // Sort by source density descending
    missedByLeft.sort((a, b) => (b.clusterBias.total || 0) - (a.clusterBias.total || 0));
    missedByRight.sort((a, b) => (b.clusterBias.total || 0) - (a.clusterBias.total || 0));

    return {
      missedByLeft: missedByLeft.slice(0, 12),
      missedByRight: missedByRight.slice(0, 12),
    };
  }

  async trackReadingHistory(userId: string, articleId: string): Promise<ReadingHistoryEntry> {
    // Avoid spamming duplicate entry within last 10 minutes
    const recent = this.readingHistoryStore.find(
      (h) => h.userId === userId && h.articleId === articleId && Date.now() - new Date(h.readAt).getTime() < 10 * 60 * 1000
    );
    if (recent) return recent;

    const entry: ReadingHistoryEntry = {
      id: randomUUID(),
      userId,
      articleId,
      readAt: new Date(),
      readDurationSec: null,
    };
    this.readingHistoryStore.push(entry);
    this.schedulePersist();
    return entry;
  }

  async getReadingHistory(userId: string, limit: number = 30): Promise<(ReadingHistoryEntry & { article: ArticleWithDetails })[]> {
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    const entries = this.readingHistoryStore
      .filter((h) => h.userId === userId)
      .sort((a, b) => new Date(b.readAt).getTime() - new Date(a.readAt).getTime())
      .slice(0, limit);

    const out: (ReadingHistoryEntry & { article: ArticleWithDetails })[] = [];
    for (const h of entries) {
      const a = this.articles.get(h.articleId);
      if (a) {
        out.push({ ...h, article: await this.enrichArticle(a, allPublished) });
      }
    }
    return out;
  }

  async getMyNewsBias(userId: string): Promise<MyBiasStats> {
    const entries = this.readingHistoryStore.filter((h) => h.userId === userId);
    const readArticles = entries.map((h) => this.articles.get(h.articleId)).filter(Boolean) as Article[];

    const totalRead = readArticles.length;
    const leftCount = readArticles.filter((a) => a.bias === "left").length;
    const centerCount = readArticles.filter((a) => a.bias === "center").length;
    const rightCount = readArticles.filter((a) => a.bias === "right").length;

    const pubMap = new Map<string, { name: string; count: number; bias: string | null }>();
    for (const a of readArticles) {
      const pub = this.publishers.get(a.publisherId);
      const name = pub?.name || "Unknown";
      const prev = pubMap.get(a.publisherId) || { name, count: 0, bias: a.bias };
      prev.count++;
      pubMap.set(a.publisherId, prev);
    }

    const topPublishers = Array.from(pubMap.values()).sort((a, b) => b.count - a.count).slice(0, 6);

    let blindspotBias: string | null = null;
    if (totalRead > 0) {
      const counts = [
        { bias: "left", count: leftCount },
        { bias: "center", count: centerCount },
        { bias: "right", count: rightCount },
      ].sort((a, b) => a.count - b.count);
      blindspotBias = counts[0].bias;
    }

    return {
      totalRead,
      leftCount,
      centerCount,
      rightCount,
      leftPercent: totalRead ? Math.round((leftCount / totalRead) * 100) : 0,
      centerPercent: totalRead ? Math.round((centerCount / totalRead) * 100) : 0,
      rightPercent: totalRead ? Math.round((rightCount / totalRead) * 100) : 0,
      topPublishers,
      blindspotBias,
    };
  }

  async getUserPreferences(userId: string): Promise<UserPreference | undefined> {
    return this.userPreferencesStore.get(userId);
  }

  async updateUserPreferences(userId: string, data: Partial<UserPreference>): Promise<UserPreference> {
    const existing = this.userPreferencesStore.get(userId) || {
      userId,
      followedTopics: [],
      followedCategories: [],
      preferredBias: [],
      mutedPublishers: [],
      followedPublishers: [],
      readerFontSize: "medium",
      updatedAt: new Date(),
    };
    const updated: UserPreference = { ...existing, ...data, userId, updatedAt: new Date() };
    this.userPreferencesStore.set(userId, updated);
    this.schedulePersist();
    return updated;
  }

  async trackShare(articleId: string, userId: string | null, platform: string): Promise<ShareEvent> {
    const event: ShareEvent = {
      id: randomUUID(),
      articleId,
      userId,
      platform,
      sharedAt: new Date(),
    };
    this.shareEventsStore.push(event);
    this.schedulePersist();
    return event;
  }

  async getArticleShareCount(articleId: string): Promise<number> {
    return this.shareEventsStore.filter((s) => s.articleId === articleId).length;
  }

  async getForYouArticles(userId: string, limit: number = 24): Promise<ArticleWithDetails[]> {
    const prefs = this.userPreferencesStore.get(userId);
    const allPublished = Array.from(this.articles.values()).filter((a) => a.status === "published");
    const mutedSet = new Set(prefs?.mutedPublishers || []);
    const followedPubs = new Set(prefs?.followedPublishers || []);
    const followedCats = new Set(prefs?.followedCategories || []);
    const followedTopics = (prefs?.followedTopics || []).map((t) => t.toLowerCase());
    const preferredBias = new Set(prefs?.preferredBias || []);

    const seenClusters = new Set<string>();
    const scored: Array<{ article: Article; score: number }> = [];

    for (const art of allPublished) {
      if (mutedSet.has(art.publisherId)) continue;
      if (art.clusterId) {
        if (seenClusters.has(art.clusterId)) continue;
        seenClusters.add(art.clusterId);
      }

      let score = 10;
      const artCats = this.articleCategories.get(art.id) || [];
      if (followedCats.size > 0 && artCats.some((cid) => followedCats.has(cid))) score += 35;
      if (followedPubs.has(art.publisherId)) score += 30;
      if (preferredBias.size > 0 && preferredBias.has(art.bias)) score += 20;

      const text = `${art.title} ${art.excerpt}`.toLowerCase();
      for (const topic of followedTopics) {
        if (topic && text.includes(topic)) score += 25;
      }

      // Bonus for multi-source stories & recency
      const clusterSize = this.getClusterSourcesFor(art, allPublished).length;
      score += Math.min(20, clusterSize * 4);
      const ageHours = (Date.now() - (parseDateSafe(art.publishedAt || art.createdAt)?.getTime() || 0)) / 36e5;
      score += Math.max(0, 15 - ageHours / 12);

      scored.push({ article: art, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return Promise.all(scored.slice(0, limit).map((s) => this.enrichArticle(s.article, allPublished)));
  }

  async getAdminStats(): Promise<AdminStats> {
    const allArticles = Array.from(this.articles.values());
    const published = allArticles.filter((a) => a.status === "published");
    const cats = Array.from(this.categories.values());

    const categoryBreakdown = cats.map((c) => ({
      name: c.name,
      count: published.filter((a) => (this.articleCategories.get(a.id) || []).includes(c.id)).length,
    }));

    const topViewedArticles = published
      .map((a) => ({
        id: a.id,
        title: a.title,
        views: (this.articleViews.get(a.id) || []).length,
        bias: a.bias,
        publisherName: this.publishers.get(a.publisherId)?.name || "Wire",
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);

    const openReportsCount = Array.from(this.articleReportsStore.values()).filter((r) => r.status === "open").length;

    return {
      totalArticles: allArticles.length,
      publishedArticles: published.length,
      reviewQueueCount: allArticles.filter((a) => a.status === "review").length,
      draftArticles: allArticles.filter((a) => a.status === "draft").length,
      archivedArticles: allArticles.filter((a) => a.status === "archived").length,
      totalPublishers: this.publishers.size,
      totalUsers: this.users.size,
      openReportsCount,
      biasBreakdown: {
        left: published.filter((a) => a.bias === "left").length,
        center: published.filter((a) => a.bias === "center").length,
        right: published.filter((a) => a.bias === "right").length,
      },
      categoryBreakdown,
      topViewedArticles,
    };
  }

  async getSystemSettings(): Promise<SystemSettings> {
    return this.systemSettingsStore;
  }

  async updateSystemSettings(data: Partial<SystemSettings>): Promise<SystemSettings> {
    this.systemSettingsStore = { ...this.systemSettingsStore, ...data, updatedAt: new Date() };
    this.schedulePersist();
    return this.systemSettingsStore;
  }

  async resetFetchQueue(): Promise<void> {
    this.fetchQueueStore.clear();
  }

  // --- Research Dossiers ---

  async listUserDossiers(userId: string): Promise<ResearchDossier[]> {
    return Array.from(this.dossiersStore.values())
      .filter((d) => d.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async getDossier(id: string): Promise<ResearchDossier | undefined> {
    return this.dossiersStore.get(id);
  }

  async createDossier(
    userId: string,
    data: { title: string; description: string; tags: string[] }
  ): Promise<ResearchDossier> {
    const now = new Date();
    const dossier: ResearchDossier = {
      id: randomUUID(),
      userId,
      title: data.title.trim(),
      description: data.description.trim(),
      tags: data.tags.map((t) => t.trim()).filter(Boolean),
      items: [],
      createdAt: now,
      updatedAt: now,
    };
    this.dossiersStore.set(dossier.id, dossier);
    this.schedulePersist();
    return dossier;
  }

  async updateDossier(
    id: string,
    userId: string,
    data: Partial<{ title: string; description: string; tags: string[] }>
  ): Promise<ResearchDossier> {
    const existing = this.dossiersStore.get(id);
    if (!existing || existing.userId !== userId) throw new Error("Dossier not found");
    const updated: ResearchDossier = {
      ...existing,
      title: data.title !== undefined ? data.title.trim() : existing.title,
      description: data.description !== undefined ? data.description.trim() : existing.description,
      tags: data.tags !== undefined ? data.tags : existing.tags,
      updatedAt: new Date(),
    };
    this.dossiersStore.set(id, updated);
    this.schedulePersist();
    return updated;
  }

  async deleteDossier(id: string, userId: string): Promise<void> {
    const existing = this.dossiersStore.get(id);
    if (!existing || existing.userId !== userId) throw new Error("Dossier not found");
    this.dossiersStore.delete(id);
    this.schedulePersist();
  }

  async pinArticleToDossier(
    dossierId: string,
    userId: string,
    articleId: string,
    note: string
  ): Promise<ResearchDossier> {
    const existing = this.dossiersStore.get(dossierId);
    if (!existing || existing.userId !== userId) throw new Error("Dossier not found");
    const filtered = existing.items.filter((i) => i.articleId !== articleId);
    const updated: ResearchDossier = {
      ...existing,
      items: [{ articleId, note: note.trim(), addedAt: new Date().toISOString() }, ...filtered],
      updatedAt: new Date(),
    };
    this.dossiersStore.set(dossierId, updated);
    this.schedulePersist();
    return updated;
  }

  async removeArticleFromDossier(
    dossierId: string,
    userId: string,
    articleId: string
  ): Promise<ResearchDossier> {
    const existing = this.dossiersStore.get(dossierId);
    if (!existing || existing.userId !== userId) throw new Error("Dossier not found");
    const updated: ResearchDossier = {
      ...existing,
      items: existing.items.filter((i) => i.articleId !== articleId),
      updatedAt: new Date(),
    };
    this.dossiersStore.set(dossierId, updated);
    this.schedulePersist();
    return updated;
  }

  // --- Article Highlights ---

  async listUserHighlights(userId: string, articleId?: string): Promise<ArticleHighlight[]> {
    return Array.from(this.highlightsStore.values())
      .filter((h) => h.userId === userId && (!articleId || h.articleId === articleId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async createHighlight(
    userId: string,
    data: Omit<ArticleHighlight, "id" | "userId" | "createdAt">
  ): Promise<ArticleHighlight> {
    const highlight: ArticleHighlight = {
      ...data,
      id: randomUUID(),
      userId,
      createdAt: new Date(),
    };
    this.highlightsStore.set(highlight.id, highlight);
    this.schedulePersist();
    return highlight;
  }

  async deleteHighlight(id: string, userId: string): Promise<void> {
    const existing = this.highlightsStore.get(id);
    if (!existing || existing.userId !== userId) throw new Error("Highlight not found");
    this.highlightsStore.delete(id);
    this.schedulePersist();
  }

  // --- Narrative Monitors ---

  async listUserMonitors(userId: string): Promise<TopicMonitor[]> {
    return Array.from(this.monitorsStore.values())
      .filter((m) => m.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getMonitor(id: string): Promise<TopicMonitor | undefined> {
    return this.monitorsStore.get(id);
  }

  async createMonitor(
    userId: string,
    data: { name: string; keywords: string; minFactuality: "all" | "high_only" }
  ): Promise<TopicMonitor> {
    const now = new Date();
    const monitor: TopicMonitor = {
      id: randomUUID(),
      userId,
      name: data.name.trim(),
      keywords: data.keywords.trim(),
      minFactuality: data.minFactuality,
      createdAt: now,
      updatedAt: now,
    };
    this.monitorsStore.set(monitor.id, monitor);
    this.schedulePersist();
    return monitor;
  }

  async deleteMonitor(id: string, userId: string): Promise<void> {
    const existing = this.monitorsStore.get(id);
    if (!existing || existing.userId !== userId) throw new Error("Monitor not found");
    this.monitorsStore.delete(id);
    this.schedulePersist();
  }

  // --- Membership Usage Ledger ---

  private ensureUsageRecord(userId: string): UserUsageRecord {
    const month = currentMonthKey();
    const user = this.users.get(userId);
    const defaultTier: PlanTierId =
      user?.role === "admin" || user?.role === "editor" ? "newsroom" : "free";
    let rec = this.usageStore.get(userId);
    if (!rec) {
      rec = {
        userId,
        planTier: defaultTier,
        monthKey: month,
        exportsThisMonth: 0,
        customFeedsCount: 0,
        updatedAt: new Date(),
      };
      this.usageStore.set(userId, rec);
    } else if (rec.monthKey !== month) {
      rec = {
        ...rec,
        monthKey: month,
        exportsThisMonth: 0,
        updatedAt: new Date(),
      };
      this.usageStore.set(userId, rec);
    }
    return rec;
  }

  async getUserUsage(userId: string): Promise<UsageSnapshot> {
    const rec = this.ensureUsageRecord(userId);
    const dossiersCount = Array.from(this.dossiersStore.values()).filter((d) => d.userId === userId).length;
    const monitorsCount = Array.from(this.monitorsStore.values()).filter((m) => m.userId === userId).length;
    const highlightsCount = Array.from(this.highlightsStore.values()).filter((h) => h.userId === userId).length;
    return {
      tier: rec.planTier,
      monthKey: rec.monthKey,
      dossiersCount,
      monitorsCount,
      highlightsCount,
      exportsThisMonth: rec.exportsThisMonth,
      customFeedsCount: rec.customFeedsCount,
    };
  }

  async setUserPlanTier(userId: string, tier: PlanTierId): Promise<UsageSnapshot> {
    const rec = this.ensureUsageRecord(userId);
    this.usageStore.set(userId, { ...rec, planTier: tier, updatedAt: new Date() });
    this.schedulePersist();
    return this.getUserUsage(userId);
  }

  async incrementExportCount(userId: string): Promise<UsageSnapshot> {
    const rec = this.ensureUsageRecord(userId);
    this.usageStore.set(userId, {
      ...rec,
      exportsThisMonth: rec.exportsThisMonth + 1,
      updatedAt: new Date(),
    });
    this.schedulePersist();
    return this.getUserUsage(userId);
  }

  async incrementCustomFeedCount(userId: string): Promise<UsageSnapshot> {
    const rec = this.ensureUsageRecord(userId);
    this.usageStore.set(userId, {
      ...rec,
      customFeedsCount: rec.customFeedsCount + 1,
      updatedAt: new Date(),
    });
    this.schedulePersist();
    return this.getUserUsage(userId);
  }

  // --- Data Sovereignty (GDPR Export & Delete) ---

  async exportAllUserData(userId: string): Promise<Record<string, any>> {
    const user = this.users.get(userId);
    if (!user) throw new Error("User not found");
    const { passwordHash: _, ...safeUser } = user;
    const profile = this.userProfiles.get(userId) || null;
    const preferences = this.userPreferencesStore.get(userId) || null;
    const bookmarks = await this.getUserBookmarks(userId);
    const history = await this.getReadingHistory(userId, 200);
    const biasSummary = await this.getMyNewsBias(userId);
    const dossiers = await this.listUserDossiers(userId);
    const highlights = await this.listUserHighlights(userId);
    const monitors = await this.listUserMonitors(userId);
    const usage = await this.getUserUsage(userId);

    return {
      exportedAt: new Date().toISOString(),
      platform: "Le Témoin — Independent Press & Narrative Intelligence",
      account: safeUser,
      profile,
      usage,
      preferences,
      mediaDietSummary: biasSummary,
      bookmarks: bookmarks.map((b) => ({ id: b.id, title: b.title, publisher: b.publisher?.name, url: b.sourceUrl })),
      readingHistory: history.map((h) => ({ articleId: h.articleId, title: h.article.title, readAt: h.readAt })),
      researchDossiers: dossiers,
      highlights,
      narrativeMonitors: monitors,
    };
  }

  async deleteUserAndData(userId: string): Promise<void> {
    this.users.delete(userId);
    this.userProfiles.delete(userId);
    this.bookmarks.delete(userId);
    this.userPreferencesStore.delete(userId);
    this.usageStore.delete(userId);
    await this.deleteUserSessions(userId);
    this.readingHistoryStore = this.readingHistoryStore.filter((h) => h.userId !== userId);
    for (const [id, d] of Array.from(this.dossiersStore.entries())) {
      if (d.userId === userId) this.dossiersStore.delete(id);
    }
    for (const [id, h] of Array.from(this.highlightsStore.entries())) {
      if (h.userId === userId) this.highlightsStore.delete(id);
    }
    for (const [id, m] of Array.from(this.monitorsStore.entries())) {
      if (m.userId === userId) this.monitorsStore.delete(id);
    }
    this.schedulePersist();
  }
}

// DbStorage retained for PostgreSQL deployments (DATABASE_URL configured) with fixed categoryId & trust methods
export class DbStorage implements IStorage {
  private reportsFallback: Map<string, ArticleReport> = new Map();

  async getUser(id: string) { const [u] = await db.select().from(users).where(eq(users.id, id)); return u; }
  async getUserByEmail(email: string) { const [u] = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())); return u; }
  async listUsers(): Promise<UserWithProfile[]> {
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    const profiles = await db.select().from(userProfiles);
    const pMap = new Map(profiles.map((p) => [p.userId, p]));
    return allUsers.map(({ passwordHash: _, ...safe }) => ({ ...safe, profile: pMap.get(safe.id) || null }));
  }
  async createUser(insertUser: InsertUser, insertProfile: InsertUserProfile) {
    const [user] = await db.insert(users).values({ ...insertUser, email: insertUser.email.toLowerCase().trim(), role: insertUser.role || "reader", id: randomUUID() }).returning();
    const [profile] = await db.insert(userProfiles).values({ ...insertProfile, userId: user.id }).returning();
    return { user, profile };
  }
  async updateUser(id: string, data: Partial<User>) { const [u] = await db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning(); return u; }
  async getUserProfile(userId: string) { const [p] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)); return p; }
  async updateUserProfile(userId: string, data: Partial<UserProfile>) { const [p] = await db.update(userProfiles).set({ ...data, updatedAt: new Date() }).where(eq(userProfiles.userId, userId)).returning(); return p; }
  async getPublisher(id: string) { const [p] = await db.select().from(publishers).where(eq(publishers.id, id)); return p; }
  async getPublisherBySlug(slug: string) { const [p] = await db.select().from(publishers).where(eq(publishers.slug, slug)); return p; }
  async listPublishers() { return db.select().from(publishers).orderBy(publishers.name); }
  async createPublisher(p: InsertPublisher) { const [created] = await db.insert(publishers).values({ ...p, name: normalizePublisherName(p.name), id: p.id || randomUUID() } as any).returning(); return created; }
  async updatePublisher(id: string, data: Partial<Publisher>) { const [u] = await db.update(publishers).set({ ...data, updatedAt: new Date() }).where(eq(publishers.id, id)).returning(); return u; }
  async deletePublisher(id: string) { await db.delete(publishers).where(eq(publishers.id, id)); }
  async getCategory(id: string) { const [c] = await db.select().from(categories).where(eq(categories.id, id)); return c; }
  async getCategoryBySlug(slug: string) { const [c] = await db.select().from(categories).where(eq(categories.slug, slug)); return c; }
  async listCategories() { return db.select().from(categories); }
  async createCategory(c: InsertCategory) { const [created] = await db.insert(categories).values({ ...c, id: randomUUID() }).returning(); return created; }
  async updateCategory(id: string, data: Partial<Category>) { const [u] = await db.update(categories).set(data).where(eq(categories.id, id)).returning(); return u; }
  async deleteCategory(id: string) { await db.delete(categories).where(eq(categories.id, id)); }
  async getTag(id: string) { const [t] = await db.select().from(tags).where(eq(tags.id, id)); return t; }
  async getTagBySlug(slug: string) { const [t] = await db.select().from(tags).where(eq(tags.slug, slug)); return t; }
  async listTags() { return db.select().from(tags); }
  async createTag(t: InsertTag) { const [created] = await db.insert(tags).values({ ...t, id: randomUUID() }).returning(); return created; }

  private async enrichArticle(article: Article): Promise<ArticleWithDetails> {
    const [pub] = await db.select().from(publishers).where(eq(publishers.id, article.publisherId));
    const [author] = await db.select().from(userProfiles).where(eq(userProfiles.userId, article.authorId));
    const cats = await db.select({ cat: categories }).from(articleCategories).innerJoin(categories, eq(articleCategories.categoryId, categories.id)).where(eq(articleCategories.articleId, article.id));
    const tgs = await db.select({ tag: tags }).from(articleTags).innerJoin(tags, eq(articleTags.tagId, tags.id)).where(eq(articleTags.articleId, article.id));
    const [vRes] = await db.select({ count: sql<number>`count(*)` }).from(articleViews).where(eq(articleViews.articleId, article.id));
    const [sRes] = await db.select({ count: sql<number>`count(*)` }).from(shareEvents).where(eq(shareEvents.articleId, article.id));

    let clusterList: Article[] = [article];
    if (article.clusterId) {
      const sameCluster = await db.select().from(articles).where(and(eq(articles.clusterId, article.clusterId), eq(articles.status, "published")));
      const seenPub = new Set<string>();
      clusterList = sameCluster.filter((c) => {
        if (seenPub.has(c.publisherId)) return false;
        seenPub.add(c.publisherId);
        return true;
      });
    }
    const clusterBias = computeClusterBias(clusterList.map((s) => ({ bias: s.bias })));

    return {
      ...article,
      publisher: pub,
      author,
      categories: cats.map((c) => c.cat),
      tags: tgs.map((t) => t.tag),
      viewCount: Number(vRes?.count || 0),
      shareCount: Number(sRes?.count || 0),
      sourceCount: clusterBias.total,
      clusterBias,
      isOriginal: pub?.slug === "le-temoin",
    };
  }

  async getArticle(id: string) { const [a] = await db.select().from(articles).where(eq(articles.id, id)); return a ? this.enrichArticle(a) : undefined; }
  async getArticleBySlug(slug: string) { const [a] = await db.select().from(articles).where(eq(articles.slug, slug)); return a ? this.enrichArticle(a) : undefined; }
  async getRelatedArticles(id: string) {
    const [art] = await db.select().from(articles).where(eq(articles.id, id));
    if (!art?.clusterId) return [];
    const rel = await db.select().from(articles).where(and(eq(articles.clusterId, art.clusterId), eq(articles.status, "published")));
    return Promise.all(rel.filter((r) => r.id !== id).map((a) => this.enrichArticle(a)));
  }
  async listAllArticlesRaw(limit: number = 5000) {
    const res = await db.select().from(articles).where(eq(articles.status, "published")).orderBy(desc(articles.publishedAt), desc(articles.createdAt)).limit(limit);
    return Promise.all(res.map((a) => this.enrichArticle(a)));
  }
  async listArticles(params: {
    status?: ArticleStatus | "all";
    authorId?: string;
    publisherId?: string;
    categoryId?: string;
    bias?: Bias;
    search?: string;
    clusterId?: string;
    limit?: number;
    offset?: number;
  }): Promise<ArticleListResult> {
    const conditions: any[] = [];
    if (params.status && params.status !== "all") conditions.push(eq(articles.status, params.status));
    if (params.authorId) conditions.push(eq(articles.authorId, params.authorId));
    if (params.publisherId) conditions.push(eq(articles.publisherId, params.publisherId));
    if (params.clusterId) conditions.push(eq(articles.clusterId, params.clusterId));
    if (params.search) conditions.push(or(like(articles.title, `%${params.search}%`), like(articles.excerpt, `%${params.search}%`)));
    if (params.categoryId) {
      const catMatches = await db.select({ articleId: articleCategories.articleId }).from(articleCategories).where(eq(articleCategories.categoryId, params.categoryId));
      const ids = catMatches.map((m) => m.articleId);
      if (ids.length === 0) return { articles: [], total: 0, biasCounts: { left: 0, center: 0, right: 0, total: 0 } };
      conditions.push(inArray(articles.id, ids));
    }
    const baseWhere = conditions.length > 0 ? and(...conditions) : undefined;
    const allMatching = await db.select({ bias: articles.bias }).from(articles).where(baseWhere);
    const biasCounts = {
      left: allMatching.filter((a) => a.bias === "left").length,
      center: allMatching.filter((a) => a.bias === "center").length,
      right: allMatching.filter((a) => a.bias === "right").length,
      total: allMatching.length,
    };
    if (params.bias) conditions.push(eq(articles.bias, params.bias));
    const finalWhere = conditions.length > 0 ? and(...conditions) : undefined;
    const [countRes] = await db.select({ count: sql<number>`count(*)` }).from(articles).where(finalWhere);
    const results = await db.select().from(articles).where(finalWhere).orderBy(desc(articles.publishedAt), desc(articles.createdAt)).limit(params.limit || 20).offset(params.offset || 0);
    return { articles: await Promise.all(results.map((a) => this.enrichArticle(a))), total: Number(countRes.count), biasCounts };
  }
  async createArticle(insertArticle: InsertArticle, categoryIds: string[], tagIds: string[]) {
    const [article] = await db.insert(articles).values({ ...insertArticle, id: insertArticle.id || randomUUID() } as any).returning();
    if (categoryIds.length > 0) await db.insert(articleCategories).values(categoryIds.map((cid) => ({ articleId: article.id, categoryId: cid })));
    if (tagIds.length > 0) await db.insert(articleTags).values(tagIds.map((tid) => ({ articleId: article.id, tagId: tid })));
    return article;
  }
  async updateArticle(id: string, data: Partial<Article>, categoryIds?: string[], tagIds?: string[]) {
    const [updated] = await db.update(articles).set({ ...data, updatedAt: new Date() } as any).where(eq(articles.id, id)).returning();
    if (categoryIds) {
      await db.delete(articleCategories).where(eq(articleCategories.articleId, id));
      if (categoryIds.length > 0) await db.insert(articleCategories).values(categoryIds.map((cid) => ({ articleId: id, categoryId: cid })));
    }
    if (tagIds) {
      await db.delete(articleTags).where(eq(articleTags.articleId, id));
      if (tagIds.length > 0) await db.insert(articleTags).values(tagIds.map((tid) => ({ articleId: id, tagId: tid })));
    }
    return updated;
  }
  async reassignArticleCluster(id: string, clusterId: string | null) {
    const [updated] = await db.update(articles).set({ clusterId, updatedAt: new Date() } as any).where(eq(articles.id, id)).returning();
    return updated;
  }
  async deleteArticle(id: string) { await db.delete(articles).where(eq(articles.id, id)); }
  async publishArticle(id: string, preservePublishedAt?: boolean) {
    const [existing] = await db.select().from(articles).where(eq(articles.id, id));
    const [pub] = await db.update(articles).set({ status: "published", publishedAt: preservePublishedAt && existing?.publishedAt ? existing.publishedAt : new Date(), updatedAt: new Date() }).where(eq(articles.id, id)).returning();
    return pub;
  }
  async submitForReview(id: string, checklist: VerificationChecklist) {
    return this.updateArticle(id, { status: "review", verificationChecklist: checklist, reviewNotes: null });
  }
  async approveArticle(id: string, reviewerName: string) {
    return this.updateArticle(id, { status: "published", reviewedBy: reviewerName, reviewedAt: new Date(), reviewNotes: null, publishedAt: new Date() });
  }
  async requestRevision(id: string, reviewerName: string, notes: string) {
    return this.updateArticle(id, { status: "draft", reviewedBy: reviewerName, reviewedAt: new Date(), reviewNotes: notes });
  }
  async addCorrection(id: string, note: string, correctedBy: string) {
    const [existing] = await db.select().from(articles).where(eq(articles.id, id));
    const list = [{ id: randomUUID(), note, correctedBy, correctedAt: new Date().toISOString() }, ...((existing?.corrections as ArticleCorrection[]) || [])];
    return this.updateArticle(id, { corrections: list });
  }
  async createArticleReport(data: { articleId: string; reporterId: string | null; reporterEmail: string | null; reportType: ArticleReportType; details: string }): Promise<ArticleReport> {
    const report: ArticleReport = { id: randomUUID(), ...data, status: "open", resolutionNote: null, createdAt: new Date(), resolvedAt: null };
    this.reportsFallback.set(report.id, report);
    return report;
  }
  async listArticleReports() { return Array.from(this.reportsFallback.values()); }
  async updateArticleReport(id: string, data: { status: ArticleReportStatus; resolutionNote?: string | null }) {
    const existing = this.reportsFallback.get(id);
    if (!existing) throw new Error("Report not found");
    const updated = { ...existing, ...data, resolvedAt: new Date() };
    this.reportsFallback.set(id, updated);
    return updated;
  }
  async trackArticleView(v: InsertArticleView) { const [view] = await db.insert(articleViews).values({ ...v, id: randomUUID() }).returning(); return view; }
  async getArticleViews(articleId: string) { const [r] = await db.select({ count: sql<number>`count(*)` }).from(articleViews).where(eq(articleViews.articleId, articleId)); return Number(r.count); }
  async isBookmarked(userId: string, articleId: string) { const [b] = await db.select().from(bookmarks).where(and(eq(bookmarks.userId, userId), eq(bookmarks.articleId, articleId))); return !!b; }
  async addBookmark(b: InsertBookmark) { const [created] = await db.insert(bookmarks).values(b).returning(); return created; }
  async removeBookmark(userId: string, articleId: string) { await db.delete(bookmarks).where(and(eq(bookmarks.userId, userId), eq(bookmarks.articleId, articleId))); }
  async getUserBookmarks(userId: string) {
    const rows = await db.select({ article: articles }).from(bookmarks).innerJoin(articles, eq(bookmarks.articleId, articles.id)).where(eq(bookmarks.userId, userId));
    return Promise.all(rows.map((r) => this.enrichArticle(r.article)));
  }
  async createSession(s: InsertSession) { const [created] = await db.insert(sessions).values({ ...s, id: randomUUID() }).returning(); return created; }
  async getSession(id: string) { const [s] = await db.select().from(sessions).where(eq(sessions.id, id)); return s; }
  async deleteSession(id: string) { await db.delete(sessions).where(eq(sessions.id, id)); }
  async deleteUserSessions(userId: string) { await db.delete(sessions).where(eq(sessions.userId, userId)); }
  async updateArticleContent(id: string, bodyHtml: string) { await db.update(articles).set({ fullContent: bodyHtml, updatedAt: new Date() }).where(eq(articles.id, id)); }
  async getTrendingArticles(limit: number) {
    const rows = await db.select({ article: articles }).from(articles).leftJoin(articleViews, eq(articles.id, articleViews.articleId)).where(eq(articles.status, "published")).groupBy(articles.id).orderBy(desc(sql`count(${articleViews.id})`)).limit(limit);
    return Promise.all(rows.map((r) => this.enrichArticle(r.article)));
  }
  async getBlindspotArticles(): Promise<{ missedByLeft: BlindspotStory[]; missedByRight: BlindspotStory[] }> {
    const all = await this.listAllArticlesRaw(500);
    const seen = new Set<string>();
    const missedByLeft: BlindspotStory[] = [];
    const missedByRight: BlindspotStory[] = [];
    for (const art of all) {
      const key = art.clusterId || art.id;
      if (seen.has(key) || !art.clusterBias) continue;
      seen.add(key);
      const side = detectClusterBlindspot(art.clusterBias, 2);
      if (side === "missed_by_left") missedByLeft.push({ ...art, clusterBias: art.clusterBias, blindspotSide: side });
      if (side === "missed_by_right") missedByRight.push({ ...art, clusterBias: art.clusterBias, blindspotSide: side });
    }
    return { missedByLeft: missedByLeft.slice(0, 12), missedByRight: missedByRight.slice(0, 12) };
  }
  async trackReadingHistory(userId: string, articleId: string) { const [e] = await db.insert(readingHistory).values({ userId, articleId }).returning(); return e; }
  async getReadingHistory(userId: string, limit: number) {
    const rows = await db.select({ history: readingHistory, article: articles }).from(readingHistory).innerJoin(articles, eq(readingHistory.articleId, articles.id)).where(eq(readingHistory.userId, userId)).orderBy(desc(readingHistory.readAt)).limit(limit);
    return Promise.all(rows.map(async (r) => ({ ...r.history, article: await this.enrichArticle(r.article) })));
  }
  async getMyNewsBias(userId: string): Promise<MyBiasStats> {
    const rows = await db.select({ bias: articles.bias, publisherId: articles.publisherId, publisherName: publishers.name }).from(readingHistory).innerJoin(articles, eq(readingHistory.articleId, articles.id)).innerJoin(publishers, eq(articles.publisherId, publishers.id)).where(eq(readingHistory.userId, userId));
    const totalRead = rows.length;
    const leftCount = rows.filter((h) => h.bias === "left").length;
    const centerCount = rows.filter((h) => h.bias === "center").length;
    const rightCount = rows.filter((h) => h.bias === "right").length;
    const pubStats = new Map<string, { name: string; count: number; bias: string | null }>();
    for (const h of rows) {
      const prev = pubStats.get(h.publisherId) || { name: h.publisherName, count: 0, bias: h.bias };
      prev.count++;
      pubStats.set(h.publisherId, prev);
    }
    const counts = [{ bias: "left", count: leftCount }, { bias: "center", count: centerCount }, { bias: "right", count: rightCount }].sort((a, b) => a.count - b.count);
    return { totalRead, leftCount, centerCount, rightCount, leftPercent: totalRead ? Math.round((leftCount / totalRead) * 100) : 0, centerPercent: totalRead ? Math.round((centerCount / totalRead) * 100) : 0, rightPercent: totalRead ? Math.round((rightCount / totalRead) * 100) : 0, topPublishers: Array.from(pubStats.values()).sort((a, b) => b.count - a.count).slice(0, 6), blindspotBias: totalRead ? counts[0].bias : null };
  }
  async getUserPreferences(userId: string) { const [p] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)); return p; }
  async updateUserPreferences(userId: string, data: Partial<UserPreference>) {
    const [u] = await db.insert(userPreferences).values({ ...data, userId } as any).onConflictDoUpdate({ target: userPreferences.userId, set: { ...data, updatedAt: new Date() } }).returning();
    return u;
  }
  async trackShare(articleId: string, userId: string | null, platform: string) { const [e] = await db.insert(shareEvents).values({ articleId, userId, platform }).returning(); return e; }
  async getArticleShareCount(articleId: string) { const [r] = await db.select({ count: sql<number>`count(*)` }).from(shareEvents).where(eq(shareEvents.articleId, articleId)); return Number(r.count); }
  async getForYouArticles(userId: string, limit: number) {
    const prefs = await this.getUserPreferences(userId);
    const all = await this.listAllArticlesRaw(200);
    const followedCats = new Set(prefs?.followedCategories || []);
    const preferredBias = new Set(prefs?.preferredBias || []);
    const muted = new Set(prefs?.mutedPublishers || []);
    return all
      .filter((a) => !muted.has(a.publisherId))
      .sort((a, b) => {
        const sa = (a.categories.some((c) => followedCats.has(c.id)) ? 30 : 0) + (preferredBias.has(a.bias) ? 20 : 0);
        const sb = (b.categories.some((c) => followedCats.has(c.id)) ? 30 : 0) + (preferredBias.has(b.bias) ? 20 : 0);
        return sb - sa;
      })
      .slice(0, limit);
  }
  async getAdminStats(): Promise<AdminStats> {
    const all = await db.select().from(articles);
    const pubs = await db.select().from(publishers);
    const usrs = await db.select().from(users);
    const published = all.filter((a) => a.status === "published");
    return {
      totalArticles: all.length,
      publishedArticles: published.length,
      reviewQueueCount: all.filter((a) => a.status === "review").length,
      draftArticles: all.filter((a) => a.status === "draft").length,
      archivedArticles: all.filter((a) => a.status === "archived").length,
      totalPublishers: pubs.length,
      totalUsers: usrs.length,
      openReportsCount: Array.from(this.reportsFallback.values()).filter((r) => r.status === "open").length,
      biasBreakdown: { left: published.filter((a) => a.bias === "left").length, center: published.filter((a) => a.bias === "center").length, right: published.filter((a) => a.bias === "right").length },
      categoryBreakdown: [],
      topViewedArticles: [],
    };
  }
  async getSystemSettings() {
    const [s] = await db.select().from(systemSettings).where(eq(systemSettings.id, "global"));
    return s || { id: "global", fetchCountry: "GLOBAL", fetchLanguage: "en", localNewsKeywords: "", activeTopics: [], useBrowserLocation: false, updatedAt: new Date() };
  }
  async updateSystemSettings(data: Partial<SystemSettings>) {
    const [u] = await db.insert(systemSettings).values({ ...data, id: "global" } as any).onConflictDoUpdate({ target: systemSettings.id, set: { ...data, updatedAt: new Date() } }).returning();
    return u;
  }
  async resetFetchQueue() { await db.delete(fetchQueue).where(eq(fetchQueue.status, "pending")); }

  // Workspace methods in DbStorage (fallback maps for Postgres environments until dedicated migrations are added)
  private dbDossiers: Map<string, ResearchDossier> = new Map();
  private dbHighlights: Map<string, ArticleHighlight> = new Map();
  private dbMonitors: Map<string, TopicMonitor> = new Map();
  private dbUsage: Map<string, UserUsageRecord> = new Map();

  async listUserDossiers(userId: string) {
    return Array.from(this.dbDossiers.values()).filter((d) => d.userId === userId);
  }
  async getDossier(id: string) { return this.dbDossiers.get(id); }
  async createDossier(userId: string, data: { title: string; description: string; tags: string[] }) {
    const now = new Date();
    const d: ResearchDossier = { id: randomUUID(), userId, ...data, items: [], createdAt: now, updatedAt: now };
    this.dbDossiers.set(d.id, d);
    return d;
  }
  async updateDossier(id: string, userId: string, data: Partial<{ title: string; description: string; tags: string[] }>) {
    const ex = this.dbDossiers.get(id);
    if (!ex || ex.userId !== userId) throw new Error("Dossier not found");
    const upd = { ...ex, ...data, updatedAt: new Date() };
    this.dbDossiers.set(id, upd);
    return upd;
  }
  async deleteDossier(id: string, userId: string) {
    const ex = this.dbDossiers.get(id);
    if (!ex || ex.userId !== userId) throw new Error("Dossier not found");
    this.dbDossiers.delete(id);
  }
  async pinArticleToDossier(dossierId: string, userId: string, articleId: string, note: string) {
    const ex = this.dbDossiers.get(dossierId);
    if (!ex || ex.userId !== userId) throw new Error("Dossier not found");
    const upd = { ...ex, items: [{ articleId, note, addedAt: new Date().toISOString() }, ...ex.items.filter((i) => i.articleId !== articleId)], updatedAt: new Date() };
    this.dbDossiers.set(dossierId, upd);
    return upd;
  }
  async removeArticleFromDossier(dossierId: string, userId: string, articleId: string) {
    const ex = this.dbDossiers.get(dossierId);
    if (!ex || ex.userId !== userId) throw new Error("Dossier not found");
    const upd = { ...ex, items: ex.items.filter((i) => i.articleId !== articleId), updatedAt: new Date() };
    this.dbDossiers.set(dossierId, upd);
    return upd;
  }
  async listUserHighlights(userId: string, articleId?: string) {
    return Array.from(this.dbHighlights.values()).filter((h) => h.userId === userId && (!articleId || h.articleId === articleId));
  }
  async createHighlight(userId: string, data: Omit<ArticleHighlight, "id" | "userId" | "createdAt">) {
    const h: ArticleHighlight = { ...data, id: randomUUID(), userId, createdAt: new Date() };
    this.dbHighlights.set(h.id, h);
    return h;
  }
  async deleteHighlight(id: string, userId: string) {
    const ex = this.dbHighlights.get(id);
    if (!ex || ex.userId !== userId) throw new Error("Highlight not found");
    this.dbHighlights.delete(id);
  }
  async listUserMonitors(userId: string) {
    return Array.from(this.dbMonitors.values()).filter((m) => m.userId === userId);
  }
  async getMonitor(id: string) { return this.dbMonitors.get(id); }
  async createMonitor(userId: string, data: { name: string; keywords: string; minFactuality: "all" | "high_only" }) {
    const now = new Date();
    const m: TopicMonitor = { id: randomUUID(), userId, ...data, createdAt: now, updatedAt: now };
    this.dbMonitors.set(m.id, m);
    return m;
  }
  async deleteMonitor(id: string, userId: string) {
    const ex = this.dbMonitors.get(id);
    if (!ex || ex.userId !== userId) throw new Error("Monitor not found");
    this.dbMonitors.delete(id);
  }
  async getUserUsage(userId: string): Promise<UsageSnapshot> {
    const rec = this.dbUsage.get(userId) || { userId, planTier: "free" as const, monthKey: currentMonthKey(), exportsThisMonth: 0, customFeedsCount: 0, updatedAt: new Date() };
    return {
      tier: rec.planTier,
      monthKey: rec.monthKey,
      dossiersCount: (await this.listUserDossiers(userId)).length,
      monitorsCount: (await this.listUserMonitors(userId)).length,
      highlightsCount: (await this.listUserHighlights(userId)).length,
      exportsThisMonth: rec.exportsThisMonth,
      customFeedsCount: rec.customFeedsCount,
    };
  }
  async setUserPlanTier(userId: string, tier: PlanTierId) {
    const cur = await this.getUserUsage(userId);
    this.dbUsage.set(userId, { userId, planTier: tier, monthKey: cur.monthKey, exportsThisMonth: cur.exportsThisMonth, customFeedsCount: cur.customFeedsCount, updatedAt: new Date() });
    return this.getUserUsage(userId);
  }
  async incrementExportCount(userId: string) {
    const cur = await this.getUserUsage(userId);
    this.dbUsage.set(userId, { userId, planTier: cur.tier, monthKey: cur.monthKey, exportsThisMonth: cur.exportsThisMonth + 1, customFeedsCount: cur.customFeedsCount, updatedAt: new Date() });
    return this.getUserUsage(userId);
  }
  async incrementCustomFeedCount(userId: string) {
    const cur = await this.getUserUsage(userId);
    this.dbUsage.set(userId, { userId, planTier: cur.tier, monthKey: cur.monthKey, exportsThisMonth: cur.exportsThisMonth, customFeedsCount: cur.customFeedsCount + 1, updatedAt: new Date() });
    return this.getUserUsage(userId);
  }
  async exportAllUserData(userId: string) {
    const u = await this.getUser(userId);
    return { exportedAt: new Date().toISOString(), account: u, dossiers: await this.listUserDossiers(userId) };
  }
  async deleteUserAndData(userId: string) {
    await db.delete(users).where(eq(users.id, userId));
  }
}

function shouldUseNeonDb(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") return false;
    return host.includes("neon.tech");
  } catch {
    return false;
  }
}

export const storage: IStorage = shouldUseNeonDb(process.env.DATABASE_URL)
  ? new DbStorage()
  : new MemStorage();

import {
  type ArticleWithDetails,
  type BlindspotStory,
  type Publisher,
  type Category,
  type Tag,
  type MyBiasStats,
  type ReadingHistoryEntry,
  type UserPreference,
  type ShareEvent,
  type SystemSettings,
  type ArticleReport,
  type AdminStats,
  type UserWithProfile,
  type VerificationChecklist,
  type ArticleReportType,
  type ArticleReportStatus,
  type ResearchDossier,
  type ArticleHighlight,
  type TopicMonitor,
} from "@shared/schema";
import type { ClusterForensicsReport, MonitorEvaluationResult } from "@shared/story-forensics";
import type {
  DailyVisualBriefing,
  EventIntelligenceReport,
  RegionBucket,
  StoryAtlasPayload,
} from "@shared/visual-intelligence";
import type { MonetizationScenarioResult } from "@shared/contextual-ads";
import type { PlanDefinition, PlanTierId, UsageSnapshot } from "@shared/plans";

const BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export interface DiscoveredSourceItem {
  id?: string;
  publisher: string;
  publisher_id?: string | null;
  domain?: string;
  title: string;
  url: string;
  bias: "left" | "center" | "right";
  factuality?: string | null;
  ownerName?: string | null;
  ownerType?: string | null;
  country?: string | null;
  published_at: string;
  excerpt: string;
  is_original?: boolean;
  relevance?: number;
}

export interface DiscoveredSourcesResponse {
  story_id: string;
  canonical_title: string;
  total_sources: number;
  is_single_source: boolean;
  bias_distribution: {
    left: number;
    center: number;
    right: number;
    left_count?: number;
    center_count?: number;
    right_count?: number;
    dominant_bias?: "left" | "center" | "right" | "balanced";
  };
  sources: DiscoveredSourceItem[];
  framing_comparison: {
    left: DiscoveredSourceItem | null;
    center: DiscoveredSourceItem | null;
    right: DiscoveredSourceItem | null;
  };
  key_facts: Array<{
    fact: string;
    publisher: string;
    bias: "left" | "center" | "right";
    url: string;
  }>;
  related_context: DiscoveredSourceItem[];
}

export interface WireHealthEntry {
  publisherId: string;
  publisherName: string;
  country: string;
  bias: string | null;
  rssUrl: string | null;
  active: boolean;
  failCount: number;
  lastFetchedAt: string | null;
  status: "healthy" | "degraded" | "paused";
}

export interface ArticleListResponse {
  articles: ArticleWithDetails[];
  total: number;
  biasCounts: {
    left: number;
    center: number;
    right: number;
    total: number;
  };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ user: any; profile: any }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    register: (email: string, password: string, displayName: string) =>
      request<{ user: any; profile: any }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password, displayName }),
      }),
    logout: () => request("/api/auth/logout", { method: "POST" }),
    me: () => request<{ user: any; profile: any }>("/api/auth/me"),
  },

  articles: {
    list: (params: {
      status?: string;
      category?: string;
      categoryId?: string;
      publisherId?: string;
      authorId?: string;
      clusterId?: string;
      bias?: string;
      region?: string;
      search?: string;
      highFactualityOnly?: boolean;
      limit?: number;
      offset?: number;
    }) => {
      const q = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== "") q.set(k, String(v));
      });
      return request<ArticleListResponse>(`/api/articles?${q}`);
    },
    get: (id: string) => request<ArticleWithDetails>(`/api/articles/${id}`),
    forensics: (id: string) => request<ClusterForensicsReport>(`/api/articles/${id}/forensics`),
    intelligence: (id: string) => request<EventIntelligenceReport>(`/api/articles/${id}/intelligence`),
    related: (id: string) => request<ArticleWithDetails[]>(`/api/articles/${id}/related`),
    create: (data: any) =>
      request<ArticleWithDetails>("/api/articles", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<ArticleWithDetails>(`/api/articles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    publish: (id: string) =>
      request<ArticleWithDetails>(`/api/articles/${id}/publish`, { method: "POST" }),
    submitReview: (id: string, checklist: VerificationChecklist) =>
      request<ArticleWithDetails>(`/api/articles/${id}/submit-review`, {
        method: "POST",
        body: JSON.stringify({ checklist }),
      }),
    approve: (id: string) =>
      request<ArticleWithDetails>(`/api/articles/${id}/approve`, { method: "POST" }),
    requestRevision: (id: string, notes: string) =>
      request<ArticleWithDetails>(`/api/articles/${id}/request-revision`, {
        method: "POST",
        body: JSON.stringify({ notes }),
      }),
    addCorrection: (id: string, note: string) =>
      request<ArticleWithDetails>(`/api/articles/${id}/corrections`, {
        method: "POST",
        body: JSON.stringify({ note }),
      }),
    report: (
      id: string,
      data: { reportType: ArticleReportType; details: string; reporterEmail?: string }
    ) =>
      request<ArticleReport>(`/api/articles/${id}/report`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<{ message: string }>(`/api/articles/${id}`, { method: "DELETE" }),
    trending: (limit: number = 10) =>
      request<ArticleWithDetails[]>(`/api/articles/trending?limit=${limit}`),
    forYou: (limit: number = 20) =>
      request<ArticleWithDetails[]>(`/api/articles/for-you?limit=${limit}`),
    share: (id: string, platform: string = "copy") =>
      request<ShareEvent>(`/api/articles/${id}/share`, {
        method: "POST",
        body: JSON.stringify({ platform }),
      }),
    listByPublisher: (publisherId: string, limit: number = 6) =>
      request<ArticleListResponse>(
        `/api/articles?publisherId=${encodeURIComponent(publisherId)}&limit=${limit}`
      ),
    listByCategory: (categoryId: string, limit: number = 6) =>
      request<ArticleListResponse>(
        `/api/articles?categoryId=${encodeURIComponent(categoryId)}&limit=${limit}`
      ),
    getFullContent: (id: string) =>
      request<{ fullContent: string }>(`/api/articles/${id}/full-content`),
    discoverSources: (articleId: string) =>
      request<DiscoveredSourcesResponse>(`/api/sources?articleId=${encodeURIComponent(articleId)}`),
  },

  publishers: {
    list: () => request<Publisher[]>("/api/publishers"),
    get: (id: string) => request<Publisher>(`/api/publishers/${id}`),
    create: (data: any) =>
      request<Publisher>("/api/publishers", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<Publisher>(`/api/publishers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ message: string }>(`/api/publishers/${id}`, { method: "DELETE" }),
    addCustomRss: (data: { name: string; rssUrl: string; biasRating: "left" | "center" | "right"; country: string }) =>
      request<{ publisher: Publisher; importedCount: number }>("/api/publishers/custom-rss", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  categories: {
    list: () => request<Category[]>("/api/categories"),
    create: (data: any) =>
      request<Category>("/api/categories", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: any) =>
      request<Category>(`/api/categories/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ message: string }>(`/api/categories/${id}`, { method: "DELETE" }),
  },

  tags: {
    list: () => request<Tag[]>("/api/tags"),
    create: (data: any) => request<Tag>("/api/tags", { method: "POST", body: JSON.stringify(data) }),
  },

  bookmarks: {
    list: () => request<ArticleWithDetails[]>("/api/bookmarks"),
    add: (articleId: string) =>
      request<any>("/api/bookmarks", { method: "POST", body: JSON.stringify({ articleId }) }),
    remove: (articleId: string) =>
      request<any>(`/api/bookmarks/${articleId}`, { method: "DELETE" }),
  },

  dossiers: {
    list: () =>
      request<
        Array<
          ResearchDossier & {
            resolvedItems: Array<{ articleId: string; note: string; addedAt: string; article: ArticleWithDetails }>;
            highlights: ArticleHighlight[];
          }
        >
      >("/api/dossiers"),
    create: (data: { title: string; description: string; tags: string[] }) =>
      request<ResearchDossier>("/api/dossiers", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: Partial<{ title: string; description: string; tags: string[] }>) =>
      request<ResearchDossier>(`/api/dossiers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/api/dossiers/${id}`, { method: "DELETE" }),
    pin: (dossierId: string, articleId: string, note: string) =>
      request<ResearchDossier>(`/api/dossiers/${dossierId}/items`, {
        method: "POST",
        body: JSON.stringify({ articleId, note }),
      }),
    unpin: (dossierId: string, articleId: string) =>
      request<ResearchDossier>(`/api/dossiers/${dossierId}/items/${articleId}`, { method: "DELETE" }),
    exportFile: async (dossierId: string, format: "md" | "csv" | "json") => {
      const res = await fetch(`${BASE}/api/dossiers/${dossierId}/export?format=${format}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || "Export failed");
      }
      const text = await res.text();
      const disp = res.headers.get("Content-Disposition") || "";
      const match = disp.match(/filename="([^"]+)"/);
      return { content: text, filename: match?.[1] || `dossier.${format}` };
    },
  },

  highlights: {
    list: (articleId?: string) =>
      request<ArticleHighlight[]>(
        articleId ? `/api/highlights?articleId=${encodeURIComponent(articleId)}` : "/api/highlights"
      ),
    create: (data: { articleId: string; quoteText: string; note: string }) =>
      request<ArticleHighlight>("/api/highlights", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/api/highlights/${id}`, { method: "DELETE" }),
  },

  monitors: {
    list: () =>
      request<Array<TopicMonitor & { evaluation: MonitorEvaluationResult }>>("/api/monitors"),
    create: (data: { name: string; keywords: string; minFactuality: "all" | "high_only" }) =>
      request<TopicMonitor>("/api/monitors", { method: "POST", body: JSON.stringify(data) }),
    delete: (id: string) =>
      request<{ success: boolean }>(`/api/monitors/${id}`, { method: "DELETE" }),
  },

  billing: {
    plans: () => request<PlanDefinition[]>("/api/billing/plans"),
    usage: () => request<{ usage: UsageSnapshot; plan: PlanDefinition }>("/api/billing/usage"),
    switchPlan: (tier: PlanTierId) =>
      request<{ usage: UsageSnapshot; plan: PlanDefinition; evaluationMode: boolean; message: string }>(
        "/api/billing/plan",
        { method: "POST", body: JSON.stringify({ tier }) }
      ),
  },

  account: {
    exportArchive: async () => {
      const res = await fetch(`${BASE}/api/account/export`, { credentials: "include" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || "Account export failed");
      }
      return res.text();
    },
    deleteAccount: () => request<{ success: boolean }>("/api/account", { method: "DELETE" }),
  },

  briefing: (region: "ALL" | RegionBucket = "ALL") =>
    request<DailyVisualBriefing>(`/api/briefing?region=${encodeURIComponent(region)}`),

  atlas: () => request<StoryAtlasPayload>("/api/visuals/atlas"),

  monetizationReadiness: (params?: { readers?: number; tier1Share?: number; proConversion?: number }) => {
    const q = new URLSearchParams();
    if (params?.readers) q.set("readers", String(params.readers));
    if (params?.tier1Share !== undefined) q.set("tier1Share", String(params.tier1Share));
    if (params?.proConversion !== undefined) q.set("proConversion", String(params.proConversion));
    return request<{
      model: MonetizationScenarioResult;
      contextualInventoryByDesk: Array<{ desk: string; dispatches: number }>;
      charterGuarantees: string[];
    }>(`/api/monetization/readiness?${q}`);
  },

  blindspot: () =>
    request<{ missedByLeft: BlindspotStory[]; missedByRight: BlindspotStory[] }>("/api/blindspot"),

  myBias: () => request<MyBiasStats>("/api/my-bias"),

  history: (limit: number = 30) =>
    request<(ReadingHistoryEntry & { article: ArticleWithDetails })[]>(`/api/history?limit=${limit}`),

  preferences: {
    get: () => request<UserPreference>("/api/preferences"),
    update: (data: Partial<UserPreference>) =>
      request<UserPreference>("/api/preferences", { method: "PUT", body: JSON.stringify(data) }),
  },

  settings: {
    get: () => request<SystemSettings>("/api/settings"),
    update: (data: Partial<SystemSettings>) =>
      request<SystemSettings>("/api/settings", { method: "PATCH", body: JSON.stringify(data) }),
  },

  admin: {
    stats: () => request<AdminStats>("/api/admin/stats"),
    users: () => request<UserWithProfile[]>("/api/admin/users"),
    updateUser: (id: string, data: { role?: "admin" | "editor" | "reader"; status?: "active" | "inactive" | "suspended" }) =>
      request<UserWithProfile>(`/api/admin/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    reports: () => request<ArticleReport[]>("/api/admin/reports"),
    updateReport: (id: string, data: { status: ArticleReportStatus; resolutionNote?: string }) =>
      request<ArticleReport>(`/api/admin/reports/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    reassignCluster: (id: string, clusterId: string | null) =>
      request<any>(`/api/admin/articles/${id}/cluster`, {
        method: "POST",
        body: JSON.stringify({ clusterId }),
      }),
    wireHealth: () => request<WireHealthEntry[]>("/api/admin/wire-health"),
    wireSync: () => request<{ message: string; fetchedCount?: number }>("/api/admin/wire-sync", { method: "POST" }),
  },

  upload: async (file: File) => {
    const form = new FormData();
    form.append("image", file);
    const res = await fetch(BASE + "/api/upload", {
      method: "POST",
      credentials: "include",
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Upload failed" }));
      throw new Error(err.error || "Upload failed");
    }
    return res.json() as Promise<{ url: string }>;
  },
};

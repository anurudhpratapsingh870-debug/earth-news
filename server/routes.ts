import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { hashPassword, verifyPassword, generateSessionToken, authenticateUser, requireRole, optionalAuth } from "./auth";
import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { z } from "zod";
import {
  insertPublisherSchema,
  updatePublisherSchema,
  insertCategorySchema,
  insertTagSchema,
  insertArticleSchema,
  updateArticleSchema,
  updatePreferencesSchema,
  insertSystemSettingsSchema,
  verificationChecklistSchema,
  createArticleReportSchema,
  createDossierSchema,
  updateDossierSchema,
  pinDossierItemSchema,
  createHighlightSchema,
  createTopicMonitorSchema,
  customRssFeedSchema,
} from "@shared/schema";
import { fetchFullContent } from "./article-scraper";
import { findSourcesForArticle } from "./topic-search";
import { fetchRealNews, getWireHealth } from "./news-fetcher";
import { sanitizeEditorialHtml } from "./sanitize";
import { normalizePublisherName, validateSafeExternalUrl } from "@shared/editorial-utils";
import { checkPlanQuota, PLAN_CATALOG, type PlanTierId } from "@shared/plans";
import {
  analyzeClusterForensics,
  evaluateTopicMonitor,
  formatDossierAsCsv,
  formatDossierAsMarkdown,
  type ExportDossierItem,
} from "@shared/story-forensics";
import {
  buildDailyBriefing,
  buildEventIntelligence,
  buildStoryAtlas,
  type IntelligenceArticleInput,
  type RegionBucket,
} from "@shared/visual-intelligence";
import { computeMonetizationModel } from "@shared/contextual-ads";
import Parser from "rss-parser";

const upload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      const uploadDir = path.join(process.cwd(), "uploads");
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      const safeExt = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, "");
      cb(null, `${uniqueSuffix}${safeExt}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (mimetype && extname) cb(null, true);
    else cb(new Error("Only image files (JPG, PNG, GIF, WebP) are allowed"));
  },
});

const registerSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  displayName: z.string().min(2, "Display name is required").max(100),
});

export async function registerRoutes(app: Express): Promise<Server> {
  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  // ==================== AUTH ====================

  app.post("/api/auth/register", async (req, res) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid registration details" });
      }
      const { email, password, displayName } = parsed.data;

      const existing = await storage.getUserByEmail(email);
      if (existing) {
        return res.status(400).json({ error: "Email is already registered" });
      }

      const passwordHash = await hashPassword(password);
      // Security: public registration ALWAYS creates a "reader" account (never "editor")
      const { user, profile } = await storage.createUser(
        { email, passwordHash, role: "reader", status: "active" },
        { userId: "", displayName, avatarUrl: null, bio: null }
      );

      const token = await generateSessionToken();
      const tokenHash = await hashPassword(token);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const session = await storage.createSession({
        userId: user.id,
        refreshTokenHash: tokenHash,
        expiresAt,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
      });

      res.cookie("session_id", session.id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      const { passwordHash: _, ...safeUser } = user;
      res.status(201).json({ user: safeUser, profile });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(500).json({ error: "Registration failed" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required" });
      }

      const user = await storage.getUserByEmail(email);
      if (!user) return res.status(401).json({ error: "Invalid email or password" });

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) return res.status(401).json({ error: "Invalid email or password" });

      if (user.status !== "active") {
        return res.status(403).json({ error: "Account is suspended or inactive" });
      }

      const token = await generateSessionToken();
      const tokenHash = await hashPassword(token);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const session = await storage.createSession({
        userId: user.id,
        refreshTokenHash: tokenHash,
        expiresAt,
        userAgent: req.headers["user-agent"] || null,
        ipAddress: req.ip || null,
      });

      res.cookie("session_id", session.id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      const profile = await storage.getUserProfile(user.id);
      const { passwordHash: _, ...safeUser } = user;
      res.json({ user: safeUser, profile });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });

  app.post("/api/auth/logout", authenticateUser, async (req, res) => {
    try {
      const sessionId = (req as any).sessionId;
      if (sessionId) await storage.deleteSession(sessionId);
      res.clearCookie("session_id");
      res.json({ success: true });
    } catch (error) {
      console.error("Logout error:", error);
      res.status(500).json({ error: "Logout failed" });
    }
  });

  app.get("/api/auth/me", optionalAuth, async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user) return res.json({ user: null, profile: null });
      const profile = await storage.getUserProfile(user.id);
      const { passwordHash: _, ...safeUser } = user;
      res.json({ user: safeUser, profile });
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({ error: "Failed to get user" });
    }
  });

  // ==================== PUBLISHERS ====================

  app.get("/api/publishers", async (_req, res) => {
    try {
      res.json(await storage.listPublishers());
    } catch {
      res.status(500).json({ error: "Failed to list publishers" });
    }
  });

  app.get("/api/publishers/:id", async (req, res) => {
    try {
      const publisher = await storage.getPublisher(req.params.id);
      if (!publisher) return res.status(404).json({ error: "Publisher not found" });
      res.json(publisher);
    } catch {
      res.status(500).json({ error: "Failed to get publisher" });
    }
  });

  app.post("/api/publishers", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const data = insertPublisherSchema.parse(req.body);
      const publisher = await storage.createPublisher(data);
      res.status(201).json(publisher);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to create publisher" });
    }
  });

  app.patch("/api/publishers/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const data = updatePublisherSchema.parse(req.body);
      const publisher = await storage.updatePublisher(req.params.id, data as any);
      res.json(publisher);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update publisher" });
    }
  });

  app.delete("/api/publishers/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      await storage.deletePublisher(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete publisher" });
    }
  });

  // ==================== CATEGORIES & TAGS ====================

  app.get("/api/categories", async (_req, res) => {
    try {
      res.json(await storage.listCategories());
    } catch {
      res.status(500).json({ error: "Failed to list categories" });
    }
  });

  app.post("/api/categories", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const data = insertCategorySchema.parse(req.body);
      res.status(201).json(await storage.createCategory(data));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to create category" });
    }
  });

  app.patch("/api/categories/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const data = insertCategorySchema.partial().parse(req.body);
      res.json(await storage.updateCategory(req.params.id, data));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update category" });
    }
  });

  app.delete("/api/categories/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      await storage.deleteCategory(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete category" });
    }
  });

  app.get("/api/tags", async (_req, res) => {
    try {
      res.json(await storage.listTags());
    } catch {
      res.status(500).json({ error: "Failed to list tags" });
    }
  });

  app.post("/api/tags", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const data = insertTagSchema.parse(req.body);
      res.status(201).json(await storage.createTag(data));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to create tag" });
    }
  });

  // ==================== ARTICLES ====================

  // Protected manual wire sync (Admin only — fixes unauthenticated DoS vector)
  app.post("/api/admin/wire-sync", authenticateUser, requireRole("admin"), async (_req, res) => {
    try {
      const count = await fetchRealNews();
      res.json({ message: `Synced ${count} new wire dispatches.`, fetchedCount: count, health: getWireHealth() });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/admin/wire-health", authenticateUser, requireRole("admin"), async (_req, res) => {
    try {
      const allPublishers = await storage.listPublishers();
      const health = getWireHealth();
      const feedMap = new Map(health.feeds.map((f) => [f.publisherName.toLowerCase(), f]));
      const entries = allPublishers
        .filter((p) => p.rssUrl || p.slug === "le-temoin")
        .slice(0, 50)
        .map((p) => {
          const live = feedMap.get(p.name.toLowerCase());
          const failCount = live?.status === "error" ? Math.max(1, p.failCount) : p.failCount;
          const status = !p.active ? "paused" : failCount > 0 ? "degraded" : "healthy";
          return {
            publisherId: p.id,
            publisherName: p.name,
            country: p.country,
            bias: p.biasRating,
            rssUrl: p.rssUrl,
            active: p.active,
            failCount,
            lastFetchedAt: live?.checkedAt || (p.lastFetchedAt ? p.lastFetchedAt.toISOString() : null),
            status,
          };
        });
      res.json(entries);
    } catch {
      res.status(500).json({ error: "Failed to load wire health" });
    }
  });

  app.get("/api/articles/trending", async (req, res) => {
    try {
      const limit = Math.min(30, Math.max(1, parseInt((req.query.limit as string) || "8", 10) || 8));
      res.json(await storage.getTrendingArticles(limit));
    } catch {
      res.status(500).json({ error: "Failed to get trending articles" });
    }
  });

  app.get("/api/articles/for-you", optionalAuth, async (req, res) => {
    try {
      const user = (req as any).user;
      const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "24", 10) || 24));
      if (!user) {
        const result = await storage.listArticles({ status: "published", limit, offset: 0 });
        return res.json(result.articles);
      }
      res.json(await storage.getForYouArticles(user.id, limit));
    } catch {
      res.status(500).json({ error: "Failed to get personalized edition" });
    }
  });

  app.get("/api/articles", optionalAuth, async (req, res) => {
    try {
      const { status, category, categoryId, publisherId, authorId, bias, region, search, highFactualityOnly, limit, offset } = req.query;
      const user = (req as any).user;

      const params: any = {
        limit: Math.min(100, Math.max(1, parseInt((limit as string) || "24", 10) || 24)),
        offset: Math.max(0, parseInt((offset as string) || "0", 10) || 0),
      };

      // Non-staff can only ever view published articles
      const isStaff = user && (user.role === "admin" || user.role === "editor");
      if (!isStaff) {
        params.status = "published";
      } else if (status) {
        params.status = status as any;
      } else {
        params.status = "published";
      }

      if (authorId) {
        if (authorId === "me" && user) {
          params.authorId = user.id;
          if (!status) params.status = "all";
        } else if (isStaff) {
          params.authorId = authorId as string;
        }
      }

      const resolvedCategory = (categoryId || category) as string | undefined;
      if (resolvedCategory) params.categoryId = resolvedCategory;
      if (publisherId) params.publisherId = publisherId as string;
      if (bias && ["left", "center", "right"].includes(bias as string)) params.bias = bias as any;
      if (region && ["ALL", "IN", "US", "GB", "EU", "GLOBAL"].includes(String(region).toUpperCase())) {
        params.region = String(region).toUpperCase();
      }
      if (highFactualityOnly === "true" || highFactualityOnly === "1") params.highFactualityOnly = true;
      if (search) params.search = search as string;

      res.json(await storage.listArticles(params));
    } catch (error) {
      console.error("List articles error:", error);
      res.status(500).json({ error: "Failed to list articles" });
    }
  });

  app.get("/api/articles/:id/full-content", optionalAuth, async (req, res) => {
    try {
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });

      if (article.fullContent) {
        return res.json({ fullContent: sanitizeEditorialHtml(article.fullContent) });
      }
      if (!article.sourceUrl) {
        return res.json({ fullContent: sanitizeEditorialHtml(article.bodyHtml) });
      }

      const scraped = await fetchFullContent(article.sourceUrl);
      if (scraped?.bodyHtml) {
        await storage.updateArticleContent(article.id, scraped.bodyHtml);
        return res.json({ fullContent: scraped.bodyHtml });
      }

      return res.json({ fullContent: sanitizeEditorialHtml(article.bodyHtml), fallback: true });
    } catch (error) {
      console.error("Reader extraction error:", error);
      res.status(500).json({ error: "Could not extract print edition view" });
    }
  });

  app.get("/api/articles/:id", optionalAuth, async (req, res) => {
    try {
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });

      const user = (req as any).user;
      if (article.status !== "published" && (!user || (user.id !== article.authorId && user.role !== "admin"))) {
        return res.status(404).json({ error: "Article not found" });
      }

      await storage.trackArticleView({
        articleId: article.id,
        viewerId: user?.id || null,
        referrer: req.headers.referer || null,
        metadata: null,
      });

      if (user) {
        await storage.trackReadingHistory(user.id, article.id);
      }

      res.json(article);
    } catch (error) {
      console.error("Get article error:", error);
      res.status(500).json({ error: "Failed to get article" });
    }
  });

  app.get("/api/articles/:id/related", optionalAuth, async (req, res) => {
    try {
      res.json(await storage.getRelatedArticles(req.params.id));
    } catch {
      res.status(500).json({ error: "Failed to get related articles" });
    }
  });

  app.get("/api/sources", optionalAuth, async (req, res) => {
    try {
      const articleId = req.query.articleId as string;
      if (!articleId) return res.status(400).json({ error: "articleId is required" });
      const result = await findSourcesForArticle(articleId);
      if (!result) return res.status(404).json({ error: "Article not found" });
      res.json(result);
    } catch (error) {
      console.error("Source discovery error:", error);
      res.status(500).json({ error: "Failed to discover sources" });
    }
  });

  app.get("/api/articles/:id/forensics", optionalAuth, async (req, res) => {
    try {
      const discovery = await findSourcesForArticle(req.params.id);
      if (!discovery) return res.status(404).json({ error: "Article not found" });

      const enrichedInputs = await Promise.all(
        discovery.sources.map(async (src) => {
          const full = src.id ? await storage.getArticle(src.id) : undefined;
          return {
            id: src.id,
            publisher: src.publisher,
            bias: src.bias,
            factuality: src.factuality,
            ownerName: src.ownerName,
            ownerType: src.ownerType,
            title: src.title,
            excerpt: src.excerpt,
            bodyText: full?.fullContent || full?.bodyHtml || "",
            url: src.url,
            publishedAt: src.published_at,
          };
        })
      );

      res.json(analyzeClusterForensics(enrichedInputs));
    } catch (error) {
      console.error("Story forensics error:", error);
      res.status(500).json({ error: "Failed to compute story forensics" });
    }
  });

  app.get("/api/articles/:id/intelligence", optionalAuth, async (req, res) => {
    try {
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });

      const discovery = await findSourcesForArticle(req.params.id);
      const allRaw = await storage.listAllArticlesRaw(1000);
      const rawById = new Map(allRaw.map((a) => [a.id, a]));

      const clusterIds = new Set<string>([article.id]);
      if (discovery) {
        for (const s of discovery.sources) {
          if (s.id) clusterIds.add(s.id);
        }
      }

      const clusterInputs: IntelligenceArticleInput[] = [];
      for (const cid of Array.from(clusterIds)) {
        const found = cid === article.id ? article : rawById.get(cid);
        if (found) {
          clusterInputs.push({
            id: found.id,
            title: found.title,
            excerpt: found.excerpt,
            bodyHtml: found.bodyHtml,
            fullContent: found.fullContent,
            sourceUrl: found.sourceUrl,
            heroImageUrl: found.heroImageUrl,
            bias: found.bias,
            clusterId: found.clusterId,
            publishedAt: found.publishedAt,
            createdAt: found.createdAt,
            updatedAt: found.updatedAt,
            corrections: (found.corrections as any) || [],
            categories: found.categories,
            publisher: found.publisher,
          });
        }
      }

      const corpusInputs: IntelligenceArticleInput[] = allRaw.map((a) => ({
        id: a.id,
        title: a.title,
        excerpt: a.excerpt,
        bodyHtml: a.bodyHtml,
        sourceUrl: a.sourceUrl,
        heroImageUrl: a.heroImageUrl,
        bias: a.bias,
        clusterId: a.clusterId,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        categories: a.categories,
        publisher: a.publisher,
      }));

      res.json(buildEventIntelligence(clusterInputs, corpusInputs));
    } catch (error) {
      console.error("Event intelligence error:", error);
      res.status(500).json({ error: "Failed to build event intelligence report" });
    }
  });

  app.get("/api/briefing", optionalAuth, async (req, res) => {
    try {
      const regParam = String(req.query.region || "ALL").toUpperCase();
      const validRegions = ["ALL", "IN", "US", "GB", "EU", "GLOBAL"];
      const focusRegion = (validRegions.includes(regParam) ? regParam : "ALL") as "ALL" | RegionBucket;

      const allRaw = await storage.listAllArticlesRaw(1000);
      const inputs: IntelligenceArticleInput[] = allRaw.map((a) => ({
        id: a.id,
        title: a.title,
        excerpt: a.excerpt,
        bodyHtml: a.bodyHtml,
        sourceUrl: a.sourceUrl,
        heroImageUrl: a.heroImageUrl,
        bias: a.bias,
        clusterId: a.clusterId,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        corrections: (a.corrections as any) || [],
        categories: a.categories,
        publisher: a.publisher,
      }));

      res.json(buildDailyBriefing(inputs, focusRegion));
    } catch (error) {
      console.error("Briefing error:", error);
      res.status(500).json({ error: "Failed to compile daily visual briefing" });
    }
  });

  app.get("/api/visuals/atlas", optionalAuth, async (_req, res) => {
    try {
      const allRaw = await storage.listAllArticlesRaw(1000);
      const inputs: IntelligenceArticleInput[] = allRaw.map((a) => ({
        id: a.id,
        title: a.title,
        excerpt: a.excerpt,
        bodyHtml: a.bodyHtml,
        sourceUrl: a.sourceUrl,
        heroImageUrl: a.heroImageUrl,
        bias: a.bias,
        clusterId: a.clusterId,
        publishedAt: a.publishedAt,
        createdAt: a.createdAt,
        categories: a.categories,
        publisher: a.publisher,
      }));
      res.json(buildStoryAtlas(inputs));
    } catch (error) {
      console.error("Visual atlas error:", error);
      res.status(500).json({ error: "Failed to compile story atlas" });
    }
  });

  app.post("/api/admin/articles/:id/cluster", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const schema = z.object({
        clusterId: z.string().max(120).nullable(),
      });
      const parsed = schema.parse(req.body);
      const nextCluster = parsed.clusterId && parsed.clusterId.trim() ? parsed.clusterId.trim() : null;
      const updated = await storage.reassignArticleCluster(req.params.id, nextCluster);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update story cluster assignment" });
    }
  });

  app.get("/api/monetization/readiness", async (req, res) => {
    try {
      const monthlyActiveReaders = Math.max(1000, Math.min(10_000_000, parseInt(String(req.query.readers || "120000"), 10) || 120000));
      const tier1SharePercent = Math.max(0, Math.min(100, parseInt(String(req.query.tier1Share || "55"), 10) || 55));
      const proConversionPercent = Math.max(0, Math.min(20, parseFloat(String(req.query.proConversion || "1.5")) || 1.5));

      const model = computeMonetizationModel({
        monthlyActiveReaders,
        pagesPerReaderMonthly: 11,
        tier1SharePercent,
        contextualRpmTier1Usd: 7.5,
        contextualRpmIndiaUsd: 1.6,
        proConversionPercent,
        proPriceMonthlyUsd: 9,
        infraCostPerActiveReaderUsd: 0.015,
      });

      const allRaw = await storage.listAllArticlesRaw(1000);
      const deskInventory = new Map<string, number>();
      for (const a of allRaw) {
        const desk = a.categories?.[0]?.name || "World";
        deskInventory.set(desk, (deskInventory.get(desk) || 0) + 1);
      }

      res.json({
        model,
        contextualInventoryByDesk: Array.from(deskInventory.entries()).map(([desk, dispatches]) => ({
          desk,
          dispatches,
        })),
        charterGuarantees: [
          "Zero political-bias or personal-history targeting in contextual placements",
          "100% of Story Hubs, Claims Audits, Daily Briefings, and Atlas views remain free",
          "Explicit visual separation between editorial journalism and desk-matched partners",
        ],
      });
    } catch {
      res.status(500).json({ error: "Failed to compute monetization readiness" });
    }
  });

  app.post("/api/articles", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const user = (req as any).user;
      const { categoryIds = [], tagIds = [], ...articleData } = req.body;

      // Default editors to Le Témoin publisher if none provided
      let publisherId = articleData.publisherId;
      if (!publisherId) {
        const flagship = await storage.getPublisherBySlug("le-temoin");
        publisherId = flagship?.id;
      }

      // Editors start in "draft" or "review"; only admins can directly publish on create
      const requestedStatus = articleData.status || "draft";
      const safeStatus = user.role === "admin" ? requestedStatus : requestedStatus === "review" ? "review" : "draft";

      const data = insertArticleSchema.parse({
        ...articleData,
        publisherId,
        authorId: user.id,
        status: safeStatus,
        bodyHtml: sanitizeEditorialHtml(articleData.bodyHtml || ""),
      });

      const article = await storage.createArticle(data, categoryIds, tagIds);
      res.status(201).json(article);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to create article" });
    }
  });

  app.patch("/api/articles/:id", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const user = (req as any).user;
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });
      if (user.role !== "admin" && article.authorId !== user.id) {
        return res.status(403).json({ error: "Not authorized to edit this article" });
      }

      const parsed = updateArticleSchema.parse(req.body);
      const { categoryIds, tagIds, ...updateFields } = parsed;

      // Non-admin editors cannot self-publish via PATCH
      if (user.role !== "admin" && updateFields.status === "published") {
        updateFields.status = "review";
      }
      if (updateFields.bodyHtml) {
        updateFields.bodyHtml = sanitizeEditorialHtml(updateFields.bodyHtml);
      }

      const updated = await storage.updateArticle(req.params.id, updateFields as any, categoryIds, tagIds);
      res.json(updated);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update article" });
    }
  });

  // Trust Workflow: Editor submits draft with verification checklist
  app.post("/api/articles/:id/submit-review", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const user = (req as any).user;
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });
      if (user.role !== "admin" && article.authorId !== user.id) {
        return res.status(403).json({ error: "Not authorized" });
      }
      const checklist = verificationChecklistSchema.parse(req.body.checklist || {});
      res.json(await storage.submitForReview(req.params.id, checklist));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to submit for review" });
    }
  });

  // Trust Workflow: Managing Editor approves & publishes
  app.post("/api/articles/:id/approve", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const user = (req as any).user;
      const profile = await storage.getUserProfile(user.id);
      res.json(await storage.approveArticle(req.params.id, profile?.displayName || "Managing Editor"));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to approve article" });
    }
  });

  // Trust Workflow: Managing Editor returns draft with editorial revision notes
  app.post("/api/articles/:id/request-revision", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const user = (req as any).user;
      const notes = String(req.body.notes || "").trim();
      if (notes.length < 5) return res.status(400).json({ error: "Please provide constructive revision notes" });
      const profile = await storage.getUserProfile(user.id);
      res.json(await storage.requestRevision(req.params.id, profile?.displayName || "Managing Editor", notes));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to request revision" });
    }
  });

  // Trust Workflow: Publish transparent correction notice
  app.post("/api/articles/:id/corrections", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const user = (req as any).user;
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });
      if (user.role !== "admin" && article.authorId !== user.id) {
        return res.status(403).json({ error: "Not authorized" });
      }
      const note = String(req.body.note || "").trim();
      if (note.length < 8) return res.status(400).json({ error: "Correction note must be at least 8 characters" });
      const profile = await storage.getUserProfile(user.id);
      const label = `${profile?.displayName || "Desk Editor"} (${user.role === "admin" ? "Managing Editor" : "Journalist"})`;
      res.json(await storage.addCorrection(req.params.id, note, label));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to record correction" });
    }
  });

  app.post("/api/articles/:id/publish", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const user = (req as any).user;
      const profile = await storage.getUserProfile(user.id);
      res.json(await storage.approveArticle(req.params.id, profile?.displayName || "Managing Editor"));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to publish article" });
    }
  });

  app.delete("/api/articles/:id", authenticateUser, requireRole("admin", "editor"), async (req, res) => {
    try {
      const user = (req as any).user;
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });
      if (user.role !== "admin" && article.authorId !== user.id) {
        return res.status(403).json({ error: "Not authorized to delete this article" });
      }
      await storage.deleteArticle(req.params.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete article" });
    }
  });

  // ==================== READER ERROR / BIAS REPORTS ====================

  app.post("/api/articles/:id/report", optionalAuth, async (req, res) => {
    try {
      const article = await storage.getArticle(req.params.id);
      if (!article) return res.status(404).json({ error: "Article not found" });

      const parsed = createArticleReportSchema.parse(req.body);
      const user = (req as any).user;

      const report = await storage.createArticleReport({
        articleId: req.params.id,
        reporterId: user?.id || null,
        reporterEmail: parsed.reporterEmail || user?.email || null,
        reportType: parsed.reportType,
        details: parsed.details.trim(),
      });
      res.status(201).json(report);
    } catch (error: any) {
      res.status(400).json({ error: error.issues?.[0]?.message || error.message || "Failed to submit report" });
    }
  });

  app.get("/api/admin/reports", authenticateUser, requireRole("admin"), async (_req, res) => {
    try {
      res.json(await storage.listArticleReports());
    } catch {
      res.status(500).json({ error: "Failed to list reports" });
    }
  });

  app.patch("/api/admin/reports/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const schema = z.object({
        status: z.enum(["open", "reviewed", "resolved", "dismissed"]),
        resolutionNote: z.string().max(1000).nullable().optional(),
      });
      const parsed = schema.parse(req.body);
      res.json(await storage.updateArticleReport(req.params.id, parsed));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update report" });
    }
  });

  // ==================== ADMIN STATS & USER MANAGEMENT ====================

  app.get("/api/admin/stats", authenticateUser, requireRole("admin"), async (_req, res) => {
    try {
      res.json(await storage.getAdminStats());
    } catch {
      res.status(500).json({ error: "Failed to load admin stats" });
    }
  });

  app.get("/api/admin/users", authenticateUser, requireRole("admin"), async (_req, res) => {
    try {
      res.json(await storage.listUsers());
    } catch {
      res.status(500).json({ error: "Failed to list users" });
    }
  });

  app.patch("/api/admin/users/:id", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const currentAdmin = (req as any).user;
      if (req.params.id === currentAdmin.id && req.body.role && req.body.role !== "admin") {
        return res.status(400).json({ error: "You cannot demote your own admin account" });
      }
      const schema = z.object({
        role: z.enum(["admin", "editor", "reader"]).optional(),
        status: z.enum(["active", "inactive", "suspended"]).optional(),
      });
      const parsed = schema.parse(req.body);
      const updated = await storage.updateUser(req.params.id, parsed);
      const { passwordHash: _, ...safe } = updated;
      res.json(safe);
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update user" });
    }
  });

  // ==================== BOOKMARKS ====================

  app.get("/api/bookmarks", optionalAuth, async (req, res) => {
    try {
      const user = (req as any).user;
      if (!user) return res.json([]);
      res.json(await storage.getUserBookmarks(user.id));
    } catch {
      res.status(500).json({ error: "Failed to get bookmarks" });
    }
  });

  app.post("/api/bookmarks", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const { articleId } = req.body;
      if (!articleId) return res.status(400).json({ error: "Article ID is required" });
      res.status(201).json(await storage.addBookmark({ userId: user.id, articleId }));
    } catch {
      res.status(500).json({ error: "Failed to add bookmark" });
    }
  });

  app.delete("/api/bookmarks/:articleId", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      await storage.removeBookmark(user.id, req.params.articleId);
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "Failed to remove bookmark" });
    }
  });

  // ==================== UPLOAD (Staff Only) ====================

  app.post("/api/upload", authenticateUser, requireRole("admin", "editor"), upload.single("image"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "No image file uploaded" });
      res.json({ url: `/uploads/${req.file.filename}` });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Upload failed" });
    }
  });

  // ==================== BIAS, BLINDSPOT, HISTORY & PREFERENCES ====================

  app.get("/api/blindspot", async (_req, res) => {
    try {
      res.json(await storage.getBlindspotArticles());
    } catch {
      res.status(500).json({ error: "Failed to get blindspot coverage" });
    }
  });

  app.get("/api/my-bias", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      res.json(await storage.getMyNewsBias(user.id));
    } catch {
      res.status(500).json({ error: "Failed to compute media diet" });
    }
  });

  app.get("/api/history", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || "30", 10) || 30));
      res.json(await storage.getReadingHistory(user.id, limit));
    } catch {
      res.status(500).json({ error: "Failed to get reading history" });
    }
  });

  app.post("/api/articles/:id/share", optionalAuth, async (req, res) => {
    try {
      const user = (req as any).user;
      const platform = String(req.body.platform || "copy").slice(0, 30);
      res.json(await storage.trackShare(req.params.id, user?.id || null, platform));
    } catch {
      res.status(500).json({ error: "Failed to record share" });
    }
  });

  app.get("/api/preferences", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const prefs = await storage.getUserPreferences(user.id);
      res.json(
        prefs || {
          userId: user.id,
          followedTopics: [],
          followedCategories: [],
          preferredBias: [],
          mutedPublishers: [],
          followedPublishers: [],
          readerFontSize: "medium",
          updatedAt: new Date(),
        }
      );
    } catch {
      res.status(500).json({ error: "Failed to get preferences" });
    }
  });

  app.put("/api/preferences", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const parsed = updatePreferencesSchema.parse(req.body);
      res.json(await storage.updateUserPreferences(user.id, parsed as any));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update preferences" });
    }
  });

  // ==================== GLOBAL SYSTEM SETTINGS (Admin Only) ====================

  app.get("/api/settings", async (_req, res) => {
    try {
      res.json(await storage.getSystemSettings());
    } catch {
      res.status(500).json({ error: "Failed to fetch edition settings" });
    }
  });

  app.patch("/api/settings", authenticateUser, requireRole("admin"), async (req, res) => {
    try {
      const data = insertSystemSettingsSchema.partial().parse(req.body);
      res.json(await storage.updateSystemSettings(data as any));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update edition settings" });
    }
  });

  // ==================== RESEARCH DOSSIERS & EXPORTS ====================

  app.get("/api/dossiers", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const dossiers = await storage.listUserDossiers(user.id);
      const allHighlights = await storage.listUserHighlights(user.id);
      const enriched = await Promise.all(
        dossiers.map(async (d) => {
          const resolvedItems = (
            await Promise.all(
              d.items.map(async (item) => {
                const art = await storage.getArticle(item.articleId);
                return art ? { ...item, article: art } : null;
              })
            )
          ).filter(Boolean);
          const itemIds = new Set(d.items.map((i) => i.articleId));
          const highlights = allHighlights.filter((h) => itemIds.has(h.articleId));
          return { ...d, resolvedItems, highlights };
        })
      );
      res.json(enriched);
    } catch {
      res.status(500).json({ error: "Failed to load research dossiers" });
    }
  });

  app.post("/api/dossiers", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const usage = await storage.getUserUsage(user.id);
      const quota = checkPlanQuota(usage, "dossiers");
      if (!quota.allowed) {
        return res.status(403).json({ error: quota.reason, quotaExceeded: true, quota });
      }
      const data = createDossierSchema.parse(req.body);
      const created = await storage.createDossier(user.id, data);
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.issues?.[0]?.message || error.message || "Failed to create dossier" });
    }
  });

  app.patch("/api/dossiers/:id", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const data = updateDossierSchema.parse(req.body);
      res.json(await storage.updateDossier(req.params.id, user.id, data));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to update dossier" });
    }
  });

  app.delete("/api/dossiers/:id", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      await storage.deleteDossier(req.params.id, user.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete dossier" });
    }
  });

  app.post("/api/dossiers/:id/items", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const parsed = pinDossierItemSchema.parse(req.body);
      const art = await storage.getArticle(parsed.articleId);
      if (!art) return res.status(404).json({ error: "Article not found" });
      res.json(await storage.pinArticleToDossier(req.params.id, user.id, parsed.articleId, parsed.note));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to pin article to dossier" });
    }
  });

  app.delete("/api/dossiers/:id/items/:articleId", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      res.json(await storage.removeArticleFromDossier(req.params.id, user.id, req.params.articleId));
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to remove item" });
    }
  });

  app.get("/api/dossiers/:id/export", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const formatParam = String(req.query.format || "md").toLowerCase();
      const dossier = await storage.getDossier(req.params.id);
      if (!dossier || dossier.userId !== user.id) {
        return res.status(404).json({ error: "Dossier not found" });
      }

      const usage = await storage.getUserUsage(user.id);
      const quota = checkPlanQuota(usage, "exports");
      if (!quota.allowed) {
        return res.status(403).json({ error: quota.reason, quotaExceeded: true, quota });
      }

      const exportItems: ExportDossierItem[] = [];
      for (const entry of dossier.items) {
        const art = await storage.getArticle(entry.articleId);
        if (!art) continue;
        exportItems.push({
          articleId: art.id,
          title: art.title,
          publisherName: art.publisher?.name || "Independent Wire",
          bias: art.bias,
          factuality: art.publisher?.factualityRating || null,
          ownerName: art.publisher?.ownerName || "Independent",
          publishedAt: (art.publishedAt || art.createdAt).toString(),
          url: art.sourceUrl || `/article/${art.id}`,
          note: entry.note,
        });
      }

      const itemIds = new Set(dossier.items.map((i) => i.articleId));
      const highlights = (await storage.listUserHighlights(user.id))
        .filter((h) => itemIds.has(h.articleId))
        .map((h) => ({
          articleTitle: h.articleTitle,
          publisherName: h.publisherName,
          bias: h.bias,
          quoteText: h.quoteText,
          note: h.note,
          createdAt: new Date(h.createdAt).toISOString(),
        }));

      await storage.incrementExportCount(user.id);

      const safeFileBase = dossier.title.toLowerCase().replace(/[^\w-]+/g, "-").slice(0, 48) || "dossier";
      if (formatParam === "csv") {
        const csv = formatDossierAsCsv(dossier.title, exportItems);
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.csv"`);
        return res.send(csv);
      }
      if (formatParam === "json") {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.json"`);
        return res.json({ dossier, items: exportItems, highlights, exportedAt: new Date().toISOString() });
      }

      const md = formatDossierAsMarkdown(
        {
          title: dossier.title,
          description: dossier.description,
          updatedAt: new Date(dossier.updatedAt).toISOString(),
        },
        exportItems,
        highlights
      );
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFileBase}.md"`);
      return res.send(md);
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Export failed" });
    }
  });

  // ==================== ARTICLE HIGHLIGHTS ====================

  app.get("/api/highlights", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const articleId = req.query.articleId as string | undefined;
      res.json(await storage.listUserHighlights(user.id, articleId));
    } catch {
      res.status(500).json({ error: "Failed to load highlights" });
    }
  });

  app.post("/api/highlights", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const usage = await storage.getUserUsage(user.id);
      const quota = checkPlanQuota(usage, "highlights");
      if (!quota.allowed) {
        return res.status(403).json({ error: quota.reason, quotaExceeded: true, quota });
      }
      const parsed = createHighlightSchema.parse(req.body);
      const art = await storage.getArticle(parsed.articleId);
      if (!art) return res.status(404).json({ error: "Article not found" });

      const created = await storage.createHighlight(user.id, {
        articleId: art.id,
        articleTitle: art.title,
        publisherName: art.publisher?.name || "Independent Wire",
        bias: art.bias,
        quoteText: parsed.quoteText.trim(),
        note: parsed.note.trim(),
      });
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.issues?.[0]?.message || error.message || "Failed to save highlight" });
    }
  });

  app.delete("/api/highlights/:id", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      await storage.deleteHighlight(req.params.id, user.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete highlight" });
    }
  });

  // ==================== NARRATIVE MONITORS & CUSTOM RSS ====================

  app.get("/api/monitors", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const monitors = await storage.listUserMonitors(user.id);
      const allPublished = await storage.listAllArticlesRaw(800);
      const candidates = allPublished.map((a) => ({
        id: a.id,
        title: a.title,
        excerpt: a.excerpt,
        bias: a.bias,
        factualityRating: a.publisher?.factualityRating || null,
        publisherName: a.publisher?.name || "Independent",
        categoryNames: (a.categories || []).map((c) => c.name),
        publishedAt: a.publishedAt || a.createdAt,
        clusterId: a.clusterId,
        sourceCount: a.sourceCount,
      }));
      const evaluated = monitors.map((m) => ({
        ...m,
        evaluation: evaluateTopicMonitor(m.keywords, m.minFactuality, candidates),
      }));
      res.json(evaluated);
    } catch {
      res.status(500).json({ error: "Failed to evaluate monitors" });
    }
  });

  app.post("/api/monitors", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const usage = await storage.getUserUsage(user.id);
      const quota = checkPlanQuota(usage, "monitors");
      if (!quota.allowed) {
        return res.status(403).json({ error: quota.reason, quotaExceeded: true, quota });
      }
      const data = createTopicMonitorSchema.parse(req.body);
      const created = await storage.createMonitor(user.id, data);
      res.status(201).json(created);
    } catch (error: any) {
      res.status(400).json({ error: error.issues?.[0]?.message || error.message || "Failed to create monitor" });
    }
  });

  app.delete("/api/monitors/:id", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      await storage.deleteMonitor(req.params.id, user.id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Failed to delete monitor" });
    }
  });

  app.post("/api/publishers/custom-rss", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const usage = await storage.getUserUsage(user.id);
      const quota = checkPlanQuota(usage, "customFeeds");
      if (!quota.allowed) {
        return res.status(403).json({ error: quota.reason, quotaExceeded: true, quota });
      }

      const parsed = customRssFeedSchema.parse(req.body);
      const urlCheck = validateSafeExternalUrl(parsed.rssUrl);
      if (!urlCheck.safe) {
        return res.status(400).json({ error: `Unsafe RSS URL rejected: ${urlCheck.reason}` });
      }

      const feedParser = new Parser({ timeout: 8000 });
      const feed = await feedParser.parseURL(parsed.rssUrl);
      const slug =
        parsed.name
          .toLowerCase()
          .replace(/[^\w\s-]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 100) +
        "-" +
        Date.now().toString(36).slice(-4);

      const publisher = await storage.createPublisher({
        name: normalizePublisherName(parsed.name),
        slug,
        description: feed.description?.slice(0, 240) || `User-verified RSS wire: ${parsed.name}`,
        logoUrl: null,
        website: feed.link || new URL(parsed.rssUrl).origin,
        rssUrl: parsed.rssUrl,
        biasRating: parsed.biasRating,
        factualityRating: "high",
        ownerName: normalizePublisherName(parsed.name),
        ownerType: "unknown",
        country: parsed.country.toUpperCase().slice(0, 10),
        language: "en",
      });

      let importedCount = 0;
      const cats = await storage.listCategories();
      const defaultCatId = cats[0]?.id ? [cats[0].id] : [];
      for (const item of (feed.items || []).slice(0, 5)) {
        const title = (item.title || "").trim();
        if (title.length < 12) continue;
        const itemSlug = `${slug}-${importedCount}-${Date.now().toString(36)}`;
        const excerpt = (item.contentSnippet || item.summary || title).replace(/\s+/g, " ").trim().slice(0, 320);
        const created = await storage.createArticle(
          {
            publisherId: publisher.id,
            authorId: user.id,
            title,
            slug: itemSlug,
            excerpt,
            bodyHtml: `<p>${excerpt}</p>`,
            sourceUrl: item.link || parsed.rssUrl,
            status: "published",
            bias: parsed.biasRating,
            publishedAt: item.pubDate ? new Date(item.pubDate) : new Date(),
            importanceScore: 50,
            biasHistory: [],
            aiInsights: [],
            corrections: [],
          },
          defaultCatId,
          []
        );
        await storage.publishArticle(created.id, true);
        importedCount++;
      }

      await storage.incrementCustomFeedCount(user.id);
      res.status(201).json({ publisher, importedCount });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Could not parse or verify RSS feed URL" });
    }
  });

  // ==================== MEMBERSHIP, QUOTAS & DATA SOVEREIGNTY ====================

  app.get("/api/billing/plans", async (_req, res) => {
    res.json(Object.values(PLAN_CATALOG));
  });

  app.get("/api/billing/usage", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const usage = await storage.getUserUsage(user.id);
      res.json({ usage, plan: PLAN_CATALOG[usage.tier] });
    } catch {
      res.status(500).json({ error: "Failed to load usage ledger" });
    }
  });

  app.post("/api/billing/plan", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const schema = z.object({ tier: z.enum(["free", "pro", "newsroom"]) });
      const { tier } = schema.parse(req.body);
      const usage = await storage.setUserPlanTier(user.id, tier as PlanTierId);
      res.json({
        usage,
        plan: PLAN_CATALOG[usage.tier],
        evaluationMode: true,
        message: `Workspace switched to ${PLAN_CATALOG[usage.tier].name} (Evaluation Mode — no card billed).`,
      });
    } catch (error: any) {
      res.status(400).json({ error: error.message || "Could not update workspace plan" });
    }
  });

  app.get("/api/account/export", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      const bundle = await storage.exportAllUserData(user.id);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="le-temoin-account-archive.json"`);
      res.json(bundle);
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Could not export user data" });
    }
  });

  app.delete("/api/account", authenticateUser, async (req, res) => {
    try {
      const user = (req as any).user;
      if (user.email === "admin@letemoin.press") {
        return res.status(400).json({ error: "Primary seeded Managing Editor demo account cannot be purged." });
      }
      await storage.deleteUserAndData(user.id);
      res.clearCookie("session_id");
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to purge account" });
    }
  });

  return createServer(app);
}

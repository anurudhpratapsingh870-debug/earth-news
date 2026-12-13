import { useState, useMemo } from "react";
import { Link, useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type DiscoveredSourceItem } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { sanitizeHtmlClient } from "@/lib/sanitize";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import {
  BiasBar,
  BiasChip,
  FactualityChip,
  PublisherAvatar,
  getArticleBiasProps,
} from "@/components/BiasBar";
import { StoryCard } from "@/components/StoryCard";
import { EventIntelligencePanel } from "@/components/EventIntelligencePanel";
import { ContextualPartnerSlot } from "@/components/ContextualPartnerSlot";
import {
  parseDateSafe,
  formatSourceCount,
  estimateReadingMinutes,
} from "@shared/editorial-utils";
import type { ArticleReportType } from "@shared/schema";
import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Share2,
  ExternalLink,
  BookOpen,
  Flag,
  ShieldCheck,
  AlertTriangle,
  Building2,
  Globe2,
  Clock,
  Check,
  Loader2,
  Search,
  Columns3,
  FolderPlus,
  Highlighter,
  Trash2,
  FileCheck2,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

export default function ArticleDetail() {
  const [, params] = useRoute("/article/:id");
  const articleId = params?.id || "";
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [readerMode, setReaderMode] = useState(false);
  const [fontSize, setFontSize] = useState<"small" | "medium" | "large">("medium");
  const [sourceBiasFilter, setSourceBiasFilter] = useState<"all" | "left" | "center" | "right">("all");
  const [sourceSearch, setSourceSearch] = useState("");
  const [copied, setCopied] = useState(false);

  // Reader Error / Bias Report Modal State
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState<ArticleReportType>("factual_error");
  const [reportDetails, setReportDetails] = useState("");
  const [reportEmail, setReportEmail] = useState("");

  // Pin to Dossier & Highlight Capture Modals
  const [pinOpen, setPinOpen] = useState(false);
  const [selectedDossierId, setSelectedDossierId] = useState("");
  const [newDossierTitle, setNewDossierTitle] = useState("");
  const [pinNote, setPinNote] = useState("");

  const [highlightOpen, setHighlightOpen] = useState(false);
  const [quoteText, setQuoteText] = useState("");
  const [highlightNote, setHighlightNote] = useState("");

  const { data: article, isLoading, isError } = useQuery({
    queryKey: ["article", articleId],
    queryFn: () => api.articles.get(articleId),
    enabled: !!articleId,
  });

  const { data: discovered, isLoading: sourcesLoading } = useQuery({
    queryKey: ["article-sources", articleId],
    queryFn: () => api.articles.discoverSources(articleId),
    enabled: !!articleId && !!article,
  });

  const { data: forensics } = useQuery({
    queryKey: ["article-forensics", articleId],
    queryFn: () => api.articles.forensics(articleId),
    enabled: !!articleId && !!article,
  });

  const { data: intelligence } = useQuery({
    queryKey: ["article-intelligence", articleId],
    queryFn: () => api.articles.intelligence(articleId),
    enabled: !!articleId && !!article,
  });

  const { data: dossiers = [] } = useQuery({
    queryKey: ["dossiers"],
    queryFn: () => api.dossiers.list(),
    enabled: !!user,
  });

  const { data: articleHighlights = [] } = useQuery({
    queryKey: ["highlights", articleId],
    queryFn: () => api.highlights.list(articleId),
    enabled: !!user && !!articleId,
  });

  const { data: fullContentData, isLoading: fullContentLoading } = useQuery({
    queryKey: ["article-full-content", articleId],
    queryFn: () => api.articles.getFullContent(articleId),
    enabled: readerMode && !!articleId && !!article?.sourceUrl && !article?.isOriginal,
  });

  const { data: bookmarks = [] } = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api.bookmarks.list(),
    enabled: !!user,
  });

  const primaryCategoryId = article?.categories?.[0]?.id;
  const { data: sameCategoryData } = useQuery({
    queryKey: ["articles-by-category", primaryCategoryId],
    queryFn: () => api.articles.listByCategory(primaryCategoryId!, 4),
    enabled: !!primaryCategoryId,
  });

  const { data: samePublisherData } = useQuery({
    queryKey: ["articles-by-publisher", article?.publisherId],
    queryFn: () => api.articles.listByPublisher(article!.publisherId, 4),
    enabled: !!article?.publisherId,
  });

  const isBookmarked = useMemo(
    () => bookmarks.some((b) => b.id === articleId),
    [bookmarks, articleId]
  );

  const bookmarkMutation = useMutation({
    mutationFn: async () => {
      if (!user) {
        throw new Error("Please sign in to save articles to your archive.");
      }
      if (isBookmarked) {
        await api.bookmarks.remove(articleId);
        return false;
      } else {
        await api.bookmarks.add(articleId);
        return true;
      }
    },
    onSuccess: (nowSaved) => {
      queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
      toast({
        title: nowSaved ? "Saved to archive" : "Removed from archive",
        description: nowSaved
          ? "You can revisit this story anytime under Saved Stories."
          : "Dispatch removed from your saved list.",
      });
    },
    onError: (err: any) => {
      toast({ title: "Notice", description: err.message });
    },
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      api.articles.report(articleId, {
        reportType,
        details: reportDetails.trim(),
        reporterEmail: reportEmail.trim() || undefined,
      }),
    onSuccess: () => {
      toast({
        title: "Report submitted to Managing Editor Desk",
        description: "Our verification editors will audit your note and log any necessary correction.",
      });
      setReportOpen(false);
      setReportDetails("");
      setReportEmail("");
    },
    onError: (err: any) => {
      toast({ title: "Could not submit report", description: err.message, variant: "destructive" });
    },
  });

  const pinMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please sign in to save stories into Research Dossiers.");
      let targetId = selectedDossierId;
      if (!targetId && newDossierTitle.trim()) {
        const created = await api.dossiers.create({
          title: newDossierTitle.trim(),
          description: `Case dossier started from ${article?.publisher?.name || "Le Témoin"}`,
          tags: article?.categories?.map((c) => c.name).slice(0, 3) || [],
        });
        targetId = created.id;
      }
      if (!targetId) throw new Error("Select a dossier or enter a new dossier title.");
      return api.dossiers.pin(targetId, articleId, pinNote.trim());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      toast({ title: "Pinned to Research Dossier", description: "Story and analyst note added to your dossier." });
      setPinOpen(false);
      setPinNote("");
      setNewDossierTitle("");
    },
    onError: (err: any) => {
      toast({ title: "Could not pin to dossier", description: err.message, variant: "destructive" });
    },
  });

  const highlightMutation = useMutation({
    mutationFn: () => api.highlights.create({ articleId, quoteText: quoteText.trim(), note: highlightNote.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["highlights", articleId] });
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      toast({ title: "Excerpt captured", description: "Your attributed quote and annotation are saved." });
      setHighlightOpen(false);
      setQuoteText("");
      setHighlightNote("");
    },
    onError: (err: any) => {
      toast({ title: "Could not save highlight", description: err.message, variant: "destructive" });
    },
  });

  const deleteHighlightMutation = useMutation({
    mutationFn: (id: string) => api.highlights.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["highlights", articleId] });
      toast({ title: "Highlight removed" });
    },
  });

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      api.articles.share(articleId, "copy").catch(() => {});
      toast({ title: "Link copied", description: "Story Hub link copied to your clipboard." });
    } catch {
      toast({ title: "Copy failed", description: "Please copy the address from your browser bar." });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <MainNav />
        <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
          <Skeleton className="h-6 w-36 rounded-sm" />
          <Skeleton className="h-12 w-3/4 rounded-sm" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-4">
              <Skeleton className="aspect-[16/9] w-full rounded-sm" />
              <Skeleton className="h-40 w-full rounded-sm" />
            </div>
            <div className="lg:col-span-4 space-y-4">
              <Skeleton className="h-64 w-full rounded-sm" />
              <Skeleton className="h-64 w-full rounded-sm" />
            </div>
          </div>
        </main>
        <NewsFooter />
      </div>
    );
  }

  if (isError || !article) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <MainNav />
        <main className="flex-1 max-w-xl mx-auto px-4 py-20 text-center space-y-4">
          <h1 className="font-display text-3xl font-bold">Dispatch Not Found</h1>
          <p className="text-sm text-muted-foreground">
            This story may have been archived or its address is incorrect.
          </p>
          <Link href="/">
            <Button className="rounded-sm text-xs uppercase tracking-wider">Return to À la Une</Button>
          </Link>
        </main>
        <NewsFooter />
      </div>
    );
  }

  const pubDate = parseDateSafe(article.publishedAt ?? article.createdAt);
  const updatedDate = parseDateSafe(article.updatedAt);
  const isOriginal = article.isOriginal || article.publisher?.slug === "le-temoin";
  const categoryName = article.categories?.[0]?.name || "World";
  const corrections = article.corrections ?? [];
  const readingHtml =
    readerMode && fullContentData?.fullContent
      ? fullContentData.fullContent
      : article.fullContent || article.bodyHtml;
  const safeHtml = sanitizeHtmlClient(readingHtml);
  const readMins = estimateReadingMinutes(safeHtml || article.excerpt);

  // Real cluster bias: prefer live discovered sources, else article.clusterBias
  const biasSummary = discovered
    ? {
        leftPercent: discovered.bias_distribution.left ?? (discovered.is_single_source && article.bias === "left" ? 100 : 0),
        centerPercent: discovered.bias_distribution.center ?? (discovered.is_single_source && article.bias === "center" ? 100 : 0),
        rightPercent: discovered.bias_distribution.right ?? (discovered.is_single_source && article.bias === "right" ? 100 : 0),
        isSingleSource: discovered.is_single_source,
        singleSourceBias: article.bias,
        totalSources: discovered.total_sources,
      }
    : {
        ...getArticleBiasProps(article.bias, article.clusterBias),
        totalSources: article.sourceCount ?? article.clusterBias?.total ?? 1,
      };

  const allSources: DiscoveredSourceItem[] = discovered?.sources ?? [];
  const filteredSources = allSources.filter((src) => {
    if (sourceBiasFilter !== "all" && src.bias !== sourceBiasFilter) return false;
    if (sourceSearch.trim()) {
      const q = sourceSearch.toLowerCase();
      return (
        (src.publisher || "").toLowerCase().includes(q) ||
        (src.title || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const framing = discovered?.framing_comparison;
  const hasFramingComparison = Boolean(
    framing &&
      [framing.left, framing.center, framing.right].filter(
        (item) => item && typeof item.title === "string" && item.title.trim().length > 0
      ).length >= 2
  );

  const fontSizeClass =
    fontSize === "small"
      ? "text-[15px] leading-[1.72]"
      : fontSize === "large"
      ? "text-[20px] leading-[1.82]"
      : "text-[17px] leading-[1.78]";

  const insideCategory = (sameCategoryData?.articles ?? []).filter((a) => a.id !== article.id).slice(0, 3);
  const moreFromPublisher = (samePublisherData?.articles ?? []).filter((a) => a.id !== article.id).slice(0, 3);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1260px] w-full mx-auto px-4 sm:px-6 pt-6 pb-12">
        {/* Top Breadcrumb & Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b border-border">
          <div className="flex items-center gap-3 text-xs">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> À la Une
            </Link>
            <span aria-hidden="true" className="text-border">/</span>
            <Link
              href={`/?category=${encodeURIComponent(article.categories?.[0]?.slug || "")}`}
              className="font-bold uppercase tracking-[0.1em] text-primary hover:underline"
            >
              {categoryName}
            </Link>
            {isOriginal && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-foreground text-background text-[10px] font-semibold uppercase tracking-[0.08em] rounded-[2px]">
                <ShieldCheck className="w-3 h-3" /> Le Témoin Original
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={readerMode ? "default" : "outline"}
              size="sm"
              onClick={() => setReaderMode((v) => !v)}
              className="h-8 rounded-sm text-xs gap-1.5"
              data-testid="button-toggle-reader-mode"
            >
              <BookOpen className="w-3.5 h-3.5" />
              {readerMode ? "Exit Print Reader" : "Print Reader Mode"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => bookmarkMutation.mutate()}
              disabled={bookmarkMutation.isPending}
              className="h-8 rounded-sm text-xs gap-1.5"
              data-testid="button-bookmark-article"
            >
              {isBookmarked ? (
                <BookmarkCheck className="w-3.5 h-3.5 text-primary" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" />
              )}
              {isBookmarked ? "Saved" : "Save"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (!user) {
                  toast({ title: "Sign in required", description: "Sign in to build Research Dossiers and export briefs." });
                  return;
                }
                if (!selectedDossierId && dossiers[0]) setSelectedDossierId(dossiers[0].id);
                setPinOpen(true);
              }}
              className="h-8 rounded-sm text-xs gap-1.5"
              data-testid="button-pin-dossier"
            >
              <FolderPlus className="w-3.5 h-3.5 text-primary" /> Pin to Dossier
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (!user) {
                  toast({ title: "Sign in required", description: "Sign in to capture attributed excerpt highlights." });
                  return;
                }
                const sel = window.getSelection()?.toString().trim() || "";
                if (sel.length >= 10) setQuoteText(sel.slice(0, 600));
                else if (article?.excerpt) setQuoteText(article.excerpt);
                setHighlightOpen(true);
              }}
              className="h-8 rounded-sm text-xs gap-1.5"
              data-testid="button-capture-highlight"
            >
              <Highlighter className="w-3.5 h-3.5" /> Highlight
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              className="h-8 rounded-sm text-xs gap-1.5"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Share2 className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Share"}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setReportOpen(true)}
              className="h-8 rounded-sm text-xs gap-1.5 text-muted-foreground hover:text-foreground"
              data-testid="button-report-error"
            >
              <Flag className="w-3.5 h-3.5" /> Report Issue
            </Button>
          </div>
        </div>

        {/* Transparent Editorial Corrections Notice (Top of Story) */}
        {corrections.length > 0 && (
          <div
            role="note"
            aria-label="Editorial corrections and updates"
            className="mb-6 border border-border border-t-2 border-t-primary bg-card p-4 rounded-[2px]"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-primary mb-2">
              <AlertTriangle className="w-4 h-4" />
              Corrections &amp; Clarifications Log ({corrections.length})
            </div>
            <ul className="space-y-2">
              {corrections.map((c) => {
                const cDate = parseDateSafe(c.correctedAt);
                return (
                  <li key={c.id} className="text-sm font-reading text-foreground/90">
                    <span className="font-mono-tabular text-[11px] text-muted-foreground mr-2">
                      [{cDate ? format(cDate, "dd MMM yyyy, HH:mm") : "Updated"}]
                    </span>
                    {c.note}
                    <span className="text-xs text-muted-foreground ml-1.5">— {c.correctedBy}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Headline & Byline Header */}
        <header className="mb-8 max-w-4xl">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.12] tracking-[-0.02em] text-foreground mb-4">
            {article.title}
          </h1>
          <p className="font-reading text-lg sm:text-xl text-muted-foreground leading-relaxed mb-5">
            {article.excerpt}
          </p>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 border-y border-border text-xs">
            <div className="flex items-center gap-2.5">
              <PublisherAvatar name={article.publisher?.name || "LT"} bias={article.bias} size="sm" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground">{article.publisher?.name}</span>
                  <BiasChip bias={article.bias} size="xs" />
                  <FactualityChip rating={article.publisher?.factualityRating} />
                </div>
                {article.author?.displayName && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    By <span className="font-medium text-foreground">{article.author.displayName}</span>
                    {isOriginal ? " · Verified Staff Correspondent" : " · Indexed Wire Desk"}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-muted-foreground font-mono-tabular ml-auto">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {readMins} min read
              </span>
              {pubDate && (
                <time dateTime={pubDate.toISOString()}>
                  Published {format(pubDate, "dd MMM yyyy · HH:mm")}
                </time>
              )}
              {updatedDate && pubDate && updatedDate.getTime() - pubDate.getTime() > 120_000 && (
                <span>Updated {formatDistanceToNow(updatedDate, { addSuffix: true })}</span>
              )}
            </div>
          </div>
        </header>

        {/* Main 2-Column Broadsheet Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left 8 Columns: Story Content / Reader + Verbatim Framing Comparison + Coverage Table */}
          <div className="lg:col-span-8 space-y-10">
            {/* Hero Image with Caption & Credit */}
            {article.heroImageUrl && (
              <figure className="space-y-2">
                <div className="overflow-hidden border border-border bg-muted aspect-[16/9]">
                  <img
                    src={article.heroImageUrl}
                    alt={article.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                {(article.heroImageCaption || article.heroImageCredit) && (
                  <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground border-b border-border/70 pb-2">
                    <span className="font-reading italic">{article.heroImageCaption}</span>
                    {article.heroImageCredit && (
                      <span className="font-mono-tabular text-[11px] uppercase tracking-wider">
                        Credit: {article.heroImageCredit}
                      </span>
                    )}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Print Reader Controls (when active) */}
            {readerMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border border-foreground/25 bg-secondary/50 rounded-[2px]">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-foreground">
                  Archival Print Reader
                </span>
                <div className="flex items-center gap-1.5" role="group" aria-label="Reading text size">
                  {(["small", "medium", "large"] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setFontSize(sz)}
                      className={`px-2.5 py-1 text-xs rounded-[2px] border capitalize ${
                        fontSize === sz
                          ? "bg-foreground text-background border-foreground font-semibold"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Article Body (Sanitized HTML in Source Serif 4) */}
            <section
              aria-label="Article text"
              className={`${
                readerMode
                  ? "p-6 sm:p-10 border border-border bg-card rounded-[2px] max-w-[70ch]"
                  : "max-w-[70ch]"
              }`}
            >
              {fullContentLoading ? (
                <div className="py-8 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" /> Extracting full article text safely...
                </div>
              ) : (
                <div
                  className={`font-reading ${fontSizeClass} text-foreground/95 space-y-4 editorial-dropcap [&_p]:mb-4 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-3 [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-bold [&_h3]:mt-6 [&_h3]:mb-2 [&_blockquote]:border-y [&_blockquote]:border-border [&_blockquote]:py-3 [&_blockquote]:my-5 [&_blockquote]:px-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-primary [&_a]:underline`}
                  dangerouslySetInnerHTML={{ __html: safeHtml }}
                />
              )}

              {article.sourceUrl && (
                <div className="mt-6 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted-foreground">
                    Original dispatch published by <strong className="text-foreground">{article.publisher?.name}</strong>
                  </span>
                  <a
                    href={article.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-primary hover:underline"
                  >
                    Read at Source <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              {articleHighlights.length > 0 && (
                <div className="mt-6 pt-5 border-t border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground flex items-center gap-1.5">
                      <Highlighter className="w-3.5 h-3.5 text-primary" /> Your Captured Excerpts ({articleHighlights.length})
                    </h3>
                    <Link href="/dossiers" className="text-xs font-semibold text-primary hover:underline">
                      Open Dossiers
                    </Link>
                  </div>
                  <div className="space-y-2.5">
                    {articleHighlights.map((h) => (
                      <div key={h.id} className="border border-border bg-secondary/40 p-3 rounded-[2px] flex items-start justify-between gap-3">
                        <div className="space-y-1 text-xs">
                          <blockquote className="font-reading italic text-foreground">“{h.quoteText}”</blockquote>
                          {h.note && <p className="text-muted-foreground">Note: {h.note}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteHighlightMutation.mutate(h.id)}
                          aria-label="Delete highlight"
                          className="text-muted-foreground hover:text-destructive p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Visual Story Intelligence: What Happened, Claims Matrix, Timeline, Coverage & Map */}
            {intelligence && <EventIntelligencePanel report={intelligence} />}

            {/* Deterministic Story Forensics & Rhetoric Transparency Audit */}
            {forensics && (
              <section aria-label="Story Forensics and Evidence Consensus" className="border border-border bg-card p-5 sm:p-6 rounded-[2px] space-y-5" data-testid="section-story-forensics">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                  <div>
                    <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-primary">
                      Deterministic Claim Verification · Zero AI Guessing
                    </p>
                    <h2 className="font-display text-2xl font-bold flex items-center gap-2 mt-0.5">
                      <FileCheck2 className="w-5 h-5 text-primary" />
                      {intelligence ? "Factuality Weighting & Rhetoric Audit" : "Consensus vs. Contested Framing"}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
                    <span className="px-2.5 py-1 border border-border bg-secondary/50 font-semibold rounded-[2px]">
                      {forensics.evidenceQualityLabel}
                    </span>
                    <span className="text-muted-foreground">
                      {forensics.highFactualitySources}/{forensics.totalSources} High-Factuality ({forensics.highFactualityPercent}%)
                    </span>
                  </div>
                </div>

                {/* Factuality-Weighted vs Raw Spectrum Notice */}
                {forensics.totalSources >= 2 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 border border-border/70 bg-secondary/25 rounded-[2px] text-xs">
                    <div className="space-y-1.5">
                      <p className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground flex items-center gap-1">
                        <BarChart3 className="w-3.5 h-3.5 text-primary" /> Factuality-Weighted Spectrum
                      </p>
                      <BiasBar
                        leftPercent={forensics.factualityWeightedBias.leftPercent}
                        centerPercent={forensics.factualityWeightedBias.centerPercent}
                        rightPercent={forensics.factualityWeightedBias.rightPercent}
                        height="sm"
                        showLabels
                      />
                    </div>
                    <p className="text-muted-foreground leading-relaxed self-center">
                      Weights wire services &amp; Very High Factuality outlets higher than mixed/opinion commentary to prevent false equivalency.
                    </p>
                  </div>
                )}

                {/* Consensus Claims List (only shown as fallback if intelligence payload absent) */}
                {!intelligence && forensics.consensusClaims.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
                      Corroborated Statements Across Outlets
                    </h3>
                    <ul className="space-y-3">
                      {forensics.consensusClaims.map((claim, idx) => (
                        <li key={idx} className="p-3.5 border border-border/80 bg-background rounded-[2px] space-y-2">
                          <div className="flex items-start gap-2.5">
                            <span className="font-mono-tabular text-xs font-bold text-primary mt-0.5">
                              0{idx + 1}
                            </span>
                            <p className="text-sm font-reading leading-relaxed text-foreground">
                              {claim.statement}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pl-6 text-[11px]">
                            <span className="font-mono-tabular uppercase tracking-wider text-muted-foreground">
                              {claim.confidence === "cross_camp"
                                ? "Cross-Camp Consensus:"
                                : claim.corroborationCount > 1
                                ? `Corroborated (${claim.corroborationCount}):`
                                : "Reported by:"}
                            </span>
                            {claim.supportingOutlets.map((s, si) => (
                              <span key={si} className="inline-flex items-center gap-1 font-medium text-foreground">
                                {s.publisher}
                                <BiasChip bias={s.bias} size="xs" />
                              </span>
                            ))}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Rhetoric & Sourcing Audit */}
                {forensics.sourceAudits.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-border">
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
                      Sourcing &amp; Rhetoric Transparency Audit
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                            <th className="py-2 pr-3 text-left font-semibold">Outlet</th>
                            <th className="py-2 px-3 text-right font-semibold">Quotes</th>
                            <th className="py-2 px-3 text-right font-semibold">Data Points</th>
                            <th className="py-2 px-3 text-left font-semibold">Attribution</th>
                            <th className="py-2 pl-3 text-left font-semibold">Headline/Copy Tone</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60 font-mono-tabular">
                          {forensics.sourceAudits.map((aud) => (
                            <tr key={aud.articleId}>
                              <td className="py-2 pr-3 font-sans font-semibold text-foreground">
                                {aud.publisher}
                              </td>
                              <td className="py-2 px-3 text-right">{aud.namedQuotesCount}</td>
                              <td className="py-2 px-3 text-right">{aud.numericFactsCount}</td>
                              <td className="py-2 px-3 font-sans capitalize">{aud.attributionDensity}</td>
                              <td className="py-2 pl-3 font-sans">
                                <span className="capitalize">{aud.toneSignal.replace(/_/g, "-")}</span>
                                {aud.loadedTermsFound.length > 0 && (
                                  <span className="text-[11px] text-amber-800 dark:text-amber-300 ml-1.5">
                                    ({aud.loadedTermsFound.slice(0, 2).join(", ")})
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Verbatim Left / Center / Right Headline Framing Comparison */}
            {hasFramingComparison && framing && (
              <section aria-label="Verbatim headline framing comparison" className="pt-2">
                <div className="broadsheet-double-rule mb-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-bold flex items-center gap-2">
                      <Columns3 className="w-5 h-5 text-primary" />
                      How Each Side Frames This Story
                    </h2>
                    <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                      Verbatim Headlines
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(
                    [
                      { key: "left", label: "Left Perspective", item: framing.left, accent: "border-t-[hsl(var(--bias-left))]" },
                      { key: "center", label: "Center Perspective", item: framing.center, accent: "border-t-[hsl(var(--bias-center))]" },
                      { key: "right", label: "Right Perspective", item: framing.right, accent: "border-t-[hsl(var(--bias-right))]" },
                    ] as const
                  ).map((col) => (
                    <div
                      key={col.key}
                      className={`border border-border border-t-[3px] ${col.accent} bg-card p-4 rounded-[2px] flex flex-col justify-between`}
                    >
                      <div>
                        <p className="text-[10px] font-sans font-bold uppercase tracking-[0.12em] text-muted-foreground mb-2">
                          {col.label}
                        </p>
                        {col.item ? (
                          <>
                            <p className="font-display text-base font-bold leading-snug text-foreground mb-2">
                              “{col.item.title}”
                            </p>
                            <p className="text-xs font-reading text-muted-foreground line-clamp-3">
                              {col.item.excerpt}
                            </p>
                          </>
                        ) : (
                          <p className="text-xs italic text-muted-foreground py-4">
                            No verified {col.key}-leaning outlet has published coverage on this cluster yet.
                          </p>
                        )}
                      </div>
                      {col.item && (
                        <div className="mt-4 pt-3 border-t border-border/70 flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground truncate">
                            {col.item.publisher}
                          </span>
                          {col.item.id ? (
                            <Link href={`/article/${col.item.id}`} className="text-primary font-medium hover:underline shrink-0">
                              Open
                            </Link>
                          ) : (
                            <a
                              href={col.item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary font-medium hover:underline shrink-0 inline-flex items-center gap-1"
                            >
                              Source <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Verbatim Attributed Cross-Desk Facts (No AI Hallucinations) */}
            {discovered && discovered.key_facts.length > 0 && (
              <section aria-label="Key reported facts" className="border border-border bg-card p-5 rounded-[2px]">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-border">
                  <h2 className="font-display text-xl font-bold">Verified Source Excerpts</h2>
                  <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                    Directly Attributed
                  </span>
                </div>
                <ul className="space-y-3.5">
                  {discovered.key_facts.map((kf, i) => (
                    <li key={i} className="text-sm font-reading leading-relaxed flex gap-3">
                      <span className="font-mono-tabular text-xs font-bold text-primary mt-0.5">
                        0{i + 1}
                      </span>
                      <div className="space-y-1">
                        <p className="text-foreground/95">{kf.fact}</p>
                        <div className="flex items-center gap-2 text-xs font-sans">
                          <span className="font-semibold text-muted-foreground">— {kf.publisher}</span>
                          <BiasChip bias={kf.bias} size="xs" />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Full Source Coverage Table */}
            <section aria-label="Coverage across newsrooms">
              <div className="broadsheet-double-rule mb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-2xl font-bold">
                    Coverage Ledger ({formatSourceCount(biasSummary.totalSources)})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={sourceSearch}
                        onChange={(e) => setSourceSearch(e.target.value)}
                        placeholder="Filter outlets..."
                        aria-label="Filter covering outlets"
                        className="h-8 pl-8 w-44 text-xs rounded-sm bg-card"
                      />
                    </div>
                    <div className="flex items-center border border-border rounded-[2px] overflow-hidden bg-card">
                      {(["all", "left", "center", "right"] as const).map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setSourceBiasFilter(b)}
                          className={`px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                            sourceBiasFilter === b
                              ? "bg-foreground text-background"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {sourcesLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-24 w-full rounded-sm" />
                  ))}
                </div>
              ) : filteredSources.length === 0 ? (
                <div className="p-6 border border-border bg-card rounded-[2px] text-center text-sm text-muted-foreground">
                  No covering sources match the current spectrum or search filter.
                </div>
              ) : (
                <div className="divide-y divide-border border border-border bg-card rounded-[2px]">
                  {filteredSources.map((src, idx) => {
                    const srcDate = parseDateSafe(src.published_at);
                    return (
                      <div key={`${src.publisher}-${idx}`} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-muted/30 transition-colors">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <PublisherAvatar name={src.publisher} bias={src.bias} size="sm" />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-foreground">{src.publisher}</span>
                              <BiasChip bias={src.bias} size="xs" />
                              <FactualityChip rating={src.factuality} />
                              {src.ownerName && (
                                <span className="text-[11px] text-muted-foreground">
                                  Owner: {src.ownerName}
                                </span>
                              )}
                            </div>
                            <p className="font-display text-base font-bold leading-snug text-foreground">
                              {src.title}
                            </p>
                            {src.excerpt && (
                              <p className="text-xs font-reading text-muted-foreground line-clamp-2">
                                {src.excerpt}
                              </p>
                            )}
                            {srcDate && (
                              <p className="font-mono-tabular text-[11px] text-muted-foreground">
                                {formatDistanceToNow(srcDate, { addSuffix: true })}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          {src.id && src.id !== article.id ? (
                            <Link href={`/article/${src.id}`}>
                              <Button variant="outline" size="sm" className="h-8 rounded-sm text-xs">
                                Read Hub
                              </Button>
                            </Link>
                          ) : null}
                          {src.url && src.url.startsWith("http") && (
                            <a href={src.url} target="_blank" rel="noopener noreferrer">
                              <Button variant="ghost" size="sm" className="h-8 rounded-sm text-xs gap-1">
                                Source <ExternalLink className="w-3 h-3" />
                              </Button>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Privacy-Preserving Desk-Contextual Partner Placement */}
            <ContextualPartnerSlot deskSlug={article.categories?.[0]?.slug || "default"} />
          </div>

          {/* Right 4 Columns: Spectrum Breakdown + Unlocked Factuality & Ownership Dossier */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Cluster Bias Distribution Box */}
            <div className="border border-border bg-card p-5 rounded-[2px] space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-border">
                <h2 className="text-xs font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                  Coverage Distribution
                </h2>
                <span className="font-mono-tabular text-xs text-muted-foreground">
                  {formatSourceCount(biasSummary.totalSources)}
                </span>
              </div>

              <BiasBar
                leftPercent={biasSummary.leftPercent}
                centerPercent={biasSummary.centerPercent}
                rightPercent={biasSummary.rightPercent}
                isSingleSource={biasSummary.isSingleSource}
                singleSourceBias={biasSummary.singleSourceBias}
                height="lg"
                showLabels
                showMajority
              />

              {biasSummary.isSingleSource ? (
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Currently reported by a single indexed newsroom. As corroborating dispatches
                  arrive, cross-spectrum metrics update automatically.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border/70">
                  {allSources.slice(0, 10).map((s, i) => (
                    <PublisherAvatar key={`${s.publisher}-${i}`} name={s.publisher} bias={s.bias} size="xs" />
                  ))}
                </div>
              )}
            </div>

            {/* Unlocked Publisher Factuality & Ownership Dossier (Zero Paywalls!) */}
            <div className="border border-border bg-card p-5 rounded-[2px] space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-border">
                <h2 className="text-xs font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                  Source &amp; Ownership Dossier
                </h2>
                <Link href="/publishers" className="text-[11px] font-semibold text-primary hover:underline">
                  Full Atlas
                </Link>
              </div>

              <div className="flex items-center gap-3">
                <PublisherAvatar name={article.publisher?.name || "LT"} bias={article.bias} size="md" />
                <div>
                  <h3 className="font-display text-lg font-bold leading-tight">
                    {article.publisher?.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {article.publisher?.description || "Indexed international newsroom"}
                  </p>
                </div>
              </div>

              <dl className="divide-y divide-border/70 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Editorial Lean</dt>
                  <dd><BiasChip bias={article.publisher?.biasRating || article.bias} size="xs" /></dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Factuality Rating</dt>
                  <dd>
                    {article.publisher?.factualityRating ? (
                      <FactualityChip rating={article.publisher.factualityRating} />
                    ) : (
                      <span className="font-medium text-foreground">Standard Review</span>
                    )}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> Ownership
                  </dt>
                  <dd className="font-semibold text-foreground text-right">
                    {article.publisher?.ownerName || "Independent"}
                    {article.publisher?.ownerType && (
                      <span className="block text-[10px] font-normal uppercase tracking-wider text-muted-foreground">
                        {article.publisher.ownerType}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground inline-flex items-center gap-1">
                    <Globe2 className="w-3.5 h-3.5" /> Jurisdiction
                  </dt>
                  <dd className="font-mono-tabular font-medium text-foreground">
                    {article.publisher?.country || "GLOBAL"} · {(article.publisher?.language || "en").toUpperCase()}
                  </dd>
                </div>
              </dl>

              {article.publisher?.website && (
                <a
                  href={article.publisher.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center py-2 border border-border hover:border-foreground/40 text-xs font-semibold uppercase tracking-wider rounded-[2px] transition-colors"
                >
                  Inspect Publisher Website
                </a>
              )}
            </div>

            {/* Accountability & Editorial Charter Box */}
            <div className="border border-foreground/20 bg-secondary/45 p-5 rounded-[2px] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em]">
                <ShieldCheck className="w-4 h-4 text-primary" />
                Accountability Guarantee
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Spot an inaccuracy, misattributed quote, or questionable bias tag? Submit a formal
                note directly to our Managing Editor review queue.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReportOpen(true)}
                  className="rounded-sm text-xs h-8 bg-card"
                >
                  <Flag className="w-3.5 h-3.5 mr-1.5" /> Flag an Issue
                </Button>
                <Link href="/methodology" className="text-xs font-semibold text-primary hover:underline">
                  Editorial Charter
                </Link>
              </div>
            </div>
          </aside>
        </div>

        {/* Bottom Contextual Recirculation: Inside [Desk] & More from [Publisher] */}
        {(insideCategory.length > 0 || moreFromPublisher.length > 0) && (
          <div className="mt-14 pt-8 border-t border-border space-y-12">
            {insideCategory.length > 0 && (
              <section>
                <div className="broadsheet-double-rule mb-5 flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold">Inside {categoryName}</h2>
                  <Link
                    href={`/?category=${encodeURIComponent(article.categories?.[0]?.slug || "")}`}
                    className="text-xs font-semibold uppercase tracking-wider text-primary hover:underline"
                  >
                    View Desk
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {insideCategory.map((a) => (
                    <StoryCard key={a.id} article={a} variant="featured" />
                  ))}
                </div>
              </section>
            )}

            {moreFromPublisher.length > 0 && (
              <section>
                <div className="broadsheet-double-rule mb-5">
                  <h2 className="font-display text-2xl font-bold">
                    More from {article.publisher?.name}
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {moreFromPublisher.map((a) => (
                    <StoryCard key={a.id} article={a} variant="featured" />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Reader Error / Bias Report Modal */}
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card border-foreground/20">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Report an Error or Bias Concern
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Submissions go directly to the Managing Editor desk. Verified corrections are
              published transparently at the top of the dispatch.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              reportMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="report-type" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Issue Category
              </Label>
              <Select
                value={reportType}
                onValueChange={(v) => setReportType(v as ArticleReportType)}
              >
                <SelectTrigger id="report-type" className="rounded-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="factual_error">Factual Error or Misquote</SelectItem>
                  <SelectItem value="bias_concern">Bias Classification Dispute</SelectItem>
                  <SelectItem value="missing_context">Missing Primary Context</SelectItem>
                  <SelectItem value="broken_source">Broken or Misattributed Source</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-details" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Specific Evidence or Clarification (min. 10 characters)
              </Label>
              <Textarea
                id="report-details"
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe the discrepancy and cite any primary record or URL..."
                required
                minLength={10}
                rows={4}
                className="rounded-sm text-sm"
                data-testid="textarea-report-details"
              />
            </div>

            {!user && (
              <div className="space-y-1.5">
                <Label htmlFor="report-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Your Email (optional, for editorial follow-up)
                </Label>
                <Input
                  id="report-email"
                  type="email"
                  value={reportEmail}
                  onChange={(e) => setReportEmail(e.target.value)}
                  placeholder="reader@example.com"
                  className="rounded-sm"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                className="rounded-sm text-xs font-semibold uppercase tracking-wider"
                disabled={reportMutation.isPending || reportDetails.trim().length < 10}
                data-testid="button-submit-report"
              >
                {reportMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Submit to Review Desk
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pin to Research Dossier Dialog */}
      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card border-foreground/20">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Pin Dispatch to Research Dossier
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Save this dispatch alongside an analyst note for Obsidian, Notion, CSV, or Print citation exports.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              pinMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            {dossiers.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Existing Dossier
                </Label>
                <Select value={selectedDossierId} onValueChange={setSelectedDossierId}>
                  <SelectTrigger className="rounded-sm">
                    <SelectValue placeholder="Choose a dossier or create new below..." />
                  </SelectTrigger>
                  <SelectContent>
                    {dossiers.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.title} ({d.items.length})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-dossier-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Or Start New Dossier
              </Label>
              <Input
                id="new-dossier-title"
                value={newDossierTitle}
                onChange={(e) => {
                  setNewDossierTitle(e.target.value);
                  if (e.target.value.trim()) setSelectedDossierId("");
                }}
                placeholder="e.g. European Energy Sovereign Risk"
                className="rounded-sm"
                data-testid="input-pin-new-dossier"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pin-note" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Analyst Synthesis Note
              </Label>
              <Textarea
                id="pin-note"
                value={pinNote}
                onChange={(e) => setPinNote(e.target.value)}
                placeholder="Why does this source matter? Note ownership, framing, or policy dates..."
                rows={3}
                className="rounded-sm text-sm"
                data-testid="textarea-pin-note"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setPinOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-sm text-xs font-semibold uppercase tracking-wider" disabled={pinMutation.isPending} data-testid="button-confirm-pin-dossier">
                {pinMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Pin to Dossier
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Capture Excerpt Highlight Dialog */}
      <Dialog open={highlightOpen} onOpenChange={setHighlightOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card border-foreground/20">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Capture Attributed Excerpt
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Save a verbatim passage with source attribution for your Dossiers and account archive.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              highlightMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="quote-text" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Quoted Passage (min. 10 characters)
              </Label>
              <Textarea
                id="quote-text"
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                rows={3}
                required
                minLength={10}
                className="rounded-sm text-sm font-reading"
                data-testid="textarea-highlight-quote"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="highlight-note" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Context Note (optional)
              </Label>
              <Input
                id="highlight-note"
                value={highlightNote}
                onChange={(e) => setHighlightNote(e.target.value)}
                placeholder="e.g. Corroborated across Geneva annexes"
                className="rounded-sm"
                data-testid="input-highlight-note"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setHighlightOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-sm text-xs font-semibold uppercase tracking-wider" disabled={highlightMutation.isPending || quoteText.trim().length < 10} data-testid="button-save-highlight">
                {highlightMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Save Excerpt
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <NewsFooter />
    </div>
  );
}

import { useState, useEffect, useMemo } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { sanitizeHtmlClient } from "@/lib/sanitize";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasChip, FactualityChip } from "@/components/BiasBar";
import { parseDateSafe } from "@shared/editorial-utils";
import type { ArticleWithDetails, Publisher, Category, ArticleReport } from "@shared/schema";
import { format } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import {
  ShieldCheck,
  BarChart3,
  ClipboardCheck,
  Flag,
  Newspaper,
  Building2,
  FolderKanban,
  Users,
  Radio,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Trash2,
  Plus,
  Search,
  AlertTriangle,
  ExternalLink,
  Loader2,
  GitBranch,
  TrendingUp,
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
import { useToast } from "@/hooks/use-toast";

type AdminTab =
  | "overview"
  | "review"
  | "reports"
  | "articles"
  | "publishers"
  | "categories"
  | "users"
  | "wire"
  | "readiness";

export default function AdminDashboard() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [authOpen, setAuthOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [articleSearch, setArticleSearch] = useState("");
  const [articleStatusFilter, setArticleStatusFilter] = useState("all");
  const [publisherSearch, setPublisherSearch] = useState("");

  // Revision modal
  const [revisionArticle, setRevisionArticle] = useState<ArticleWithDetails | null>(null);
  const [revisionNotes, setRevisionNotes] = useState("");

  // Correction modal (works from Articles or Reports)
  const [correctionTarget, setCorrectionTarget] = useState<{ id: string; title: string; reportId?: string } | null>(null);
  const [correctionText, setCorrectionText] = useState("");

  // Publisher modal
  const [pubModalOpen, setPubModalOpen] = useState(false);
  const [editingPub, setEditingPub] = useState<Publisher | null>(null);
  const [pubForm, setPubForm] = useState({
    name: "",
    slug: "",
    description: "",
    website: "",
    rssUrl: "",
    biasRating: "center",
    factualityRating: "high",
    ownerName: "",
    ownerType: "corporation",
    country: "US",
    language: "en",
  });

  // Category form
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catDesc, setCatDesc] = useState("");

  // System settings state
  const [fetchCountry, setFetchCountry] = useState("GLOBAL");
  const [fetchLanguage, setFetchLanguage] = useState("en");

  // Cluster audit & reassign modal
  const [clusterTarget, setClusterTarget] = useState<ArticleWithDetails | null>(null);
  const [clusterInput, setClusterInput] = useState("");

  // Monetization & sustainability modeling controls
  const [modelReaders, setModelReaders] = useState(50000);
  const [modelTier1Share, setModelTier1Share] = useState(55);
  const [modelProConversion, setModelProConversion] = useState(1.5);

  const isAdmin = !!user && user.role === "admin";

  // Queries — ALL hooks declared unconditionally above any early return!
  const { data: stats } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api.admin.stats(),
    enabled: isAdmin,
  });

  const { data: allArticlesData } = useQuery({
    queryKey: ["admin-articles"],
    queryFn: () => api.articles.list({ status: "all", limit: 200 }),
    enabled: isAdmin,
  });

  const { data: reports = [] } = useQuery({
    queryKey: ["admin-reports"],
    queryFn: () => api.admin.reports(),
    enabled: isAdmin,
  });

  const { data: publishers = [] } = useQuery({
    queryKey: ["publishers"],
    queryFn: () => api.publishers.list(),
    enabled: isAdmin,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
    enabled: isAdmin,
  });

  const { data: usersList = [] } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api.admin.users(),
    enabled: isAdmin,
  });

  const { data: wireHealth = [] } = useQuery({
    queryKey: ["admin-wire-health"],
    queryFn: () => api.admin.wireHealth(),
    enabled: isAdmin,
  });

  const { data: sysSettings } = useQuery({
    queryKey: ["system-settings"],
    queryFn: () => api.settings.get(),
    enabled: isAdmin,
  });

  const { data: readiness } = useQuery({
    queryKey: ["admin-readiness", modelReaders, modelTier1Share, modelProConversion],
    queryFn: () =>
      api.monetizationReadiness({
        readers: modelReaders,
        tier1Share: modelTier1Share,
        proConversion: modelProConversion,
      }),
    enabled: isAdmin && activeTab === "readiness",
  });

  useEffect(() => {
    if (sysSettings) {
      setFetchCountry(sysSettings.fetchCountry || "GLOBAL");
      setFetchLanguage(sysSettings.fetchLanguage || "en");
    }
  }, [sysSettings]);

  const allArticles = allArticlesData?.articles ?? [];
  const existingClusterIds = useMemo(
    () =>
      Array.from(
        new Set(allArticles.map((a) => a.clusterId).filter((c): c is string => Boolean(c)))
      ).sort(),
    [allArticles]
  );
  const reviewQueue = useMemo(
    () => allArticles.filter((a) => a.status === "review"),
    [allArticles]
  );
  const openReports = useMemo(
    () => reports.filter((r) => r.status === "open" || r.status === "reviewed"),
    [reports]
  );

  const filteredArticles = useMemo(() => {
    return allArticles.filter((a) => {
      if (articleStatusFilter !== "all" && a.status !== articleStatusFilter) return false;
      if (articleSearch.trim()) {
        const q = articleSearch.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          (a.publisher?.name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allArticles, articleStatusFilter, articleSearch]);

  const filteredPublishers = useMemo(() => {
    if (!publisherSearch.trim()) return publishers;
    const q = publisherSearch.toLowerCase();
    return publishers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.ownerName || "").toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q)
    );
  }, [publishers, publisherSearch]);

  // Mutations
  const approveMutation = useMutation({
    mutationFn: (id: string) => api.articles.approve(id),
    onSuccess: (art) => {
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      toast({
        title: "Approved & Published",
        description: `“${art.title}” is now live on À la Une.`,
      });
    },
    onError: (err: any) => toast({ title: "Approval failed", description: err.message, variant: "destructive" }),
  });

  const revisionMutation = useMutation({
    mutationFn: () => api.articles.requestRevision(revisionArticle!.id, revisionNotes.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: "Revision requested", description: "Returned to journalist with your notes." });
      setRevisionArticle(null);
      setRevisionNotes("");
    },
    onError: (err: any) => toast({ title: "Failed", description: err.message, variant: "destructive" }),
  });

  const correctionMutation = useMutation({
    mutationFn: async () => {
      await api.articles.addCorrection(correctionTarget!.id, correctionText.trim());
      if (correctionTarget?.reportId) {
        await api.admin.updateReport(correctionTarget.reportId, {
          status: "resolved",
          resolutionNote: `Published correction: ${correctionText.trim()}`,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: "Correction published", description: "Logged permanently at the top of the story." });
      setCorrectionTarget(null);
      setCorrectionText("");
    },
    onError: (err: any) => toast({ title: "Correction failed", description: err.message, variant: "destructive" }),
  });

  const updateReportMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ArticleReport["status"] }) =>
      api.admin.updateReport(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: "Report status updated" });
    },
  });

  const deleteArticleMutation = useMutation({
    mutationFn: (id: string) => api.articles.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: "Article deleted" });
    },
  });

  const savePublisherMutation = useMutation({
    mutationFn: () =>
      editingPub
        ? api.publishers.update(editingPub.id, pubForm)
        : api.publishers.create(pubForm),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["publishers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: editingPub ? "Publisher updated" : "Publisher added to registry" });
      setPubModalOpen(false);
      setEditingPub(null);
    },
    onError: (err: any) => toast({ title: "Save failed", description: err.message, variant: "destructive" }),
  });

  const deletePublisherMutation = useMutation({
    mutationFn: (id: string) => api.publishers.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["publishers"] });
      toast({ title: "Publisher removed" });
    },
    onError: (err: any) => toast({ title: "Cannot remove publisher", description: err.message, variant: "destructive" }),
  });

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      api.categories.create({
        name: catName.trim(),
        slug: (catSlug.trim() || catName.toLowerCase().replace(/[^a-z0-9]+/g, "-")).replace(/^-|-$/g, ""),
        description: catDesc.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      toast({ title: "Desk created" });
    },
    onError: (err: any) => toast({ title: "Failed", description: err.message, variant: "destructive" }),
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => api.categories.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      toast({ title: "Desk deleted" });
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ id, role, status }: { id: string; role?: "admin" | "editor" | "reader"; status?: "active" | "inactive" | "suspended" }) =>
      api.admin.updateUser(id, { role, status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast({ title: "Account updated" });
    },
    onError: (err: any) => toast({ title: "Update failed", description: err.message, variant: "destructive" }),
  });

  const wireSyncMutation = useMutation({
    mutationFn: () => api.admin.wireSync(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["admin-wire-health"] });
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({ title: "Wire sync complete", description: res.message });
    },
    onError: (err: any) => toast({ title: "Wire sync failed", description: err.message, variant: "destructive" }),
  });

  const saveSettingsMutation = useMutation({
    mutationFn: () => api.settings.update({ fetchCountry, fetchLanguage }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-settings"] });
      toast({ title: "Edition wire settings saved" });
    },
    onError: (err: any) => toast({ title: "Save failed", description: err.message, variant: "destructive" }),
  });

  const reassignClusterMutation = useMutation({
    mutationFn: ({ id, clusterId }: { id: string; clusterId: string | null }) =>
      api.admin.reassignCluster(id, clusterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["briefing"] });
      queryClient.invalidateQueries({ queryKey: ["atlas"] });
      toast({
        title: "Cluster assignment updated",
        description: "Story clustering and visual intelligence metrics updated.",
      });
      setClusterTarget(null);
      setClusterInput("");
    },
    onError: (err: any) => toast({ title: "Cluster update failed", description: err.message, variant: "destructive" }),
  });

  const openAddPublisher = () => {
    setEditingPub(null);
    setPubForm({
      name: "",
      slug: "",
      description: "",
      website: "",
      rssUrl: "",
      biasRating: "center",
      factualityRating: "high",
      ownerName: "",
      ownerType: "corporation",
      country: "US",
      language: "en",
    });
    setPubModalOpen(true);
  };

  const openEditPublisher = (p: Publisher) => {
    setEditingPub(p);
    setPubForm({
      name: p.name,
      slug: p.slug,
      description: p.description || "",
      website: p.website || "",
      rssUrl: p.rssUrl || "",
      biasRating: p.biasRating || "center",
      factualityRating: p.factualityRating || "high",
      ownerName: p.ownerName || "",
      ownerType: p.ownerType || "corporation",
      country: p.country || "US",
      language: p.language || "en",
    });
    setPubModalOpen(true);
  };

  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: any; badge?: number }> = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "review", label: "Review Desk", icon: ClipboardCheck, badge: reviewQueue.length },
    { id: "reports", label: "Error Reports", icon: Flag, badge: openReports.length },
    { id: "articles", label: "Articles", icon: Newspaper },
    { id: "publishers", label: "Publishers", icon: Building2 },
    { id: "categories", label: "Desks", icon: FolderKanban },
    { id: "users", label: "Staff & Users", icon: Users },
    { id: "wire", label: "Wire & Edition", icon: Radio },
    { id: "readiness", label: "Readiness & Revenue", icon: TrendingUp },
  ];

  const biasChartData = stats
    ? [
        { name: "Left", count: stats.biasBreakdown.left, fill: "#1E4D8C" },
        { name: "Center", count: stats.biasBreakdown.center, fill: "#585D68" },
        { name: "Right", count: stats.biasBreakdown.right, fill: "#A61C1C" },
      ]
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        {authLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-12 w-80 rounded-sm" />
            <Skeleton className="h-72 w-full rounded-sm" />
          </div>
        ) : !isAdmin ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto my-12 space-y-4">
            <ShieldCheck className="w-8 h-8 mx-auto text-primary" />
            <h1 className="font-display text-2xl font-bold">Managing Editor Console</h1>
            <p className="text-sm font-reading text-muted-foreground">
              {user
                ? "Restricted to Managing Editors (Admin). Use the demo Managing Editor account to inspect the review desk, error reports, and wire controls."
                : "Sign in as Managing Editor (admin@letemoin.press) to approve stories, manage corrections, and audit wire feeds."}
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In as Managing Editor
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Console Header */}
            <header className="broadsheet-double-rule pb-4 border-b border-border flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
                  Editorial Governance &amp; Wire Operations
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
                  Managing Editor Console
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => wireSyncMutation.mutate()}
                  disabled={wireSyncMutation.isPending}
                  className="rounded-sm text-xs bg-card gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${wireSyncMutation.isPending ? "animate-spin" : ""}`} />
                  Sync Wire Feeds
                </Button>
                <Link href="/dashboard">
                  <Button size="sm" className="rounded-sm text-xs uppercase tracking-wider">
                    Open Studio
                  </Button>
                </Link>
              </div>
            </header>

            {/* Horizontal Section Tabs */}
            <nav aria-label="Admin sections" className="flex items-center gap-1 overflow-x-auto border-b border-border pb-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[2px] border transition-colors ${
                      active
                        ? "bg-foreground text-background border-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted"
                    }`}
                    data-testid={`tab-admin-${item.id}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span
                        className={`ml-1 px-1.5 py-0.5 text-[10px] font-mono-tabular rounded-[2px] ${
                          active ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* TAB 1: OVERVIEW & ANALYTICS */}
            {activeTab === "overview" && stats && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Published Dispatches", value: stats.publishedArticles, sub: `${stats.totalArticles} total indexed` },
                    { label: "Awaiting Review", value: stats.reviewQueueCount, sub: `${stats.draftArticles} drafts in progress`, highlight: stats.reviewQueueCount > 0 },
                    { label: "Open Error Reports", value: stats.openReportsCount, sub: "Reader accountability queue", highlight: stats.openReportsCount > 0 },
                    { label: "Indexed Newsrooms", value: stats.totalPublishers, sub: `${stats.totalUsers} registered accounts` },
                  ].map((kpi) => (
                    <div key={kpi.label} className="border border-border bg-card p-5 rounded-[2px]">
                      <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                        {kpi.label}
                      </p>
                      <p className={`font-display text-3xl font-bold font-mono-tabular mt-1 ${kpi.highlight ? "text-primary" : "text-foreground"}`}>
                        {kpi.value}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">{kpi.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 border border-border bg-card p-5 rounded-[2px]">
                    <h2 className="font-display text-lg font-bold mb-4">Published Spectrum Balance</h2>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={biasChartData}>
                          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                            {biasChartData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.fill} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="lg:col-span-7 border border-border bg-card p-5 rounded-[2px]">
                    <h2 className="font-display text-lg font-bold mb-4">Dispatches by Editorial Desk</h2>
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stats.categoryBreakdown.slice(0, 8)}>
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar dataKey="count" fill="#141413" radius={[2, 2, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: EDITORIAL REVIEW DESK */}
            {activeTab === "review" && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold">
                    Editorial Review Queue ({reviewQueue.length})
                  </h2>
                </div>

                {reviewQueue.length === 0 ? (
                  <div className="border border-border bg-card p-12 text-center rounded-[2px] text-sm text-muted-foreground">
                    No dispatches are currently awaiting Managing Editor approval.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {reviewQueue.map((art) => {
                      const chk = art.verificationChecklist;
                      return (
                        <div key={art.id} className="border border-foreground/25 bg-card p-6 rounded-[2px] space-y-4">
                          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="px-2 py-0.5 bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-700/25 font-bold uppercase text-[10px] rounded-[2px]">
                                  Awaiting Sign-Off
                                </span>
                                <BiasChip bias={art.bias} size="xs" />
                                <span className="text-muted-foreground">
                                  Filed by <strong className="text-foreground">{art.author?.displayName}</strong> · {art.publisher?.name}
                                </span>
                              </div>
                              <h3 className="font-display text-2xl font-bold">{art.title}</h3>
                              <p className="font-reading text-sm text-muted-foreground">{art.excerpt}</p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setRevisionArticle(art)}
                                className="rounded-sm text-xs gap-1.5"
                              >
                                <XCircle className="w-3.5 h-3.5" /> Request Revision
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => approveMutation.mutate(art.id)}
                                disabled={approveMutation.isPending}
                                className="rounded-sm text-xs font-semibold uppercase tracking-wider gap-1.5"
                                data-testid={`button-approve-${art.id}`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Publish
                              </Button>
                            </div>
                          </div>

                          {/* Journalist Verification Checklist Audit */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            {[
                              { ok: chk?.sourcesCited, label: "Sources Cited" },
                              { ok: chk?.neutralHeadline, label: "Neutral Headline" },
                              { ok: chk?.biasVerified, label: "Bias Verified" },
                              { ok: chk?.imageCredited, label: "Image Credited" },
                            ].map((item) => (
                              <div
                                key={item.label}
                                className={`px-3 py-2 border rounded-[2px] flex items-center gap-1.5 ${
                                  item.ok
                                    ? "border-emerald-700/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                                    : "border-destructive/30 bg-destructive/5 text-destructive"
                                }`}
                              >
                                {item.ok ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span className="font-medium">{item.label}</span>
                              </div>
                            ))}
                          </div>

                          <div
                            className="p-4 border border-border bg-background/60 rounded-[2px] font-reading text-sm leading-relaxed max-h-48 overflow-y-auto [&_p]:mb-2"
                            dangerouslySetInnerHTML={{ __html: sanitizeHtmlClient(art.bodyHtml) }}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: READER ERROR REPORTS */}
            {activeTab === "reports" && (
              <section className="space-y-4">
                <h2 className="font-display text-2xl font-bold">
                  Reader Error &amp; Bias Reports ({reports.length})
                </h2>

                {reports.length === 0 ? (
                  <div className="border border-border bg-card p-12 text-center rounded-[2px] text-sm text-muted-foreground">
                    No reader reports filed yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border border border-border bg-card rounded-[2px]">
                    {reports.map((rep) => {
                      const d = parseDateSafe(rep.createdAt);
                      return (
                        <div key={rep.id} className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-[2px] ${
                                  rep.status === "open"
                                    ? "bg-primary/15 text-primary border border-primary/30"
                                    : rep.status === "resolved"
                                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {rep.status}
                              </span>
                              <span className="font-mono-tabular uppercase text-[10px] text-muted-foreground">
                                {rep.reportType.replace("_", " ")}
                              </span>
                              <span className="font-mono-tabular text-[11px] text-muted-foreground">
                                {d ? format(d, "dd MMM yyyy · HH:mm") : ""}
                              </span>
                            </div>
                            <Link
                              href={`/article/${rep.articleId}`}
                              className="font-display text-lg font-bold hover:text-primary inline-flex items-center gap-1"
                            >
                              {rep.articleTitle || rep.articleId} <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                            <p className="font-reading text-sm text-foreground/90">{rep.details}</p>
                            {rep.resolutionNote && (
                              <p className="text-xs text-muted-foreground italic">
                                Resolution: {rep.resolutionNote}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              onClick={() =>
                                setCorrectionTarget({
                                  id: rep.articleId,
                                  title: rep.articleTitle || rep.articleId,
                                  reportId: rep.id,
                                })
                              }
                              className="h-8 rounded-sm text-xs"
                            >
                              Log Correction &amp; Resolve
                            </Button>
                            {rep.status === "open" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => updateReportMutation.mutate({ id: rep.id, status: "dismissed" })}
                                className="h-8 rounded-sm text-xs"
                              >
                                Dismiss
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: ARTICLES LEDGER */}
            {activeTab === "articles" && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-72">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={articleSearch}
                      onChange={(e) => setArticleSearch(e.target.value)}
                      placeholder="Search headline or publisher..."
                      className="pl-9 h-9 rounded-sm bg-card text-xs"
                    />
                  </div>
                  <select
                    value={articleStatusFilter}
                    onChange={(e) => setArticleStatusFilter(e.target.value)}
                    className="h-9 px-3 text-xs border border-border bg-card rounded-sm"
                  >
                    <option value="all">All Statuses ({allArticles.length})</option>
                    <option value="published">Published</option>
                    <option value="review">In Review</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div className="overflow-x-auto border border-border bg-card rounded-[2px]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-secondary/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="p-3">Headline</th>
                        <th className="p-3">Publisher</th>
                        <th className="p-3">Cluster</th>
                        <th className="p-3">Bias</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredArticles.slice(0, 60).map((art) => (
                        <tr key={art.id} className="hover:bg-muted/30">
                          <td className="p-3 max-w-md">
                            <Link href={`/article/${art.id}`} className="font-display font-bold text-sm hover:text-primary line-clamp-1">
                              {art.title}
                            </Link>
                          </td>
                          <td className="p-3 text-muted-foreground whitespace-nowrap">{art.publisher?.name}</td>
                          <td className="p-3 font-mono-tabular text-[11px] text-muted-foreground max-w-[140px] truncate">
                            {art.clusterId ? art.clusterId.replace(/^cluster-/, "") : "Solo"}
                          </td>
                          <td className="p-3"><BiasChip bias={art.bias} size="xs" /></td>
                          <td className="p-3 font-mono-tabular uppercase text-[10px]">{art.status}</td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                            {art.status !== "published" && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] rounded-sm"
                                onClick={() => approveMutation.mutate(art.id)}
                              >
                                Publish
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] rounded-sm gap-1"
                              data-testid={`button-cluster-${art.id}`}
                              onClick={() => {
                                setClusterTarget(art);
                                setClusterInput(art.clusterId || "");
                              }}
                            >
                              <GitBranch className="w-3 h-3" />
                              Cluster
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] rounded-sm"
                              onClick={() => setCorrectionTarget({ id: art.id, title: art.title })}
                            >
                              Correct
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-destructive hover:text-destructive rounded-sm"
                              aria-label={`Delete ${art.title}`}
                              onClick={() => deleteArticleMutation.mutate(art.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 5: PUBLISHERS REGISTRY */}
            {activeTab === "publishers" && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-72">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={publisherSearch}
                      onChange={(e) => setPublisherSearch(e.target.value)}
                      placeholder="Filter publishers..."
                      className="pl-9 h-9 rounded-sm bg-card text-xs"
                    />
                  </div>
                  <Button onClick={openAddPublisher} size="sm" className="rounded-sm text-xs gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> Add Publisher
                  </Button>
                </div>

                <div className="overflow-x-auto border border-border bg-card rounded-[2px]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-secondary/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="p-3">Newsroom</th>
                        <th className="p-3">Lean</th>
                        <th className="p-3">Factuality</th>
                        <th className="p-3">Owner</th>
                        <th className="p-3">Country</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredPublishers.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/30">
                          <td className="p-3 font-semibold">{p.name}</td>
                          <td className="p-3"><BiasChip bias={p.biasRating} size="xs" /></td>
                          <td className="p-3"><FactualityChip rating={p.factualityRating} /></td>
                          <td className="p-3 text-muted-foreground">{p.ownerName || "—"}</td>
                          <td className="p-3 font-mono-tabular">{p.country}</td>
                          <td className="p-3 text-right space-x-1.5">
                            <Button variant="outline" size="sm" className="h-7 text-[11px] rounded-sm" onClick={() => openEditPublisher(p)}>
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-destructive rounded-sm"
                              aria-label={`Delete ${p.name}`}
                              onClick={() => deletePublisherMutation.mutate(p.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 6: DESKS (CATEGORIES) */}
            {activeTab === "categories" && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    createCategoryMutation.mutate();
                  }}
                  className="lg:col-span-4 border border-border bg-card p-5 rounded-[2px] space-y-3 h-fit"
                >
                  <h2 className="font-display text-lg font-bold">Add Editorial Desk</h2>
                  <div className="space-y-1">
                    <Label htmlFor="cat-name" className="text-xs">Desk Name *</Label>
                    <Input
                      id="cat-name"
                      value={catName}
                      onChange={(e) => {
                        setCatName(e.target.value);
                        setCatSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
                      }}
                      required
                      className="rounded-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cat-slug" className="text-xs">Slug</Label>
                    <Input id="cat-slug" value={catSlug} onChange={(e) => setCatSlug(e.target.value)} className="rounded-sm font-mono-tabular text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cat-desc" className="text-xs">Description</Label>
                    <Input id="cat-desc" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} className="rounded-sm" />
                  </div>
                  <Button type="submit" disabled={createCategoryMutation.isPending} className="w-full rounded-sm text-xs uppercase tracking-wider">
                    Create Desk
                  </Button>
                </form>

                <div className="lg:col-span-8 divide-y divide-border border border-border bg-card rounded-[2px]">
                  {categories.map((c: Category) => (
                    <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-display font-bold text-base">{c.name}</p>
                        <p className="text-xs text-muted-foreground font-mono-tabular">/{c.slug} {c.description ? `· ${c.description}` : ""}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive rounded-sm"
                        onClick={() => deleteCategoryMutation.mutate(c.id)}
                        aria-label={`Delete desk ${c.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TAB 7: STAFF & USERS */}
            {activeTab === "users" && (
              <section className="overflow-x-auto border border-border bg-card rounded-[2px]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-secondary/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3">Account</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Dispatches</th>
                      <th className="p-3 text-right">Governance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-muted/30">
                        <td className="p-3">
                          <p className="font-semibold text-foreground">{u.profile?.displayName || u.email}</p>
                          <p className="text-muted-foreground font-mono-tabular">{u.email}</p>
                        </td>
                        <td className="p-3">
                          <select
                            aria-label={`Role for ${u.email}`}
                            value={u.role}
                            onChange={(e) =>
                              updateUserMutation.mutate({
                                id: u.id,
                                role: e.target.value as "admin" | "editor" | "reader",
                              })
                            }
                            className="h-8 px-2 border border-border bg-background rounded-sm text-xs"
                          >
                            <option value="reader">Subscriber (Reader)</option>
                            <option value="editor">Senior Journalist (Editor)</option>
                            <option value="admin">Managing Editor (Admin)</option>
                          </select>
                        </td>
                        <td className="p-3 font-mono-tabular uppercase text-[10px]">{u.status}</td>
                        <td className="p-3 font-mono-tabular">{u.articleCount ?? 0}</td>
                        <td className="p-3 text-right">
                          {u.id !== user.id && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px] rounded-sm"
                              onClick={() =>
                                updateUserMutation.mutate({
                                  id: u.id,
                                  status: u.status === "active" ? "suspended" : "active",
                                })
                              }
                            >
                              {u.status === "active" ? "Suspend" : "Restore"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* TAB 8: WIRE HEALTH & GLOBAL EDITION SETTINGS */}
            {activeTab === "wire" && (
              <section className="space-y-6">
                <div className="border border-border bg-card p-5 rounded-[2px] flex flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-wrap items-end gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="edition-country" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Wire Edition Region
                      </Label>
                      <select
                        id="edition-country"
                        value={fetchCountry}
                        onChange={(e) => setFetchCountry(e.target.value)}
                        className="h-9 px-3 border border-border bg-background rounded-sm text-xs"
                      >
                        <option value="GLOBAL">Global International</option>
                        <option value="US">United States</option>
                        <option value="UK">United Kingdom</option>
                        <option value="EU">European Union</option>
                        <option value="IN">India</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="edition-lang" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Language
                      </Label>
                      <select
                        id="edition-lang"
                        value={fetchLanguage}
                        onChange={(e) => setFetchLanguage(e.target.value)}
                        className="h-9 px-3 border border-border bg-background rounded-sm text-xs"
                      >
                        <option value="en">English</option>
                        <option value="fr">Français</option>
                      </select>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => saveSettingsMutation.mutate()}
                      disabled={saveSettingsMutation.isPending}
                      className="h-9 rounded-sm text-xs uppercase tracking-wider"
                    >
                      Save Wire Config
                    </Button>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => wireSyncMutation.mutate()}
                    disabled={wireSyncMutation.isPending}
                    className="h-9 rounded-sm text-xs gap-1.5"
                    data-testid="button-trigger-wire-sync"
                  >
                    {wireSyncMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Sync All Active Feeds Now
                  </Button>
                </div>

                <div className="overflow-x-auto border border-border bg-card rounded-[2px]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-secondary/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="p-3">Wire Publisher</th>
                        <th className="p-3">Region</th>
                        <th className="p-3">Lean</th>
                        <th className="p-3">Health</th>
                        <th className="p-3">Last Synced</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {wireHealth.map((w) => {
                        const d = parseDateSafe(w.lastFetchedAt);
                        return (
                          <tr key={w.publisherId} className="hover:bg-muted/30">
                            <td className="p-3 font-semibold">{w.publisherName}</td>
                            <td className="p-3 font-mono-tabular">{w.country}</td>
                            <td className="p-3"><BiasChip bias={w.bias} size="xs" /></td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-[2px] ${
                                  w.status === "healthy"
                                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                    : w.status === "degraded"
                                    ? "bg-amber-500/15 text-amber-900 dark:text-amber-300"
                                    : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {w.status} {w.failCount > 0 ? `(${w.failCount} fails)` : ""}
                              </span>
                            </td>
                            <td className="p-3 font-mono-tabular text-muted-foreground">
                              {d ? format(d, "dd MMM · HH:mm") : "Pending sync"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* TAB 9: CONTEXTUAL REVENUE & SUSTAINABILITY READINESS */}
            {activeTab === "readiness" && (
              <section className="space-y-6" data-testid="section-admin-readiness">
                <div className="border border-foreground/20 bg-secondary/40 p-5 rounded-[2px] flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <p className="text-[10px] font-mono-tabular uppercase tracking-[0.16em] text-primary font-semibold">
                      Illustrative Unit-Economics Model · Non-Tracking Charter
                    </p>
                    <h2 className="font-display text-2xl font-bold">
                      Free-Access &amp; Privacy-Preserving Sustainability
                    </h2>
                    <p className="text-xs font-reading text-muted-foreground leading-relaxed">
                      Models how Le Témoin funds 100% free Story Hubs, Claim Audits, and Daily Briefings using
                      desk-contextual partner placements (zero behavioral or bias targeting) plus optional Analyst Pro workspaces.
                    </p>
                  </div>
                </div>

                {/* Scenario Parameters */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-border bg-card p-5 rounded-[2px]">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <Label htmlFor="model-readers" className="font-semibold">Monthly Active Readers</Label>
                      <span className="font-mono-tabular font-bold">{modelReaders.toLocaleString()}</span>
                    </div>
                    <input
                      id="model-readers"
                      type="range"
                      min={10000}
                      max={250000}
                      step={5000}
                      value={modelReaders}
                      onChange={(e) => setModelReaders(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <Label htmlFor="model-tier1" className="font-semibold">US/UK/EU Mix (%)</Label>
                      <span className="font-mono-tabular font-bold">{modelTier1Share}% Tier-1 / {100 - modelTier1Share}% Global</span>
                    </div>
                    <input
                      id="model-tier1"
                      type="range"
                      min={10}
                      max={95}
                      step={5}
                      value={modelTier1Share}
                      onChange={(e) => setModelTier1Share(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs">
                      <Label htmlFor="model-pro" className="font-semibold">Analyst Workspace Conversion</Label>
                      <span className="font-mono-tabular font-bold">{modelProConversion.toFixed(1)}%</span>
                    </div>
                    <input
                      id="model-pro"
                      type="range"
                      min={0}
                      max={5}
                      step={0.5}
                      value={modelProConversion}
                      onChange={(e) => setModelProConversion(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                </div>

                {readiness && (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        {
                          label: "Blended Contextual RPM",
                          value: `$${readiness.model.blendedContextualRpmUsd.toFixed(2)}`,
                          sub: `${readiness.model.monthlyPageviews.toLocaleString()} est. monthly views`,
                        },
                        {
                          label: "Contextual Desk Revenue",
                          value: `$${readiness.model.estimatedContextualAdRevenueUsd.toLocaleString()}`,
                          sub: "Topic & region matched only",
                        },
                        {
                          label: "Analyst Pro Revenue",
                          value: `$${readiness.model.estimatedProMembershipRevenueUsd.toLocaleString()}`,
                          sub: `Total est. $${readiness.model.totalEstimatedRevenueUsd.toLocaleString()}/mo`,
                        },
                        {
                          label: "Break-Even Readers",
                          value: readiness.model.breakEvenReadersAtCurrentMix.toLocaleString(),
                          sub: `Est. infra cost $${readiness.model.estimatedInfraCostUsd.toLocaleString()}/mo`,
                        },
                      ].map((kpi) => (
                        <div key={kpi.label} className="border border-border bg-card p-5 rounded-[2px]">
                          <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                            {kpi.label}
                          </p>
                          <p className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular mt-1">
                            {kpi.value}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">{kpi.sub}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                      <div className="lg:col-span-6 border border-border bg-card p-5 rounded-[2px] space-y-3">
                        <h3 className="font-display text-lg font-bold">Live Contextual Desk Inventory</h3>
                        <p className="text-xs text-muted-foreground">{readiness.model.assumptionsNote}</p>
                        <table className="w-full text-xs">
                          <thead className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                            <tr>
                              <th className="py-2 text-left">Editorial Desk</th>
                              <th className="py-2 text-right">Published Dispatches</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border font-mono-tabular">
                            {readiness.contextualInventoryByDesk.map((row) => (
                              <tr key={row.desk}>
                                <td className="py-2 font-sans font-semibold">{row.desk}</td>
                                <td className="py-2 text-right">{row.dispatches}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="lg:col-span-6 border border-border bg-card p-5 rounded-[2px] space-y-3">
                        <h3 className="font-display text-lg font-bold">Architectural Privacy Guarantees</h3>
                        <ul className="space-y-2.5 text-xs font-reading">
                          {readiness.charterGuarantees.map((g, idx) => (
                            <li key={idx} className="flex items-start gap-2.5 p-2.5 border border-border bg-background rounded-[2px]">
                              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                              <span>{g}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* Request Revision Modal */}
      <Dialog open={!!revisionArticle} onOpenChange={(o) => !o && setRevisionArticle(null)}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">Request Journalist Revision</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Return “{revisionArticle?.title}” to Draft status with specific editorial notes.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              revisionMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <Textarea
              value={revisionNotes}
              onChange={(e) => setRevisionNotes(e.target.value)}
              placeholder="Specify missing source attribution, framing adjustments, or fact checks..."
              rows={4}
              required
              minLength={5}
              className="rounded-sm text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setRevisionArticle(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={revisionMutation.isPending} className="rounded-sm text-xs uppercase tracking-wider">
                Send Back for Revision
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Log Correction Modal */}
      <Dialog open={!!correctionTarget} onOpenChange={(o) => !o && setCorrectionTarget(null)}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">Publish Editorial Correction</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Appends a timestamped, signed correction box to “{correctionTarget?.title}”.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              correctionMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <Textarea
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="State clearly what was clarified or corrected..."
              rows={4}
              required
              minLength={5}
              className="rounded-sm text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setCorrectionTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={correctionMutation.isPending} className="rounded-sm text-xs uppercase tracking-wider">
                Publish Correction
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Publisher Modal */}
      <Dialog open={pubModalOpen} onOpenChange={setPubModalOpen}>
        <DialogContent className="sm:max-w-[520px] rounded-sm bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              {editingPub ? `Edit ${editingPub.name}` : "Add Publisher to Atlas"}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              savePublisherMutation.mutate();
            }}
            className="space-y-3 mt-2"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Name *</Label>
                <Input
                  value={pubForm.name}
                  onChange={(e) =>
                    setPubForm((f) => ({
                      ...f,
                      name: e.target.value,
                      slug: editingPub ? f.slug : e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                    }))
                  }
                  required
                  className="rounded-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Slug *</Label>
                <Input
                  value={pubForm.slug}
                  onChange={(e) => setPubForm((f) => ({ ...f, slug: e.target.value }))}
                  required
                  className="rounded-sm font-mono-tabular text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Bias Lean</Label>
                <select
                  value={pubForm.biasRating}
                  onChange={(e) => setPubForm((f) => ({ ...f, biasRating: e.target.value }))}
                  className="w-full h-9 px-2 border border-input bg-background rounded-sm text-xs"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Factuality</Label>
                <select
                  value={pubForm.factualityRating}
                  onChange={(e) => setPubForm((f) => ({ ...f, factualityRating: e.target.value }))}
                  className="w-full h-9 px-2 border border-input bg-background rounded-sm text-xs"
                >
                  <option value="very_high">Very High</option>
                  <option value="high">High</option>
                  <option value="mixed">Mixed</option>
                  <option value="low">Low</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Owner Name</Label>
                <Input
                  value={pubForm.ownerName}
                  onChange={(e) => setPubForm((f) => ({ ...f, ownerName: e.target.value }))}
                  className="rounded-sm"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Owner Type</Label>
                <select
                  value={pubForm.ownerType}
                  onChange={(e) => setPubForm((f) => ({ ...f, ownerType: e.target.value }))}
                  className="w-full h-9 px-2 border border-input bg-background rounded-sm text-xs"
                >
                  <option value="nonprofit">Nonprofit</option>
                  <option value="corporation">Corporation</option>
                  <option value="government">Public / State</option>
                  <option value="individual">Individual</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Website URL</Label>
                <Input
                  value={pubForm.website}
                  onChange={(e) => setPubForm((f) => ({ ...f, website: e.target.value }))}
                  className="rounded-sm text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">RSS Wire URL</Label>
                <Input
                  value={pubForm.rssUrl}
                  onChange={(e) => setPubForm((f) => ({ ...f, rssUrl: e.target.value }))}
                  className="rounded-sm text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setPubModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savePublisherMutation.isPending} className="rounded-sm text-xs uppercase tracking-wider">
                Save Publisher
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Cluster Audit & Reassign Modal */}
      <Dialog open={!!clusterTarget} onOpenChange={(o) => !o && setClusterTarget(null)}>
        <DialogContent className="sm:max-w-[480px] rounded-sm bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Audit &amp; Reassign Story Cluster
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Move “{clusterTarget?.title}” to a matching multi-source event cluster or split it into a solo dispatch.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!clusterTarget) return;
              reassignClusterMutation.mutate({
                id: clusterTarget.id,
                clusterId: clusterInput.trim() || null,
              });
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="existing-cluster-select" className="text-xs">
                Existing Event Clusters
              </Label>
              <select
                id="existing-cluster-select"
                value={clusterInput}
                onChange={(e) => setClusterInput(e.target.value)}
                className="w-full h-9 px-2 border border-input bg-background rounded-sm text-xs font-mono-tabular"
              >
                <option value="">-- Solo / Unclustered --</option>
                {existingClusterIds.map((cid) => (
                  <option key={cid} value={cid}>
                    {cid}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="custom-cluster-id" className="text-xs">
                Or Enter Custom Cluster ID
              </Label>
              <Input
                id="custom-cluster-id"
                value={clusterInput}
                onChange={(e) => setClusterInput(e.target.value)}
                placeholder="e.g. cluster-india-rbi-upi-corridor"
                className="rounded-sm font-mono-tabular text-xs"
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-sm text-xs"
                disabled={reassignClusterMutation.isPending}
                onClick={() =>
                  clusterTarget &&
                  reassignClusterMutation.mutate({ id: clusterTarget.id, clusterId: null })
                }
              >
                Split Into Solo Story
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="rounded-sm" onClick={() => setClusterTarget(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={reassignClusterMutation.isPending} className="rounded-sm text-xs uppercase tracking-wider">
                  Save Cluster
                </Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

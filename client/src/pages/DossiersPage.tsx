import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasChip, FactualityChip, PublisherAvatar } from "@/components/BiasBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import {
  FolderKanban,
  Plus,
  Download,
  Printer,
  Trash2,
  Quote,
  ArrowUpRight,
  FileText,
  Table2,
  Braces,
  Loader2,
  Sparkles,
  Unlink,
  Pencil,
} from "lucide-react";

function triggerBrowserDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function DossiersPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [authOpen, setAuthOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newTags, setNewTags] = useState("");

  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editTags, setEditTags] = useState("");
  const [exportingFmt, setExportingFmt] = useState<"md" | "csv" | "json" | null>(null);

  const { data: dossiers = [], isLoading: dossiersLoading } = useQuery({
    queryKey: ["dossiers"],
    queryFn: () => api.dossiers.list(),
    enabled: !!user,
  });

  const { data: billingData } = useQuery({
    queryKey: ["billing-usage"],
    queryFn: () => api.billing.usage(),
    enabled: !!user,
  });

  useEffect(() => {
    if (dossiers.length > 0 && (!selectedId || !dossiers.some((d) => d.id === selectedId))) {
      setSelectedId(dossiers[0].id);
    } else if (dossiers.length === 0) {
      setSelectedId(null);
    }
  }, [dossiers, selectedId]);

  const activeDossier = dossiers.find((d) => d.id === selectedId) || null;

  const createMutation = useMutation({
    mutationFn: () =>
      api.dossiers.create({
        title: newTitle.trim(),
        description: newDescription.trim(),
        tags: newTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      setCreateOpen(false);
      setNewTitle("");
      setNewDescription("");
      setNewTags("");
      setSelectedId(created.id);
      toast({ title: "Research Dossier created", description: created.title });
    },
    onError: (err: any) => {
      toast({ title: "Cannot create dossier", description: err.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.dossiers.update(activeDossier!.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        tags: editTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      setEditOpen(false);
      toast({ title: "Dossier notes updated" });
    },
    onError: (err: any) => {
      toast({ title: "Update failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.dossiers.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      toast({ title: "Dossier deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    },
  });

  const unpinMutation = useMutation({
    mutationFn: ({ dossierId, articleId }: { dossierId: string; articleId: string }) =>
      api.dossiers.unpin(dossierId, articleId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      toast({ title: "Story removed from dossier" });
    },
    onError: (err: any) => {
      toast({ title: "Action failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteHighlightMutation = useMutation({
    mutationFn: (highlightId: string) => api.highlights.delete(highlightId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      toast({ title: "Highlight deleted" });
    },
  });

  const handleExport = async (format: "md" | "csv" | "json") => {
    if (!activeDossier) return;
    setExportingFmt(format);
    try {
      const { content, filename } = await api.dossiers.exportFile(activeDossier.id, format);
      const mime =
        format === "md"
          ? "text/markdown;charset=utf-8"
          : format === "csv"
          ? "text/csv;charset=utf-8"
          : "application/json;charset=utf-8";
      triggerBrowserDownload(content, filename, mime);
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      toast({
        title: `Exported ${filename}`,
        description: "Citation dossier downloaded with publisher bias & ownership provenance.",
      });
    } catch (err: any) {
      toast({ title: "Export blocked", description: err.message, variant: "destructive" });
    } finally {
      setExportingFmt(null);
    }
  };

  const openEditModal = () => {
    if (!activeDossier) return;
    setEditTitle(activeDossier.title);
    setEditDescription(activeDossier.description || "");
    setEditTags((activeDossier.tags || []).join(", "));
    setEditOpen(true);
  };

  const usage = billingData?.usage;
  const limits = billingData?.plan.limits;
  const dossierLimitText =
    limits?.maxDossiers === -1
      ? `${usage?.dossiersCount ?? dossiers.length} / Unlimited`
      : `${usage?.dossiersCount ?? dossiers.length} / ${limits?.maxDossiers ?? 2}`;
  const exportLimitText =
    limits?.maxExportsPerMonth === -1
      ? `${usage?.exportsThisMonth ?? 0} / Unlimited`
      : `${usage?.exportsThisMonth ?? 0} / ${limits?.maxExportsPerMonth ?? 5}`;
  const atDossierLimit =
    limits && limits.maxDossiers !== -1 && (usage?.dossiersCount ?? dossiers.length) >= limits.maxDossiers;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <FolderKanban className="w-3.5 h-3.5" /> Analyst Workspace
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Research Dossiers
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Curate multi-source evidence briefs, pair verbatim excerpts with publisher ownership
              metadata, and export citation packs to Obsidian, Notion, or spreadsheets.
            </p>
          </div>

          {user && (
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <div className="border border-border bg-card px-3 py-1.5 rounded-[2px] text-[11px] font-mono-tabular">
                <span className="text-muted-foreground">Dossiers: </span>
                <strong className="text-foreground" data-testid="quota-dossiers">
                  {dossierLimitText}
                </strong>
                <span className="mx-2 text-border">|</span>
                <span className="text-muted-foreground">Exports/mo: </span>
                <strong className="text-foreground" data-testid="quota-exports">
                  {exportLimitText}
                </strong>
              </div>
              <Button
                size="sm"
                onClick={() => setCreateOpen(true)}
                className="rounded-[2px] text-xs font-semibold uppercase tracking-wider gap-1.5"
                data-testid="button-new-dossier"
              >
                <Plus className="w-3.5 h-3.5" /> New Dossier
              </Button>
            </div>
          )}
        </header>

        {authLoading ? (
          <Skeleton className="h-72 w-full rounded-[2px]" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-xl mx-auto space-y-4">
            <FolderKanban className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to build Research Dossiers</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Save cross-spectrum story hubs, attach analyst notes and highlighted excerpts, and
              download portable Markdown, CSV, or JSON briefs. Citizen accounts include 2 active
              dossiers and 5 monthly exports free.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                onClick={() => setAuthOpen(true)}
                className="rounded-[2px] text-xs font-semibold uppercase tracking-wider px-6"
                data-testid="button-dossiers-signin"
              >
                Sign In / Create Account
              </Button>
              <Link href="/membership">
                <Button variant="outline" className="rounded-[2px] text-xs uppercase tracking-wider">
                  Inspect Plan Tiers
                </Button>
              </Link>
            </div>
          </div>
        ) : dossiersLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Skeleton className="lg:col-span-4 h-80 rounded-[2px]" />
            <Skeleton className="lg:col-span-8 h-80 rounded-[2px]" />
          </div>
        ) : (
          <>
            {atDossierLimit && (
              <div className="mb-6 p-3.5 border border-border border-t-2 border-t-primary bg-card rounded-[2px] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs font-reading text-foreground">
                  You have reached the <strong>{billingData?.plan.name}</strong> capacity (
                  {dossierLimitText} dossiers). Switch to Analyst Pro in Evaluation Mode for
                  unlimited research workspaces.
                </p>
                <Link href="/membership">
                  <Button size="sm" variant="outline" className="rounded-[2px] text-xs gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" /> Manage Plan
                  </Button>
                </Link>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Rail: Dossier List */}
              <aside className="lg:col-span-4 space-y-2.5" aria-label="Your research dossiers">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Your Dossiers ({dossiers.length})
                  </h2>
                </div>

                {dossiers.length === 0 ? (
                  <div className="p-6 border border-border bg-card rounded-[2px] text-center space-y-3">
                    <p className="font-display text-lg font-bold">No dossiers yet</p>
                    <p className="text-xs text-muted-foreground">
                      Create your first research brief or pin a story directly from any Story Hub.
                    </p>
                    <Button
                      size="sm"
                      onClick={() => setCreateOpen(true)}
                      className="rounded-[2px] text-xs"
                    >
                      Create First Dossier
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2" data-testid="dossier-list">
                    {dossiers.map((d) => {
                      const active = d.id === activeDossier?.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setSelectedId(d.id)}
                          className={`w-full text-left p-4 border rounded-[2px] transition-colors ${
                            active
                              ? "border-foreground bg-card shadow-xs"
                              : "border-border bg-background hover:bg-card"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-base font-bold leading-snug text-foreground">
                              {d.title}
                            </h3>
                            <span className="font-mono-tabular text-[11px] text-muted-foreground shrink-0">
                              {d.resolvedItems.length} {d.resolvedItems.length === 1 ? "story" : "stories"}
                            </span>
                          </div>
                          {d.description && (
                            <p className="text-xs font-reading text-muted-foreground line-clamp-2 mt-1">
                              {d.description}
                            </p>
                          )}
                          {(d.tags || []).length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2.5">
                              {d.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="px-1.5 py-0.5 text-[10px] font-mono-tabular bg-muted text-muted-foreground rounded-[2px]"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </aside>

              {/* Right Workspace: Selected Dossier Detail */}
              <section className="lg:col-span-8" aria-label="Selected dossier workspace">
                {!activeDossier ? (
                  <div className="p-12 border border-border bg-card rounded-[2px] text-center text-sm text-muted-foreground">
                    Select or create a dossier on the left to review pinned evidence and export briefs.
                  </div>
                ) : (
                  <div className="border border-border bg-card rounded-[2px]">
                    {/* Dossier Header + Actions */}
                    <div className="p-6 border-b border-border space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-primary">
                              Evidence Brief
                            </span>
                            <span className="text-[10px] font-mono-tabular text-muted-foreground">
                              Updated {new Date(activeDossier.updatedAt).toLocaleDateString("en-GB")}
                            </span>
                          </div>
                          <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
                            {activeDossier.title}
                          </h2>
                          {activeDossier.description && (
                            <p className="font-reading text-sm text-muted-foreground leading-relaxed">
                              {activeDossier.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={openEditModal}
                            className="rounded-[2px] text-xs gap-1"
                            aria-label={`Edit dossier "${activeDossier.title}"`}
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => deleteMutation.mutate(activeDossier.id)}
                            disabled={deleteMutation.isPending}
                            className="rounded-[2px] text-xs text-destructive hover:text-destructive gap-1"
                            aria-label={`Delete dossier "${activeDossier.title}"`}
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </Button>
                        </div>
                      </div>

                      {/* Real Export Toolbar */}
                      <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                          <Download className="w-3.5 h-3.5" /> Export Citation Pack:
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleExport("md")}
                            disabled={exportingFmt !== null}
                            className="h-8 rounded-[2px] text-xs gap-1.5 bg-background"
                            data-testid="button-export-md"
                          >
                            {exportingFmt === "md" ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 text-primary" />
                            )}
                            Markdown (.md)
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleExport("csv")}
                            disabled={exportingFmt !== null}
                            className="h-8 rounded-[2px] text-xs gap-1.5 bg-background"
                            data-testid="button-export-csv"
                          >
                            {exportingFmt === "csv" ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Table2 className="w-3.5 h-3.5 text-primary" />
                            )}
                            Spreadsheet (.csv)
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleExport("json")}
                            disabled={exportingFmt !== null}
                            className="h-8 rounded-[2px] text-xs gap-1.5 bg-background"
                            data-testid="button-export-json"
                          >
                            {exportingFmt === "json" ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Braces className="w-3.5 h-3.5 text-primary" />
                            )}
                            JSON Archive
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => window.print()}
                            className="h-8 rounded-[2px] text-xs gap-1.5"
                          >
                            <Printer className="w-3.5 h-3.5" /> Print
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Pinned Stories */}
                    <div className="p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-foreground">
                          Pinned Stories &amp; Source Provenance ({activeDossier.resolvedItems.length})
                        </h3>
                        <Link href="/" className="text-xs text-primary hover:underline">
                          Browse À la Une to pin stories →
                        </Link>
                      </div>

                      {activeDossier.resolvedItems.length === 0 ? (
                        <div className="p-6 border border-dashed border-border rounded-[2px] text-center text-xs text-muted-foreground">
                          No stories pinned yet. Open any story dispatch and click <strong>Pin to Dossier</strong>.
                        </div>
                      ) : (
                        <div className="divide-y divide-border border border-border bg-background rounded-[2px]">
                          {activeDossier.resolvedItems.map((item) => {
                            const pub = item.article.publisher;
                            return (
                              <div key={item.articleId} className="p-4 space-y-2.5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="space-y-1 flex-1 min-w-[220px]">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <PublisherAvatar
                                        name={pub?.name || "LT"}
                                        bias={item.article.bias}
                                        size="xs"
                                      />
                                      <span className="font-semibold text-foreground">
                                        {pub?.name || "Unknown Outlet"}
                                      </span>
                                      <BiasChip bias={item.article.bias} size="xs" />
                                      {pub?.factualityRating && (
                                        <FactualityChip rating={pub.factualityRating} />
                                      )}
                                      {pub?.ownerName && (
                                        <span className="text-[11px] font-mono-tabular text-muted-foreground">
                                          Owner: {pub.ownerName}
                                        </span>
                                      )}
                                    </div>

                                    <Link
                                      href={`/article/${item.article.id}`}
                                      className="font-display text-lg font-bold text-foreground hover:text-primary inline-flex items-center gap-1"
                                    >
                                      {item.article.title}
                                      <ArrowUpRight className="w-4 h-4 shrink-0" />
                                    </Link>
                                  </div>

                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      unpinMutation.mutate({
                                        dossierId: activeDossier.id,
                                        articleId: item.articleId,
                                      })
                                    }
                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive shrink-0"
                                    aria-label={`Remove "${item.article.title}" from dossier`}
                                  >
                                    <Unlink className="w-3.5 h-3.5 mr-1" /> Unpin
                                  </Button>
                                </div>

                                {item.note && (
                                  <div className="p-2.5 bg-secondary/40 border border-border rounded-[2px] text-xs font-reading text-foreground">
                                    <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-muted-foreground block mb-0.5">
                                      Analyst Annotation
                                    </span>
                                    {item.note}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Captured Verbatim Highlights */}
                    <div className="p-6 pt-0 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-foreground flex items-center gap-1.5">
                        <Quote className="w-3.5 h-3.5 text-primary" />
                        Captured Excerpts Across Pinned Stories ({activeDossier.highlights.length})
                      </h3>

                      {activeDossier.highlights.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No excerpt highlights captured yet for stories in this dossier. Use{" "}
                          <strong>Highlight Excerpt</strong> inside any Story Hub.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {activeDossier.highlights.map((hl) => (
                            <div
                              key={hl.id}
                              className="p-3.5 border border-border bg-background rounded-[2px] flex items-start justify-between gap-3"
                            >
                              <div className="space-y-1.5">
                                <blockquote className="font-reading text-sm italic text-foreground">
                                  “{hl.quoteText}”
                                </blockquote>
                                {hl.note && (
                                  <p className="text-xs text-muted-foreground">
                                    Note: <span className="text-foreground">{hl.note}</span>
                                  </p>
                                )}
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                                onClick={() => deleteHighlightMutation.mutate(hl.id)}
                                aria-label="Delete excerpt highlight"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>

      {/* Create Dossier Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-[2px]">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">New Research Dossier</DialogTitle>
            <DialogDescription className="text-xs">
              Organize cross-spectrum dispatches, ownership evidence, and quotes into a portable brief.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              createMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="dossier-title" className="text-xs">
                Dossier Title
              </Label>
              <Input
                id="dossier-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., European Grid & Sovereign Compute Brief"
                className="rounded-[2px] text-sm"
                data-testid="input-dossier-title"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dossier-desc" className="text-xs">
                Research Question / Thesis
              </Label>
              <Textarea
                id="dossier-desc"
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Summarize the verification question or policy hypothesis..."
                className="rounded-[2px] text-sm"
                data-testid="input-dossier-description"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dossier-tags" className="text-xs">
                Tags (comma-separated)
              </Label>
              <Input
                id="dossier-tags"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="ai-governance, trade, energy"
                className="rounded-[2px] text-sm"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                className="rounded-[2px] text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || !newTitle.trim()}
                className="rounded-[2px] text-xs font-semibold uppercase tracking-wider"
                data-testid="button-submit-dossier"
              >
                {createMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Create Dossier
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dossier Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-[2px]">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Edit Dossier Notes</DialogTitle>
            <DialogDescription className="text-xs">
              Refine the dossier title, research thesis, or classification tags.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editTitle.trim()) return;
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-dossier-title" className="text-xs">
                Title
              </Label>
              <Input
                id="edit-dossier-title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="rounded-[2px] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-dossier-desc" className="text-xs">
                Thesis / Summary
              </Label>
              <Textarea
                id="edit-dossier-desc"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="rounded-[2px] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-dossier-tags" className="text-xs">
                Tags
              </Label>
              <Input
                id="edit-dossier-tags"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                className="rounded-[2px] text-sm"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                className="rounded-[2px] text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={updateMutation.isPending || !editTitle.trim()}
                className="rounded-[2px] text-xs"
              >
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

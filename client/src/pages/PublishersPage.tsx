import { useState, useMemo } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasChip, FactualityChip, PublisherAvatar } from "@/components/BiasBar";
import type { Publisher } from "@shared/schema";
import {
  Search,
  LayoutGrid,
  Grid3X3,
  ExternalLink,
  Building2,
  Globe2,
  X,
  Newspaper,
  Rss,
  Loader2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

const FACTUALITY_ROWS = [
  { key: "very_high", label: "Very High" },
  { key: "high", label: "High" },
  { key: "mixed", label: "Mixed" },
  { key: "low", label: "Low" },
] as const;

const BIAS_COLS = [
  { key: "left", label: "Left", headerCls: "bias-left-text" },
  { key: "center", label: "Center", headerCls: "bias-center-text" },
  { key: "right", label: "Right", headerCls: "bias-right-text" },
] as const;

export default function PublishersPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [biasFilter, setBiasFilter] = useState<string>("all");
  const [factualityFilter, setFactualityFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<"grid" | "matrix">("grid");
  const [selectedPublisher, setSelectedPublisher] = useState<Publisher | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [customRssOpen, setCustomRssOpen] = useState(false);
  const [rssName, setRssName] = useState("");
  const [rssUrl, setRssUrl] = useState("");
  const [rssBias, setRssBias] = useState<"left" | "center" | "right">("center");
  const [rssCountry, setRssCountry] = useState("International");

  const { data: publishers = [], isLoading } = useQuery({
    queryKey: ["publishers"],
    queryFn: () => api.publishers.list(),
  });

  const addRssMutation = useMutation({
    mutationFn: () =>
      api.publishers.addCustomRss({
        name: rssName.trim(),
        rssUrl: rssUrl.trim(),
        biasRating: rssBias,
        country: rssCountry.trim() || "International",
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["publishers"] });
      queryClient.invalidateQueries({ queryKey: ["articles"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      setCustomRssOpen(false);
      setRssName("");
      setRssUrl("");
      toast({
        title: `Verified & indexed ${res.publisher.name}`,
        description: `Ingested ${res.importedCount} dispatches from custom RSS feed.`,
      });
    },
    onError: (err: any) => {
      toast({
        title: "Custom RSS verification failed",
        description: err.message,
        variant: "destructive",
      });
    },
  });

  const { data: pubArticlesData, isLoading: pubArticlesLoading } = useQuery({
    queryKey: ["publisher-articles", selectedPublisher?.id],
    queryFn: () => api.articles.listByPublisher(selectedPublisher!.id, 12),
    enabled: !!selectedPublisher?.id,
  });

  const filtered = useMemo(() => {
    return publishers.filter((pub) => {
      if (biasFilter !== "all" && pub.biasRating !== biasFilter) return false;
      if (factualityFilter !== "all" && pub.factualityRating !== factualityFilter) return false;
      if (ownerFilter !== "all" && pub.ownerType !== ownerFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          pub.name.toLowerCase().includes(q) ||
          (pub.ownerName || "").toLowerCase().includes(q) ||
          (pub.country || "").toLowerCase().includes(q) ||
          (pub.description || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [publishers, search, biasFilter, factualityFilter, ownerFilter]);

  const counts = useMemo(
    () => ({
      left: publishers.filter((p) => p.biasRating === "left").length,
      center: publishers.filter((p) => p.biasRating === "center").length,
      right: publishers.filter((p) => p.biasRating === "right").length,
    }),
    [publishers]
  );

  const hasFilters =
    Boolean(search.trim()) ||
    biasFilter !== "all" ||
    factualityFilter !== "all" ||
    ownerFilter !== "all";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        {/* Header */}
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              Media Transparency Atlas
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Sources &amp; Ownership Registry
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Inspect political lean, historical factuality, and corporate or nonprofit ownership
              across all <span className="font-mono-tabular font-semibold text-foreground">{publishers.length}</span> indexed newsrooms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
            <span className="bias-left-text font-semibold">{counts.left} Left</span>
            <span className="bias-center-text font-semibold">{counts.center} Center</span>
            <span className="bias-right-text font-semibold">{counts.right} Right</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => (user ? setCustomRssOpen(true) : setAuthOpen(true))}
              className="rounded-[2px] text-xs font-sans font-semibold gap-1.5 bg-card"
              data-testid="button-open-custom-rss"
            >
              <Rss className="w-3.5 h-3.5 text-primary" /> Add Custom RSS
            </Button>
          </div>
        </header>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 p-4 border border-border bg-card rounded-[2px]">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search publisher, owner, country..."
                aria-label="Search publishers"
                className="pl-9 h-9 rounded-sm bg-background text-xs"
                data-testid="input-search-publishers"
              />
            </div>

            <select
              aria-label="Filter by political lean"
              value={biasFilter}
              onChange={(e) => setBiasFilter(e.target.value)}
              className="h-9 px-3 text-xs border border-border bg-background rounded-sm text-foreground"
            >
              <option value="all">All Spectrum</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>

            <select
              aria-label="Filter by factuality"
              value={factualityFilter}
              onChange={(e) => setFactualityFilter(e.target.value)}
              className="h-9 px-3 text-xs border border-border bg-background rounded-sm text-foreground"
            >
              <option value="all">All Factuality</option>
              <option value="very_high">Very High</option>
              <option value="high">High</option>
              <option value="mixed">Mixed</option>
              <option value="low">Low</option>
            </select>

            <select
              aria-label="Filter by ownership structure"
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="h-9 px-3 text-xs border border-border bg-background rounded-sm text-foreground"
            >
              <option value="all">All Owners</option>
              <option value="nonprofit">Nonprofit / Trust</option>
              <option value="corporation">Corporation</option>
              <option value="government">Public / State</option>
              <option value="individual">Individual</option>
            </select>

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-xs rounded-sm"
                onClick={() => {
                  setSearch("");
                  setBiasFilter("all");
                  setFactualityFilter("all");
                  setOwnerFilter("all");
                }}
              >
                <X className="w-3.5 h-3.5 mr-1" /> Clear
              </Button>
            )}
          </div>

          {/* Grid vs 2D Bias x Factuality Matrix Toggle */}
          <div className="flex items-center border border-border rounded-[2px] overflow-hidden bg-background">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === "grid"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid="button-publishers-grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Directory
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 ${
                viewMode === "matrix"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid="button-publishers-matrix"
            >
              <Grid3X3 className="w-3.5 h-3.5" /> 2D Matrix
            </button>
          </div>
        </div>

        {/* Result Count */}
        <div className="mb-4 text-xs font-mono-tabular text-muted-foreground">
          Displaying <strong className="text-foreground">{filtered.length}</strong> of {publishers.length} newsrooms
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-44 w-full rounded-sm" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center border border-border bg-card rounded-[2px]">
            <p className="font-display text-xl font-bold mb-1">No matching publishers</p>
            <p className="text-sm text-muted-foreground">
              Adjust your search term or transparency filters to inspect other newsrooms.
            </p>
          </div>
        ) : viewMode === "matrix" ? (
          /* Interactive 2D Bias × Factuality Matrix */
          <section aria-label="2D Bias by Factuality Matrix" className="overflow-x-auto">
            <div className="min-w-[760px] border border-border bg-card rounded-[2px]">
              <div className="grid grid-cols-12 border-b-2 border-foreground bg-secondary/40">
                <div className="col-span-2 p-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  Factuality ↓ / Lean →
                </div>
                {BIAS_COLS.map((col) => (
                  <div
                    key={col.key}
                    className={`col-span-3 sm:col-span-3 lg:col-span-3 p-3 text-center text-xs font-bold uppercase tracking-[0.12em] border-l border-border ${col.headerCls}`}
                    style={{ gridColumn: "span 3 / span 3" }}
                  >
                    {col.label}
                  </div>
                ))}
                <div className="col-span-1 p-3 text-right text-[11px] font-mono-tabular text-muted-foreground border-l border-border">
                  Total
                </div>
              </div>

              {FACTUALITY_ROWS.map((row) => {
                const rowPubs = filtered.filter((p) => (p.factualityRating || "high") === row.key);
                return (
                  <div key={row.key} className="grid grid-cols-12 border-b border-border last:border-b-0">
                    <div className="col-span-2 p-4 bg-secondary/20 flex items-center">
                      <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                        {row.label}
                      </span>
                    </div>
                    {BIAS_COLS.map((col) => {
                      const cellPubs = rowPubs.filter((p) => (p.biasRating || "center") === col.key);
                      return (
                        <div
                          key={col.key}
                          className="col-span-3 p-3 border-l border-border min-h-[104px] flex flex-wrap content-start gap-1.5"
                        >
                          {cellPubs.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground/50 italic">—</span>
                          ) : (
                            cellPubs.map((pub) => (
                              <button
                                key={pub.id}
                                type="button"
                                onClick={() => setSelectedPublisher(pub)}
                                className="inline-flex items-center gap-1.5 px-2 py-1 border border-border bg-background hover:border-foreground transition-colors rounded-[2px] text-xs font-medium"
                              >
                                <PublisherAvatar name={pub.name} bias={pub.biasRating} size="xs" />
                                <span className="truncate max-w-[130px]">{pub.name}</span>
                              </button>
                            ))
                          )}
                        </div>
                      );
                    })}
                    <div className="col-span-1 p-4 border-l border-border flex items-center justify-end font-mono-tabular text-xs font-semibold text-muted-foreground">
                      {rowPubs.length}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          /* Directory Grid — strictly rendering filtered[] */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((pub) => (
              <button
                key={pub.id}
                type="button"
                onClick={() => setSelectedPublisher(pub)}
                className="text-left border border-border bg-card p-5 rounded-[2px] hover:border-foreground/40 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PublisherAvatar name={pub.name} bias={pub.biasRating} size="md" />
                      <div className="min-w-0">
                        <h2 className="font-display text-lg font-bold text-foreground truncate">
                          {pub.name}
                        </h2>
                        <p className="text-[11px] font-mono-tabular text-muted-foreground">
                          {pub.country} · {(pub.language || "en").toUpperCase()}
                        </p>
                      </div>
                    </div>
                    <BiasChip bias={pub.biasRating} size="xs" />
                  </div>

                  {pub.description && (
                    <p className="text-xs font-reading text-muted-foreground line-clamp-2 leading-relaxed">
                      {pub.description}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <FactualityChip rating={pub.factualityRating} />
                  <span className="text-[11px] text-muted-foreground truncate max-w-[180px]">
                    {pub.ownerName || "Independent"}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Publisher Transparency Dossier Drawer */}
      <Sheet open={!!selectedPublisher} onOpenChange={(open) => !open && setSelectedPublisher(null)}>
        <SheetContent className="w-full sm:max-w-[520px] bg-background border-l border-border overflow-y-auto">
          {selectedPublisher && (
            <div className="space-y-6 pb-8">
              <SheetHeader className="text-left border-b border-border pb-4">
                <div className="flex items-center gap-3 mb-2">
                  <PublisherAvatar
                    name={selectedPublisher.name}
                    bias={selectedPublisher.biasRating}
                    size="md"
                  />
                  <div>
                    <SheetTitle className="font-display text-2xl font-bold">
                      {selectedPublisher.name}
                    </SheetTitle>
                    <SheetDescription className="text-xs">
                      {selectedPublisher.description || "Verified newsroom dossier"}
                    </SheetDescription>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <BiasChip bias={selectedPublisher.biasRating} />
                  <FactualityChip rating={selectedPublisher.factualityRating} />
                </div>
              </SheetHeader>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div className="border border-border bg-card p-3 rounded-[2px]">
                  <dt className="text-muted-foreground flex items-center gap-1 mb-1">
                    <Building2 className="w-3.5 h-3.5" /> Ownership
                  </dt>
                  <dd className="font-semibold text-foreground">
                    {selectedPublisher.ownerName || "Independent"}
                  </dd>
                  <dd className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">
                    {selectedPublisher.ownerType || "unknown"}
                  </dd>
                </div>
                <div className="border border-border bg-card p-3 rounded-[2px]">
                  <dt className="text-muted-foreground flex items-center gap-1 mb-1">
                    <Globe2 className="w-3.5 h-3.5" /> Jurisdiction
                  </dt>
                  <dd className="font-mono-tabular font-semibold text-foreground">
                    {selectedPublisher.country} · {(selectedPublisher.language || "en").toUpperCase()}
                  </dd>
                  {selectedPublisher.website && (
                    <a
                      href={selectedPublisher.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline mt-1"
                    >
                      Visit site <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </dl>

              {/* Real Articles from this Publisher */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] flex items-center gap-1.5">
                    <Newspaper className="w-3.5 h-3.5 text-primary" />
                    Recent Indexed Dispatches ({pubArticlesData?.total ?? 0})
                  </h3>
                </div>

                {pubArticlesLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-16 w-full rounded-sm" />
                    ))}
                  </div>
                ) : (pubArticlesData?.articles?.length ?? 0) === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No published dispatches currently indexed from this outlet.
                  </p>
                ) : (
                  <div className="divide-y divide-border border border-border bg-card rounded-[2px]">
                    {pubArticlesData!.articles.map((art) => (
                      <Link
                        key={art.id}
                        href={`/article/${art.id}`}
                        onClick={() => setSelectedPublisher(null)}
                        className="block p-3.5 hover:bg-muted/40 transition-colors"
                      >
                        <p className="font-display text-sm font-bold leading-snug text-foreground hover:text-primary">
                          {art.title}
                        </p>
                        <p className="text-xs text-muted-foreground line-clamp-1 mt-1">
                          {art.excerpt}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={customRssOpen} onOpenChange={setCustomRssOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-[2px]">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Rss className="w-4 h-4 text-primary" /> Add Verified Custom RSS Source
            </DialogTitle>
            <DialogDescription className="text-xs">
              Connect a public HTTPS RSS/Atom feed. Feeds are checked against private-network SSRF
              guardrails and immediately indexed into your workspace atlas.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rssName.trim() || !rssUrl.trim()) return;
              addRssMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="rss-outlet-name" className="text-xs">
                Newsroom / Publication Name
              </Label>
              <Input
                id="rss-outlet-name"
                required
                value={rssName}
                onChange={(e) => setRssName(e.target.value)}
                placeholder="e.g., European Policy Review"
                className="rounded-[2px] text-sm"
                data-testid="input-custom-rss-name"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rss-feed-url" className="text-xs">
                Public RSS / Atom Feed URL
              </Label>
              <Input
                id="rss-feed-url"
                type="url"
                required
                value={rssUrl}
                onChange={(e) => setRssUrl(e.target.value)}
                placeholder="https://example.org/feed.xml"
                className="rounded-[2px] text-sm"
                data-testid="input-custom-rss-url"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rss-bias-rating" className="text-xs">
                  Editorial Lean
                </Label>
                <select
                  id="rss-bias-rating"
                  value={rssBias}
                  onChange={(e) => setRssBias(e.target.value as "left" | "center" | "right")}
                  className="w-full h-9 px-3 text-xs border border-border bg-background rounded-[2px] text-foreground"
                >
                  <option value="left">Left</option>
                  <option value="center">Center</option>
                  <option value="right">Right</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rss-country" className="text-xs">
                  Jurisdiction / Country
                </Label>
                <Input
                  id="rss-country"
                  required
                  value={rssCountry}
                  onChange={(e) => setRssCountry(e.target.value)}
                  placeholder="France"
                  className="rounded-[2px] text-sm"
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCustomRssOpen(false)}
                className="rounded-[2px] text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={addRssMutation.isPending || !rssName.trim() || !rssUrl.trim()}
                className="rounded-[2px] text-xs font-semibold uppercase tracking-wider"
                data-testid="button-submit-custom-rss"
              >
                {addRssMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Verify &amp; Index Feed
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

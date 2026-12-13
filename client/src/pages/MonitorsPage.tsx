import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasBar, BiasChip, FactualityChip } from "@/components/BiasBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Radar,
  Plus,
  Trash2,
  AlertTriangle,
  ArrowUpRight,
  Copy,
  Check,
  Loader2,
  Sparkles,
  TrendingUp,
} from "lucide-react";

export default function MonitorsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [authOpen, setAuthOpen] = useState(false);
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState("");
  const [minFactuality, setMinFactuality] = useState<"all" | "high_only">("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: monitors = [], isLoading: monitorsLoading } = useQuery({
    queryKey: ["monitors"],
    queryFn: () => api.monitors.list(),
    enabled: !!user,
  });

  const { data: billingData } = useQuery({
    queryKey: ["billing-usage"],
    queryFn: () => api.billing.usage(),
    enabled: !!user,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      api.monitors.create({
        name: name.trim(),
        keywords: keywords.trim(),
        minFactuality,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["monitors"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      setName("");
      setKeywords("");
      setMinFactuality("all");
      toast({ title: "Narrative Monitor created", description: `Tracking "${created.name}"` });
    },
    onError: (err: any) => {
      toast({ title: "Cannot create monitor", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.monitors.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["monitors"] });
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      toast({ title: "Monitor removed" });
    },
    onError: (err: any) => {
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    },
  });

  const copyDigest = async (monitor: (typeof monitors)[number]) => {
    const ev = monitor.evaluation;
    const blindspotMsg =
      ev.blindspotSignal === "missed_by_left"
        ? "Coverage Skew Alert: Majority Right-leaning coverage with minimal Left pickup."
        : ev.blindspotSignal === "missed_by_right"
        ? "Coverage Skew Alert: Majority Left-leaning coverage with minimal Right pickup."
        : "";
    const lines = [
      `# Narrative Monitor Digest: ${monitor.name}`,
      `Keywords: ${monitor.keywords}`,
      `Factuality Filter: ${monitor.minFactuality === "high_only" ? "High & Very High Only" : "All Indexed Outlets"}`,
      `Matched Dispatches: ${ev.totalMatches} (${ev.recent24hCount} in last 24h)`,
      `Share of Voice: Left ${ev.biasDistribution.leftPercent}% | Center ${ev.biasDistribution.centerPercent}% | Right ${ev.biasDistribution.rightPercent}%`,
      blindspotMsg ? `Alert: ${blindspotMsg}` : "",
      "",
      "## Top Matched Stories",
      ...ev.matches.map(
        (a) => `- [${a.title}](/article/${a.id}) — ${a.publisherName} (${a.bias.toUpperCase()})`
      ),
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedId(monitor.id);
      setTimeout(() => setCopiedId(null), 2000);
      toast({ title: "Markdown digest copied to clipboard" });
    } catch {
      toast({ title: "Copy failed", variant: "destructive" });
    }
  };

  const usage = billingData?.usage;
  const limits = billingData?.plan.limits;
  const monitorLimitText =
    limits?.maxMonitors === -1
      ? `${usage?.monitorsCount ?? monitors.length} / Unlimited`
      : `${usage?.monitorsCount ?? monitors.length} / ${limits?.maxMonitors ?? 2}`;
  const atMonitorLimit =
    limits && limits.maxMonitors !== -1 && (usage?.monitorsCount ?? monitors.length) >= limits.maxMonitors;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <Radar className="w-3.5 h-3.5" /> Narrative Intelligence
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Topic &amp; Share-of-Voice Monitors
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Track emerging policy beats across the political spectrum with automated 24-hour
              coverage velocity, Share-of-Voice skew detection, and high-factuality gating.
            </p>
          </div>

          {user && (
            <div className="border border-border bg-card px-3.5 py-2 rounded-[2px] text-xs font-mono-tabular shrink-0">
              <span className="text-muted-foreground">Active Monitors: </span>
              <strong className="text-foreground" data-testid="quota-monitors">
                {monitorLimitText}
              </strong>
            </div>
          )}
        </header>

        {authLoading ? (
          <Skeleton className="h-72 w-full rounded-[2px]" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-xl mx-auto space-y-4">
            <Radar className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to configure Narrative Monitors</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Build persistent watchlists for beats like semiconductor export controls, central bank
              policy, or energy grids—and measure which wing controls the framing.
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-[2px] text-xs font-semibold uppercase tracking-wider px-6"
              data-testid="button-monitors-signin"
            >
              Sign In / Create Account
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Form: Create Monitor */}
            <section className="lg:col-span-4 border border-border bg-card p-6 rounded-[2px] space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="font-display text-xl font-bold">New Watchlist Monitor</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Match published dispatches continuously using comma-separated keywords.
                </p>
              </div>

              {atMonitorLimit && (
                <div className="p-3 border border-border border-t-2 border-t-primary bg-background rounded-[2px] space-y-2">
                  <p className="text-xs text-foreground">
                    Citizen Reader monitor capacity reached ({monitorLimitText}).
                  </p>
                  <Link href="/membership">
                    <Button size="sm" variant="outline" className="w-full rounded-[2px] text-xs gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-primary" /> Unlock Unlimited Monitors
                    </Button>
                  </Link>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!name.trim() || !keywords.trim()) return;
                  createMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="monitor-name" className="text-xs">
                    Monitor Title
                  </Label>
                  <Input
                    id="monitor-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Sovereign AI & Compute Governance"
                    className="rounded-[2px] bg-background text-sm"
                    data-testid="input-monitor-name"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="monitor-keywords" className="text-xs">
                    Keywords (comma-separated)
                  </Label>
                  <Input
                    id="monitor-keywords"
                    required
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="geneva, compute, semiconductor, tariff"
                    className="rounded-[2px] bg-background text-sm"
                    data-testid="input-monitor-keywords"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="monitor-factuality" className="text-xs">
                    Factuality Gate
                  </Label>
                  <select
                    id="monitor-factuality"
                    value={minFactuality}
                    onChange={(e) => setMinFactuality(e.target.value as "all" | "high_only")}
                    className="w-full h-9 px-3 text-xs border border-border bg-background rounded-[2px] text-foreground"
                  >
                    <option value="all">All Indexed Newsrooms</option>
                    <option value="high_only">High &amp; Very High Factuality Only</option>
                  </select>
                </div>

                <Button
                  type="submit"
                  disabled={createMutation.isPending || !name.trim() || !keywords.trim()}
                  className="w-full rounded-[2px] text-xs font-semibold uppercase tracking-wider gap-1.5"
                  data-testid="button-create-monitor"
                >
                  {createMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  Launch Monitor
                </Button>
              </form>
            </section>

            {/* Right Column: Live Evaluated Monitors */}
            <section className="lg:col-span-8 space-y-5" aria-label="Active narrative monitors">
              {monitorsLoading ? (
                <div className="space-y-4">
                  <Skeleton className="h-52 w-full rounded-[2px]" />
                  <Skeleton className="h-52 w-full rounded-[2px]" />
                </div>
              ) : monitors.length === 0 ? (
                <div className="p-10 border border-border bg-card rounded-[2px] text-center space-y-2">
                  <Radar className="w-7 h-7 mx-auto text-muted-foreground" />
                  <h2 className="font-display text-xl font-bold">No active monitors configured</h2>
                  <p className="text-xs text-muted-foreground">
                    Create your first monitor on the left to inspect cross-spectrum Share of Voice.
                  </p>
                </div>
              ) : (
                <div className="space-y-5" data-testid="monitor-list">
                  {monitors.map((monitor) => {
                    const ev = monitor.evaluation;
                    return (
                      <article
                        key={monitor.id}
                        className="border border-border bg-card rounded-[2px] p-6 space-y-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[10px] font-mono-tabular uppercase tracking-wider px-2 py-0.5 bg-muted text-foreground rounded-[2px]">
                                {monitor.minFactuality === "high_only"
                                  ? "High-Factuality Gate"
                                  : "All Spectrum"}
                              </span>
                              <span className="text-[11px] font-mono-tabular text-muted-foreground">
                                Keywords: {monitor.keywords}
                              </span>
                            </div>
                            <h3 className="font-display text-2xl font-bold">{monitor.name}</h3>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => copyDigest(monitor)}
                              className="h-8 rounded-[2px] text-xs gap-1.5 bg-background"
                            >
                              {copiedId === monitor.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              Copy Digest
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteMutation.mutate(monitor.id)}
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              aria-label={`Delete monitor "${monitor.name}"`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Metrics Strip */}
                        <div className="grid grid-cols-3 gap-3 border border-border bg-background p-3.5 rounded-[2px]">
                          <div>
                            <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                              Matched Dispatches
                            </p>
                            <p className="font-mono-tabular text-xl font-bold text-foreground">
                              {ev.totalMatches}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                              <TrendingUp className="w-3 h-3 text-primary" /> 24h Velocity
                            </p>
                            <p className="font-mono-tabular text-xl font-bold text-foreground">
                              {ev.recent24hCount}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                              Spectrum Split (L/C/R)
                            </p>
                            <p className="font-mono-tabular text-sm font-semibold text-foreground pt-1">
                              {ev.biasDistribution.leftPercent}% / {ev.biasDistribution.centerPercent}% /{" "}
                              {ev.biasDistribution.rightPercent}%
                            </p>
                          </div>
                        </div>

                        {/* Share of Voice Bar */}
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                            Narrative Share of Voice
                          </span>
                          <BiasBar
                            leftPercent={ev.biasDistribution.leftPercent}
                            centerPercent={ev.biasDistribution.centerPercent}
                            rightPercent={ev.biasDistribution.rightPercent}
                            height="md"
                            showLabels
                          />
                        </div>

                        {ev.blindspotSignal && (
                          <div className="p-3 border border-border border-t-2 border-t-primary bg-background rounded-[2px] flex items-start gap-2.5 text-xs">
                            <AlertTriangle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                            <span className="font-reading text-foreground">
                              {ev.blindspotSignal === "missed_by_left"
                                ? "Angles Morts Alert: Disproportionate Right-wing share of voice (≥65%) with sparse Left pickup."
                                : "Angles Morts Alert: Disproportionate Left-wing share of voice (≥65%) with sparse Right pickup."}
                            </span>
                          </div>
                        )}

                        {/* Matched Articles */}
                        {ev.matches.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            No currently published dispatches match these keywords under this
                            factuality gate.
                          </p>
                        ) : (
                          <div className="divide-y divide-border border border-border bg-background rounded-[2px]">
                            {ev.matches.map((art) => (
                              <Link
                                key={art.id}
                                href={`/article/${art.id}`}
                                className="flex flex-wrap items-center justify-between gap-3 p-3 hover:bg-muted/40 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="font-display text-sm font-bold text-foreground truncate">
                                    {art.title}
                                  </p>
                                  <p className="text-[11px] font-mono-tabular text-muted-foreground">
                                    {art.publisherName} ·{" "}
                                    {art.publishedAt
                                      ? new Date(art.publishedAt).toLocaleDateString("en-GB")
                                      : "Wire"}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <BiasChip bias={art.bias} size="xs" />
                                  {art.factualityRating && (
                                    <FactualityChip rating={art.factualityRating} />
                                  )}
                                  <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground" />
                                </div>
                              </Link>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

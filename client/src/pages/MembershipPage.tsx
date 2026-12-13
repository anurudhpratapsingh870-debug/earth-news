import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { PLAN_CATALOG, type PlanTierId } from "@shared/plans";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  Check,
  ShieldCheck,
  Sparkles,
  Scale,
  FolderKanban,
  Radar,
  Download,
  Rss,
  Quote,
  Loader2,
  Info,
} from "lucide-react";

const TIER_ORDER: PlanTierId[] = ["free", "pro", "newsroom"];

function formatLimit(current: number, limit: number): string {
  return limit === -1 ? `${current} / Unlimited` : `${current} / ${limit}`;
}

export default function MembershipPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [authOpen, setAuthOpen] = useState(false);
  const [annualBilling, setAnnualBilling] = useState(false);

  const { data: plans = Object.values(PLAN_CATALOG) } = useQuery({
    queryKey: ["billing-plans"],
    queryFn: () => api.billing.plans(),
  });

  const { data: billingData, isLoading: usageLoading } = useQuery({
    queryKey: ["billing-usage"],
    queryFn: () => api.billing.usage(),
    enabled: !!user,
  });

  const switchMutation = useMutation({
    mutationFn: (tier: PlanTierId) => api.billing.switchPlan(tier),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["billing-usage"] });
      queryClient.invalidateQueries({ queryKey: ["dossiers"] });
      queryClient.invalidateQueries({ queryKey: ["monitors"] });
      toast({
        title: `Switched to ${res.plan.name}`,
        description: res.message,
      });
    },
    onError: (err: any) => {
      toast({ title: "Tier change failed", description: err.message, variant: "destructive" });
    },
  });

  const orderedPlans = TIER_ORDER.map(
    (id) => plans.find((p) => p.id === id) || PLAN_CATALOG[id]
  );

  const activeTier: PlanTierId = billingData?.usage.tier || "free";
  const usage = billingData?.usage;
  const activeLimits = billingData?.plan.limits || PLAN_CATALOG[activeTier].limits;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-10">
        {/* Header */}
        <header className="broadsheet-double-rule pb-6 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <Sparkles className="w-3.5 h-3.5" /> Reader-Supported Independence
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Membership &amp; Workspace Quotas
            </h1>
            <p className="font-reading text-base text-muted-foreground">
              Every civic transparency signal on Le Témoin remains permanently free. Analyst &amp;
              Newsroom tiers fund wire curation through research workspaces, Share-of-Voice
              monitors, and portable knowledge exports.
            </p>
          </div>

          <div
            className="inline-flex items-center border border-border bg-card rounded-[2px] p-1 shrink-0"
            role="group"
            aria-label="Billing interval toggle"
          >
            <button
              type="button"
              onClick={() => setAnnualBilling(false)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                !annualBilling ? "bg-foreground text-background" : "text-muted-foreground"
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnualBilling(true)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                annualBilling ? "bg-foreground text-background" : "text-muted-foreground"
              }`}
            >
              Annual (Save 22%)
            </button>
          </div>
        </header>

        {/* Civic Trust Charter Notice */}
        <section className="border border-border border-t-2 border-t-primary bg-card p-6 rounded-[2px] grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-8 space-y-1.5">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <Scale className="w-4 h-4 text-primary" />
              Our Anti-Paywall Civic Charter
            </h2>
            <p className="font-reading text-sm text-muted-foreground leading-relaxed">
              We never gate media bias ratings, ownership registries, Angles Morts skew alerts,
              deterministic story forensics, or public corrections behind a paywall. Democracy
              requires baseline truth without subscription friction. Paid tiers exist purely for
              high-capacity intelligence workflows.
            </p>
          </div>
          <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-border pt-4 md:pt-0 md:pl-6 space-y-1 text-xs">
            <p className="font-mono-tabular uppercase tracking-wider text-primary font-semibold flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" /> Workspace Evaluation Mode
            </p>
            <p className="text-muted-foreground leading-relaxed">
              This workspace allows instant, no-card tier switching to evaluate live server-side
              quota enforcement across Dossiers, Monitors, Exports, and Custom RSS feeds.
            </p>
          </div>
        </section>

        {/* Live Workspace Usage Ledger (when signed in) */}
        {authLoading ? (
          <Skeleton className="h-32 w-full rounded-[2px]" />
        ) : user ? (
          <section
            aria-label="Live workspace usage ledger"
            className="border border-border bg-card p-6 rounded-[2px] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                  Active Workspace Ledger ({usage?.monthKey || "Current Cycle"})
                </p>
                <h2 className="font-display text-2xl font-bold" data-testid="active-plan-name">
                  {PLAN_CATALOG[activeTier].name}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/dossiers">
                  <Button variant="outline" size="sm" className="rounded-[2px] text-xs">
                    Open Dossiers
                  </Button>
                </Link>
                <Link href="/monitors">
                  <Button variant="outline" size="sm" className="rounded-[2px] text-xs">
                    Open Monitors
                  </Button>
                </Link>
              </div>
            </div>

            {usageLoading || !usage ? (
              <Skeleton className="h-20 w-full rounded-[2px]" />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="border border-border bg-background p-3.5 rounded-[2px]">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <FolderKanban className="w-3 h-3 text-primary" /> Dossiers
                  </p>
                  <p className="font-mono-tabular text-lg font-bold mt-1" data-testid="usage-dossiers">
                    {formatLimit(usage.dossiersCount, activeLimits.maxDossiers)}
                  </p>
                </div>
                <div className="border border-border bg-background p-3.5 rounded-[2px]">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Radar className="w-3 h-3 text-primary" /> Monitors
                  </p>
                  <p className="font-mono-tabular text-lg font-bold mt-1" data-testid="usage-monitors">
                    {formatLimit(usage.monitorsCount, activeLimits.maxMonitors)}
                  </p>
                </div>
                <div className="border border-border bg-background p-3.5 rounded-[2px]">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Quote className="w-3 h-3 text-primary" /> Highlights
                  </p>
                  <p className="font-mono-tabular text-lg font-bold mt-1" data-testid="usage-highlights">
                    {formatLimit(usage.highlightsCount, activeLimits.maxHighlights)}
                  </p>
                </div>
                <div className="border border-border bg-background p-3.5 rounded-[2px]">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Download className="w-3 h-3 text-primary" /> Exports / mo
                  </p>
                  <p className="font-mono-tabular text-lg font-bold mt-1" data-testid="usage-exports">
                    {formatLimit(usage.exportsThisMonth, activeLimits.maxExportsPerMonth)}
                  </p>
                </div>
                <div className="border border-border bg-background p-3.5 rounded-[2px]">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    <Rss className="w-3 h-3 text-primary" /> Custom RSS
                  </p>
                  <p className="font-mono-tabular text-lg font-bold mt-1" data-testid="usage-rss">
                    {formatLimit(usage.customFeedsCount, activeLimits.maxCustomFeeds)}
                  </p>
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="border border-border bg-card p-6 rounded-[2px] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold">Evaluate any membership tier live</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Sign in with a reader or editor account to inspect live server quotas and test tier
                switching without entering payment details.
              </p>
            </div>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-[2px] text-xs font-semibold uppercase tracking-wider px-5"
            >
              Sign In to Manage Plan
            </Button>
          </div>
        )}

        {/* Plan Comparison Cards */}
        <section aria-label="Membership plan comparison" className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {orderedPlans.map((plan) => {
            const isCurrent = !!user && activeTier === plan.id;
            const monthlyEquivalent = annualBilling
              ? Math.round((plan.annualPriceUsd / 12) * 10) / 10
              : plan.monthlyPriceUsd;

            return (
              <article
                key={plan.id}
                className={`border rounded-[2px] bg-card p-6 flex flex-col justify-between gap-6 ${
                  plan.recommended
                    ? "border-foreground border-t-2 border-t-primary"
                    : "border-border"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-muted-foreground">
                        {plan.id === "free"
                          ? "Civic Foundation"
                          : plan.id === "pro"
                          ? "Most Popular · Analysts"
                          : "Institutional"}
                      </p>
                      <h3 className="font-display text-2xl font-bold mt-0.5">{plan.name}</h3>
                    </div>
                    {isCurrent && (
                      <span className="px-2 py-0.5 text-[10px] font-mono-tabular uppercase tracking-wider bg-foreground text-background rounded-[2px]">
                        Active
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-reading text-muted-foreground min-h-[40px]">
                    {plan.tagline}
                  </p>

                  <div className="pb-4 border-b border-border flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold font-mono-tabular">
                      ${monthlyEquivalent}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {plan.monthlyPriceUsd === 0
                        ? "forever"
                        : annualBilling
                        ? `/ mo (billed $${plan.annualPriceUsd}/yr)`
                        : "/ month"}
                    </span>
                  </div>

                  <ul className="space-y-2.5 text-xs font-reading">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {!user ? (
                  <Button
                    variant={plan.recommended ? "default" : "outline"}
                    onClick={() => setAuthOpen(true)}
                    className="w-full rounded-[2px] text-xs font-semibold uppercase tracking-wider"
                  >
                    Sign In to Select {plan.name}
                  </Button>
                ) : (
                  <Button
                    variant={isCurrent ? "secondary" : plan.recommended ? "default" : "outline"}
                    disabled={isCurrent || switchMutation.isPending}
                    onClick={() => switchMutation.mutate(plan.id)}
                    className="w-full rounded-[2px] text-xs font-semibold uppercase tracking-wider"
                    data-testid={`button-select-plan-${plan.id}`}
                  >
                    {switchMutation.isPending && switchMutation.variables === plan.id && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    )}
                    {isCurrent
                      ? `Current Plan: ${plan.name}`
                      : `Switch to ${plan.name} (Eval)`}
                  </Button>
                )}
              </article>
            );
          })}
        </section>

        {/* Unit Economics & Sovereignty Guarantee */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="border border-border bg-card p-6 rounded-[2px] space-y-2">
            <h3 className="font-display text-lg font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              Zero Ad-Tech &amp; Algorithmic Neutrality
            </h3>
            <p className="text-xs font-reading text-muted-foreground leading-relaxed">
              Le Témoin sells zero behavioral tracking, programmatic display ads, or sponsored
              rankings. Reader-funded Analyst Pro &amp; Newsroom subscriptions cover RSS wire
              ingestion, source ownership verification, and archival hosting directly.
            </p>
          </div>
          <div className="border border-border bg-card p-6 rounded-[2px] space-y-2">
            <h3 className="font-display text-lg font-bold">
              Zero Lock-In &amp; Complete Data Sovereignty
            </h3>
            <p className="text-xs font-reading text-muted-foreground leading-relaxed">
              Every dossier, highlight, monitor, and bookmark belongs to you. Export your research
              in Markdown or CSV anytime, or download your entire account JSON archive in{" "}
              <Link href="/settings" className="text-primary underline">
                Reader Preferences &amp; Data Sovereignty
              </Link>
              .
            </p>
          </div>
        </section>
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

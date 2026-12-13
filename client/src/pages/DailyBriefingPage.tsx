import { useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { BiasBar, BiasChip, FactualityChip } from "@/components/BiasBar";
import { ContextualPartnerSlot } from "@/components/ContextualPartnerSlot";
import { formatSourceCount, parseDateSafe } from "@shared/editorial-utils";
import type { BriefingStoryCard, RegionBucket } from "@shared/visual-intelligence";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  Clock,
  EyeOff,
  Globe2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

const REGION_OPTIONS: Array<{ value: "ALL" | RegionBucket; label: string }> = [
  { value: "ALL", label: "All Editions" },
  { value: "IN", label: "India" },
  { value: "US", label: "United States" },
  { value: "GB", label: "United Kingdom" },
  { value: "EU", label: "Europe" },
  { value: "GLOBAL", label: "Global Wires" },
];

function BriefingCard({ card, deepMode }: { card: BriefingStoryCard; deepMode: boolean }) {
  const dt = parseDateSafe(card.publishedAt);
  const timeAgo = dt ? formatDistanceToNow(dt, { addSuffix: true }) : "Recently";

  return (
    <article className="border border-border bg-card p-5 rounded-[2px] flex flex-col justify-between gap-4 hover:border-foreground/30 transition-colors">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-tabular uppercase tracking-[0.12em]">
          <span className="font-bold text-primary">
            {card.categoryName} <span className="text-muted-foreground font-normal">· {card.eventLocationLabel}</span>
          </span>
          <span className="text-muted-foreground">{formatSourceCount(card.totalSources)}</span>
        </div>

        <Link href={`/article/${card.id}`} className="block group space-y-1.5">
          <h3 className="font-display text-lg sm:text-xl font-bold leading-snug text-foreground group-hover:text-primary transition-colors">
            {card.title}
          </h3>
          {deepMode && (
            <p className="font-reading text-sm text-muted-foreground leading-relaxed line-clamp-3">
              {card.summary}
            </p>
          )}
        </Link>

        {deepMode && card.whatChangedNote && (
          <p className="text-xs text-foreground/85 bg-secondary/45 px-2.5 py-1.5 rounded-[2px] border border-border/60">
            <span className="font-semibold uppercase tracking-wider text-[10px] text-primary mr-1.5">
              Update:
            </span>
            {card.whatChangedNote}
          </p>
        )}
      </div>

      <div className="space-y-2.5 pt-3 border-t border-border/70">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-foreground">{card.publisherName}</span>
            <BiasChip bias={card.bias} size="xs" />
            {deepMode && <FactualityChip rating={card.factuality} />}
          </div>
          <span className="font-mono-tabular text-[11px] text-muted-foreground">{timeAgo}</span>
        </div>

        <BiasBar
          leftPercent={card.biasSummary.leftPercent}
          centerPercent={card.biasSummary.centerPercent}
          rightPercent={card.biasSummary.rightPercent}
          height="sm"
          showLabels={deepMode}
        />

        <div className="flex items-center justify-between text-[11px] pt-1">
          <span className="font-mono-tabular text-muted-foreground">
            {card.evidenceBadge} · {card.highFactualityPercent}% High-Factuality
          </span>
          <Link
            href={`/article/${card.id}`}
            className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            Open Story Brief <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function DailyBriefingPage() {
  const searchStr = useSearch();
  const initialRegion = (new URLSearchParams(searchStr).get("region")?.toUpperCase() || "ALL") as "ALL" | RegionBucket;
  const [region, setRegion] = useState<"ALL" | RegionBucket>(
    REGION_OPTIONS.some((o) => o.value === initialRegion) ? initialRegion : "ALL"
  );
  const [deepMode, setDeepMode] = useState(true);

  const { data: briefing, isLoading } = useQuery({
    queryKey: ["daily-briefing", region],
    queryFn: () => api.briefing(region),
  });

  const sections = briefing
    ? [
        {
          id: "india",
          eyebrow: "Regional & Policy Pulse",
          title: "India & South Asia Desk",
          items: briefing.indiaRegional,
          emptyHint: "Switch to All Editions or India lens to inspect Reserve Bank, clean-grid, and national dispatches.",
        },
        {
          id: "global",
          eyebrow: "International Affairs",
          title: "Top Global Developments",
          items: briefing.topGlobal,
          emptyHint: "No additional global clusters in this regional filter.",
        },
        {
          id: "economy",
          eyebrow: "Macroeconomics & Governance",
          title: "Economy, Central Banks & Policy",
          items: briefing.economyPolicy,
          emptyHint: "Economic clusters are surfaced in the sections above for this regional lens.",
        },
        {
          id: "tech",
          eyebrow: "Compute, Grids & Biosphere",
          title: "Technology, AI & Climate Science",
          items: briefing.techScience,
          emptyHint: "No standalone tech/climate clusters in this narrow filter.",
        },
      ].filter((s) => s.items.length > 0)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-10">
        {/* Editorial Masthead */}
        <header className="broadsheet-double-rule pb-5 border-b border-border flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <Sparkles className="w-3.5 h-3.5" /> Daily Visual Briefing · Zero Duplicate Headlines
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Understand Today’s Edition in 5 Minutes
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Every unique event appears once—grouped from competing newsrooms with confirmed evidence,
              regional lens separation, and what changed since earlier wires.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex border border-border rounded-[2px] bg-card overflow-hidden">
              <button
                type="button"
                onClick={() => setDeepMode(false)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  !deepMode ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                5-Min Digest
              </button>
              <button
                type="button"
                onClick={() => setDeepMode(true)}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  deepMode ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Deep Context
              </button>
            </div>

            <Link
              href="/atlas"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-foreground/25 bg-card hover:border-foreground text-xs font-semibold rounded-[2px] transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-primary" /> Open Story Atlas
            </Link>
          </div>
        </header>

        {/* Regional Lens Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Briefing regional lens">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground mr-2 inline-flex items-center gap-1">
              <Globe2 className="w-3.5 h-3.5" /> Edition Lens:
            </span>
            {REGION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRegion(opt.value)}
                data-testid={`button-briefing-region-${opt.value}`}
                className={`px-2.5 py-1 text-xs font-medium rounded-[2px] border transition-colors ${
                  region === opt.value
                    ? "bg-foreground text-background border-foreground font-semibold"
                    : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {briefing && (
            <span className="font-mono-tabular text-xs text-muted-foreground inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Est. {briefing.estimatedReadMinutes} min read · {briefing.summaryStats.uniqueEventsCount} deduplicated events
            </span>
          )}
        </div>

        {isLoading || !briefing ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-64 w-full rounded-sm" />
            ))}
          </div>
        ) : (
          <>
            {/* Executive Edition Metrics & Visual Spectrum Ledger */}
            <section aria-label="Briefing Overview Metrics" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Unique Events", value: briefing.summaryStats.uniqueEventsCount, sub: "Deduplicated clusters" },
                  { label: "Outlets Analyzed", value: briefing.summaryStats.totalDispatchesAnalyzed, sub: "Indexed dispatches" },
                  { label: "High Factuality", value: `${briefing.summaryStats.highFactualityPercent}%`, sub: "Verified desks" },
                  { label: "Brief Length", value: `${briefing.estimatedReadMinutes}m`, sub: deepMode ? "Deep Context" : "5-Min Digest" },
                ].map((m) => (
                  <div key={m.label} className="border border-border bg-card p-4 rounded-[2px]">
                    <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                      {m.label}
                    </p>
                    <p className="font-display text-2xl sm:text-3xl font-bold font-mono-tabular mt-1">{m.value}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{m.sub}</p>
                  </div>
                ))}
              </div>

              <div className="lg:col-span-5 border border-border bg-card p-4 rounded-[2px] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold uppercase tracking-wider text-[11px]">
                    Edition Spectrum &amp; Jurisdiction Split
                  </span>
                  <span className="font-mono-tabular text-[11px] text-muted-foreground">
                    {briefing.summaryStats.biasCounts.left}L · {briefing.summaryStats.biasCounts.center}C ·{" "}
                    {briefing.summaryStats.biasCounts.right}R
                  </span>
                </div>
                <BiasBar
                  leftPercent={briefing.summaryStats.biasCounts.left}
                  centerPercent={briefing.summaryStats.biasCounts.center}
                  rightPercent={briefing.summaryStats.biasCounts.right}
                  height="md"
                  showLabels
                />
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-muted-foreground pt-1 border-t border-border/60">
                  {briefing.summaryStats.regionBreakdown.map((rb) => (
                    <span key={rb.region}>
                      <strong className="text-foreground">{rb.label}:</strong> {rb.count}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Deduplicated Thematic Briefing Desks */}
            {sections.map((sec) => (
              <section key={sec.id} aria-label={sec.title} className="space-y-4">
                <div className="broadsheet-double-rule flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-primary">
                      {sec.eyebrow}
                    </p>
                    <h2 className="font-display text-2xl font-bold">{sec.title}</h2>
                  </div>
                  <span className="font-mono-tabular text-xs text-muted-foreground">
                    {sec.items.length} {sec.items.length === 1 ? "story" : "stories"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {sec.items.map((card) => (
                    <BriefingCard key={card.clusterId} card={card} deepMode={deepMode} />
                  ))}
                </div>
              </section>
            ))}

            {/* Developing Deltas ("What Changed Today") & Sparse-Coverage Watch */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-7 border border-border bg-card p-5 rounded-[2px] space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-primary" />
                    What Changed Across Active Clusters
                  </h2>
                  <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                    Verified Pickup Deltas
                  </span>
                </div>
                <div className="divide-y divide-border/70">
                  {briefing.developingDeltas.map((d) => (
                    <div key={d.clusterId} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <Link href={`/article/${d.id}`} className="font-display font-bold text-base hover:text-primary">
                          {d.title}
                        </Link>
                        <span className="font-mono-tabular text-[11px] text-muted-foreground shrink-0">
                          {d.totalSources} outlets
                        </span>
                      </div>
                      {d.whatChangedNote && (
                        <p className="text-xs text-muted-foreground">{d.whatChangedNote}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 border border-border bg-card p-5 rounded-[2px] space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-primary" />
                    Sparse-Coverage Watch
                  </h2>
                  <Link href="/blindspot" className="text-xs font-semibold text-primary hover:underline">
                    Full Ledger
                  </Link>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Measurable skew across indexed feeds only (≥65% one camp, ≤15% opposite). Distribution
                  reflects feed coverage and implies no editorial motive.
                </p>
                {briefing.sparseCoverageWatch.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4">
                    No single-camp skewed clusters found in this regional filter.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {briefing.sparseCoverageWatch.map((item) => (
                      <div key={item.clusterId} className="p-3 border border-border/80 bg-secondary/25 rounded-[2px] space-y-1.5">
                        <Link href={`/article/${item.id}`} className="font-display text-sm font-bold hover:text-primary block">
                          {item.title}
                        </Link>
                        {item.sparseNote && (
                          <p className="text-[11px] text-muted-foreground">{item.sparseNote}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Desk Telemetry Table (with Units & Corpus Attribution) */}
            {briefing.categoryTelemetry.length > 0 && (
              <section className="border border-border bg-card p-5 rounded-[2px] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border">
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" />
                    Edition Telemetry by Editorial Desk
                  </h2>
                  <span className="text-[11px] font-mono-tabular text-muted-foreground">
                    Source: Le Témoin Indexed Corpus · Units: Clusters &amp; Dispatches
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-border text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-4">Desk</th>
                        <th className="py-2 px-4 text-right">Unique Clusters</th>
                        <th className="py-2 px-4 text-right">Total Dispatches</th>
                        <th className="py-2 px-4 text-right">High-Factuality %</th>
                        <th className="py-2 pl-4 text-right">Clusters w/ India Coverage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 font-mono-tabular">
                      {briefing.categoryTelemetry.map((row) => (
                        <tr key={row.desk}>
                          <td className="py-2 pr-4 font-sans font-semibold text-foreground">{row.desk}</td>
                          <td className="py-2 px-4 text-right">{row.clusters}</td>
                          <td className="py-2 px-4 text-right">{row.sources}</td>
                          <td className="py-2 px-4 text-right">{row.highFactualityPct}%</td>
                          <td className="py-2 pl-4 text-right">{row.indiaCoverageCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <ContextualPartnerSlot deskSlug="world" region={region} />
          </>
        )}
      </main>

      <NewsFooter />
    </div>
  );
}

import { useState, useMemo } from "react";
import { Link } from "wouter";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { EventIntelligenceReport, EvidenceStatus } from "@shared/visual-intelligence";
import { BiasChip } from "./BiasBar";
import { StoryWorldMap } from "./StoryWorldMap";
import {
  ShieldCheck,
  Clock,
  Layers,
  Globe2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  ArrowUpRight,
} from "lucide-react";
import { format } from "date-fns";

interface EventIntelligencePanelProps {
  report: EventIntelligenceReport;
}

type IntelligenceTab = "claims" | "timeline" | "coverage" | "entities";

const STATUS_STYLE: Record<
  EvidenceStatus,
  { label: string; className: string }
> = {
  independently_supported: {
    label: "Independently Supported",
    className:
      "border-emerald-700/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-300",
  },
  primary_evidence: {
    label: "Primary Record / Quantitative",
    className:
      "border-sky-700/40 bg-sky-500/10 text-sky-900 dark:text-sky-300",
  },
  reported_unverified: {
    label: "Reported — Single Source",
    className:
      "border-border bg-secondary text-foreground/80",
  },
  disputed: {
    label: "Divergent / Contested Framing",
    className:
      "border-amber-700/45 bg-amber-500/10 text-amber-950 dark:text-amber-300",
  },
};

export function EventIntelligencePanel({ report }: EventIntelligencePanelProps) {
  const [activeTab, setActiveTab] = useState<IntelligenceTab>("claims");

  const primaryRegion = report.coverage.localVsInternational.eventRegion;
  const initialMapFocus =
    primaryRegion === "IN" ? "india" : primaryRegion === "EU" || primaryRegion === "GB" ? "europe" : "world";

  const atlasPinNodes = useMemo(() => {
    const leadLocation = report.eventLocations[0];
    if (!leadLocation) return [];
    return [
      {
        id: report.claims[0]?.supportingOutlets[0]?.articleId || report.clusterId,
        clusterId: report.clusterId,
        title: report.canonicalTitle,
        summary: report.whatHappened,
        categoryName: report.categoryName,
        eventLocation: leadLocation,
        publisherRegions: report.coverage.byRegion.map((r) => ({
          region: r.region,
          count: r.count,
        })),
        localVsInternational: {
          localCount: report.coverage.localVsInternational.localCount,
          internationalCount: report.coverage.localVsInternational.internationalCount,
        },
        totalSources: report.totalSources,
        biasSummary: report.biasSummary,
        highFactualityPercent: report.highFactualityPercent,
        isSkewedCoverage:
          Math.max(
            report.biasSummary.leftPercent,
            report.biasSummary.rightPercent
          ) >= 65 && report.totalSources >= 2,
        publishedAt: report.whatChanged.latestPublishedAt || new Date().toISOString(),
        leadPublisher: report.divergentAngles[0]?.publisher || "Le Témoin Wire",
      },
    ];
  }, [report]);

  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(
    atlasPinNodes[0]?.clusterId || null
  );

  const tabs: Array<{
    id: IntelligenceTab;
    label: string;
    icon: typeof ShieldCheck;
    countLabel?: string;
  }> = [
    {
      id: "claims",
      label: "Claims & Evidence",
      icon: ShieldCheck,
      countLabel: `${report.claims.length}`,
    },
    {
      id: "timeline",
      label: "Timeline & Velocity",
      icon: Clock,
      countLabel: `${report.timeline.length}`,
    },
    {
      id: "coverage",
      label: "Coverage Matrix",
      icon: Layers,
      countLabel: `${report.totalSources} outlets`,
    },
    {
      id: "entities",
      label: "Entities & Map",
      icon: Globe2,
      countLabel: `${report.entities.length}`,
    },
  ];

  return (
    <section
      aria-label="Event Intelligence Workspace"
      data-testid="section-event-intelligence"
      className="border border-foreground/20 bg-card rounded-[2px] overflow-hidden"
    >
      {/* Top Understanding Brief */}
      <div className="p-5 sm:p-6 border-b border-border bg-secondary/35 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              Visual Story Understanding · Deterministic Analysis
            </p>
            <h2 className="font-display text-2xl font-bold tracking-[-0.01em] mt-0.5">
              What Happened &amp; Evidence Status
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
            <span className="px-2.5 py-1 border border-border bg-card font-semibold rounded-[2px]">
              {report.evidenceQualityLabel}
            </span>
            <span className="px-2.5 py-1 border border-border bg-card text-muted-foreground rounded-[2px]">
              {report.highFactualityPercent}% High-Factuality
            </span>
          </div>
        </div>

        {/* Core Event Summary */}
        <p className="font-reading text-base leading-relaxed text-foreground">
          {report.whatHappened}
        </p>

        {/* Confirmed vs. Uncertain/Divergent 2-Column Synthesis */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="border border-border bg-card p-4 rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Confirmed Across Coverage
            </div>
            <p className="text-xs font-reading leading-relaxed text-foreground/90">
              {report.confirmedSummary}
            </p>
          </div>
          <div className="border border-border bg-card p-4 rounded-[2px] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-800 dark:text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              Uncertain or Divergent Framing
            </div>
            <p className="text-xs font-reading leading-relaxed text-foreground/90">
              {report.uncertainOrDivergentSummary}
            </p>
          </div>
        </div>

        {/* What Changed & Watch Next Strip */}
        {(report.whatChanged.summaryPoints.length > 0 ||
          report.whatChanged.watchNext.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/70 text-xs">
            <div className="space-y-1">
              <p className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-muted-foreground font-semibold">
                What Has Changed ({report.whatChanged.pickupSpanHours}h pickup span ·{" "}
                {report.whatChanged.correctionsCount} corrections)
              </p>
              <ul className="space-y-1 text-foreground/90 font-reading">
                {report.whatChanged.summaryPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono-tabular text-primary">·</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1">
              <p className="font-mono-tabular text-[10px] uppercase tracking-[0.14em] text-muted-foreground font-semibold">
                Watch Next (Verification Checkpoints)
              </p>
              <ul className="space-y-1 text-foreground/90 font-reading">
                {report.whatChanged.watchNext.map((w, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono-tabular text-primary">→</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Event Intelligence Views"
        className="flex flex-wrap border-b border-border bg-secondary/20"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`tab-intelligence-${tab.id}`}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? "border-primary bg-card text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-card/50"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              {tab.countLabel && (
                <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 border border-border bg-background rounded-[2px] text-muted-foreground">
                  {tab.countLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Body */}
      <div className="p-5 sm:p-6">
        {/* TAB 1: CLAIMS & EVIDENCE MATRIX */}
        {activeTab === "claims" && (
          <div className="space-y-4" data-testid="panel-intelligence-claims">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <p className="font-reading">
                Claims are extracted strictly from indexed headlines and dispatches—never generated by
                an LLM—and classified by cross-outlet corroboration and quantitative attribution.
              </p>
            </div>

            {report.claims.length === 0 ? (
              <div className="p-6 border border-border bg-background rounded-[2px] text-xs text-muted-foreground text-center">
                No discrete factual claims could be parsed from this dispatch summary.
              </div>
            ) : (
              <div className="space-y-3">
                {report.claims.map((claim, idx) => {
                  const style = STATUS_STYLE[claim.status];
                  return (
                    <div
                      key={claim.id}
                      className="border border-border bg-background p-4 rounded-[2px] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-xs font-bold text-primary">
                            #{String(idx + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border rounded-[2px] ${style.className}`}
                          >
                            {style.label}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[11px] text-muted-foreground">
                          {claim.corroborationCount}{" "}
                          {claim.corroborationCount === 1 ? "outlet" : "outlets"} ·{" "}
                          {claim.campsCovered.length} spectrum{" "}
                          {claim.campsCovered.length === 1 ? "camp" : "camps"}
                        </span>
                      </div>

                      <p className="font-reading text-sm leading-relaxed text-foreground">
                        {claim.statement}
                      </p>

                      <p className="text-[11px] text-muted-foreground">
                        <strong className="text-foreground/80">Basis:</strong> {claim.rationale}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-border/60">
                        {claim.supportingOutlets.map((s) => (
                          <span
                            key={`${claim.id}-${s.articleId}`}
                            className="inline-flex items-center gap-1.5 px-2 py-1 border border-border bg-card rounded-[2px] text-[11px]"
                          >
                            <Link
                              href={`/article/${s.articleId}`}
                              className="font-semibold text-foreground hover:text-primary hover:underline"
                            >
                              {s.publisher}
                            </Link>
                            <BiasChip bias={s.bias} size="xs" />
                            {s.url && s.url.startsWith("http") && (
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`External source ${s.publisher}`}
                                className="text-muted-foreground hover:text-primary"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TIMELINE & COVERAGE VELOCITY */}
        {activeTab === "timeline" && (
          <div className="space-y-6" data-testid="panel-intelligence-timeline">
            <div className="p-3 border border-border bg-secondary/35 rounded-[2px] text-xs text-muted-foreground font-reading">
              <strong className="text-foreground">Temporal Separation Standard:</strong> Event dates
              parsed inside primary copy are explicitly separated from newsroom publication times and
              subsequent correction records to prevent old developments from appearing as breaking events.
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Chronological Ledger */}
              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                  Chronological Event &amp; Publication Ledger
                </h3>
                <ol className="divide-y divide-border border border-border bg-background rounded-[2px]">
                  {report.timeline.map((item) => {
                    const kindBadge =
                      item.kind === "event_anchor"
                        ? "bg-sky-500/15 text-sky-900 dark:text-sky-300 border-sky-700/30"
                        : item.kind === "correction"
                        ? "bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-700/30"
                        : item.kind === "initial_report"
                        ? "bg-foreground text-background border-foreground"
                        : "bg-card text-foreground border-border";
                    const parsed = new Date(item.timestamp);
                    const timeStr = Number.isNaN(parsed.getTime())
                      ? item.dateLabel
                      : format(parsed, "dd MMM yyyy · HH:mm");

                    return (
                      <li key={item.id} className="p-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-mono-tabular font-bold uppercase tracking-wider border rounded-[2px] ${kindBadge}`}
                          >
                            {item.kind === "event_anchor"
                              ? "Event Window"
                              : item.kind === "initial_report"
                              ? "Earliest Dispatch"
                              : item.kind === "correction"
                              ? "Correction Logged"
                              : "Cluster Pickup"}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-muted-foreground">
                            {item.dateLabel || timeStr}
                          </span>
                        </div>
                        <p className="font-display text-sm font-bold text-foreground">
                          {item.title}
                        </p>
                        <p className="text-xs font-reading text-muted-foreground leading-relaxed">
                          {item.detail}
                        </p>
                        {item.publisher && (
                          <div className="flex items-center gap-2 pt-0.5 text-[11px]">
                            <span className="font-semibold text-foreground">{item.publisher}</span>
                            {item.bias && <BiasChip bias={item.bias} size="xs" />}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>

              {/* Velocity Chart */}
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Pickup Velocity Since First Dispatch
                  </h3>
                  <span className="font-mono-tabular text-[10px] text-muted-foreground">
                    Unit: Outlets
                  </span>
                </div>
                <div className="border border-border bg-background p-4 rounded-[2px] space-y-3">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.velocity}
                        margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="left" stackId="a" name="Left" fill="#1E4D8C" />
                        <Bar dataKey="center" stackId="a" name="Center" fill="#585D68" />
                        <Bar dataKey="right" stackId="a" name="Right" fill="#A61C1C" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-[11px] text-muted-foreground font-mono-tabular">
                    Bars count outlets publishing in each elapsed window from the cluster’s earliest
                    dispatch. Source: Le Témoin Cluster Index.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MULTI-DIMENSIONAL COVERAGE MATRIX */}
        {activeTab === "coverage" && (
          <div className="space-y-6" data-testid="panel-intelligence-coverage">
            {/* Local vs International Banner */}
            <div className="border border-border bg-background p-4 rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-primary font-semibold">
                  Domestic vs. International Balance
                </p>
                <p className="font-display text-lg font-bold">
                  Primary Event Origin: {report.coverage.localVsInternational.eventLocationLabel}
                </p>
                <p className="text-xs font-reading text-muted-foreground">
                  {report.coverage.localVsInternational.summary}
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0 font-mono-tabular">
                <div className="text-center px-3 py-2 border border-border bg-card rounded-[2px]">
                  <p className="text-lg font-bold text-foreground">
                    {report.coverage.localVsInternational.localCount}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Domestic
                  </p>
                </div>
                <div className="text-center px-3 py-2 border border-border bg-card rounded-[2px]">
                  <p className="text-lg font-bold text-foreground">
                    {report.coverage.localVsInternational.internationalCount}
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    International
                  </p>
                </div>
              </div>
            </div>

            {/* 3 Breakdown Panels */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* By Region */}
              <div className="border border-border bg-background p-4 rounded-[2px] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground pb-2 border-b border-border">
                  By Publisher Jurisdiction
                </h3>
                <div className="space-y-2.5">
                  {report.coverage.byRegion.map((item) => (
                    <div key={item.region} className="space-y-1 text-xs">
                      <div className="flex justify-between font-mono-tabular">
                        <span className="font-sans font-medium">{item.label}</span>
                        <span>
                          {item.count} ({item.percent}%)
                        </span>
                      </div>
                      <div className="h-2 bg-muted overflow-hidden rounded-[1px]">
                        <div
                          className="h-full bg-foreground"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* By Source Type */}
              <div className="border border-border bg-background p-4 rounded-[2px] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground pb-2 border-b border-border">
                  By Newsroom Format
                </h3>
                <div className="space-y-2.5">
                  {report.coverage.bySourceType.map((item) => (
                    <div key={item.sourceType} className="space-y-1 text-xs">
                      <div className="flex justify-between font-mono-tabular">
                        <span className="font-sans font-medium">{item.label}</span>
                        <span>
                          {item.count} ({item.percent}%)
                        </span>
                      </div>
                      <div className="h-2 bg-muted overflow-hidden rounded-[1px]">
                        <div
                          className="h-full bg-primary"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* By Factuality Tier */}
              <div className="border border-border bg-background p-4 rounded-[2px] space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground pb-2 border-b border-border">
                  By Factuality Tier
                </h3>
                <div className="space-y-2.5">
                  {report.coverage.byFactuality.map((item) => (
                    <div key={item.tier} className="space-y-1 text-xs">
                      <div className="flex justify-between font-mono-tabular">
                        <span className="font-sans font-medium">{item.label}</span>
                        <span>
                          {item.count} ({item.percent}%)
                        </span>
                      </div>
                      <div className="h-2 bg-muted overflow-hidden rounded-[1px]">
                        <div
                          className="h-full bg-emerald-700"
                          style={{ width: `${item.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: CONNECTED ENTITIES, RELATED ARCHIVES & EVENT MAP */}
        {activeTab === "entities" && (
          <div className="space-y-6" data-testid="panel-intelligence-entities">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Event Geography Mini-Map */}
              <div className="lg:col-span-7 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Event Location vs. Reporting Jurisdictions
                  </h3>
                  <Link
                    href="/atlas"
                    className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    Open Full Atlas <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
                {atlasPinNodes.length > 0 ? (
                  <StoryWorldMap
                    nodes={atlasPinNodes}
                    selectedClusterId={selectedClusterId}
                    onSelectNode={(n) => setSelectedClusterId(n.clusterId)}
                    focusView={initialMapFocus}
                    compact
                  />
                ) : (
                  <div className="p-6 border border-border bg-background text-xs text-muted-foreground rounded-[2px]">
                    No concrete geographic coordinates matched in this cluster’s text.
                  </div>
                )}
              </div>

              {/* Right: Entities & Archived Cross-Links */}
              <div className="lg:col-span-5 space-y-5">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Key Institutions, Places &amp; Policies
                  </h3>
                  {report.entities.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No recurring named entities parsed yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {report.entities.map((ent) => (
                        <div
                          key={`${ent.type}-${ent.name}`}
                          className="border border-border bg-background px-3 py-2 rounded-[2px] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {ent.name}
                            </p>
                            <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                              {ent.type}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-xs font-bold text-primary shrink-0">
                            ×{ent.mentions}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {report.relatedStories.length > 0 && (
                  <div className="space-y-2.5 pt-3 border-t border-border">
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
                      Related Stories Sharing Entities
                    </h3>
                    <div className="space-y-2">
                      {report.relatedStories.map((rel) => (
                        <Link
                          key={rel.id}
                          href={`/article/${rel.id}`}
                          className="block border border-border bg-background p-3 rounded-[2px] hover:border-foreground/40 transition-colors group"
                        >
                          <p className="font-display text-sm font-bold leading-snug group-hover:text-primary transition-colors line-clamp-2">
                            {rel.title}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="font-semibold text-foreground">{rel.publisherName}</span>
                              <BiasChip bias={rel.bias} size="xs" />
                            </span>
                            <span className="font-mono-tabular text-[10px]">
                              {rel.sharedEntities.length > 0
                                ? `Shared: ${rel.sharedEntities.slice(0, 2).join(", ")}`
                                : "Same editorial desk"}
                            </span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { StoryWorldMap } from "@/components/StoryWorldMap";
import { BiasBar } from "@/components/BiasBar";
import { formatSourceCount } from "@shared/editorial-utils";
import { REGION_LABELS, type StoryAtlasNode } from "@shared/visual-intelligence";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { ArrowRight, Globe2, Layers, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function VisualAtlasPage() {
  const [focusView, setFocusView] = useState<"world" | "india" | "europe">("world");
  const [selectedNode, setSelectedNode] = useState<StoryAtlasNode | null>(null);

  const { data: atlas, isLoading } = useQuery({
    queryKey: ["story-atlas"],
    queryFn: () => api.atlas(),
  });

  useEffect(() => {
    if (atlas?.nodes?.length && !selectedNode) {
      setSelectedNode(atlas.nodes[0]);
    }
  }, [atlas, selectedNode]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-10">
        {/* Header */}
        <header className="broadsheet-double-rule pb-5 border-b border-border flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <MapPin className="w-3.5 h-3.5" /> Cartographic &amp; Multi-Dimensional Atlas
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Where Stories Happen vs. Who Covers Them
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Inspect global and Indian news events plotted by primary event geography, domestic vs.
              international pickup ratios, and newsroom source-type diversity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0" role="group" aria-label="Map region zoom">
            {(
              [
                { id: "world", label: "Global View" },
                { id: "india", label: "India & South Asia" },
                { id: "europe", label: "Europe & North Sea" },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setFocusView(v.id)}
                data-testid={`button-atlas-zoom-${v.id}`}
                className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] border transition-colors ${
                  focusView === v.id
                    ? "bg-foreground text-background border-foreground"
                    : "bg-card border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </header>

        {isLoading || !atlas ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Skeleton className="lg:col-span-8 h-[420px] rounded-sm" />
            <Skeleton className="lg:col-span-4 h-[420px] rounded-sm" />
          </div>
        ) : (
          <>
            {/* Interactive Map + Event Inspector */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8">
                <StoryWorldMap
                  nodes={atlas.nodes}
                  selectedClusterId={selectedNode?.clusterId || null}
                  onSelectNode={setSelectedNode}
                  focusView={focusView}
                />
              </div>

              <aside className="lg:col-span-4 border border-border bg-card p-5 rounded-[2px] space-y-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-border">
                  <span className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-primary font-bold">
                    Selected Event Dossier
                  </span>
                  <span className="font-mono-tabular text-[11px] text-muted-foreground">
                    {atlas.totalMappedEvents} mapped events
                  </span>
                </div>

                {selectedNode ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                        {selectedNode.eventLocation.label} · {selectedNode.categoryName}
                      </p>
                      <h2 className="font-display text-xl font-bold leading-snug mt-1">
                        {selectedNode.title}
                      </h2>
                      <p className="font-reading text-xs text-muted-foreground leading-relaxed mt-2 line-clamp-3">
                        {selectedNode.summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-center border-y border-border/70 py-3">
                      <div>
                        <p className="font-mono-tabular text-lg font-bold">
                          {selectedNode.localVsInternational.localCount}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          Domestic ({REGION_LABELS[selectedNode.eventLocation.region]})
                        </p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-lg font-bold">
                          {selectedNode.localVsInternational.internationalCount}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                          International / Foreign
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">Spectrum ({formatSourceCount(selectedNode.totalSources)})</span>
                        <span className="font-mono-tabular text-muted-foreground">
                          {selectedNode.highFactualityPercent}% High-Factuality
                        </span>
                      </div>
                      <BiasBar
                        leftPercent={selectedNode.biasSummary.leftPercent}
                        centerPercent={selectedNode.biasSummary.centerPercent}
                        rightPercent={selectedNode.biasSummary.rightPercent}
                        height="md"
                        showLabels
                      />
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                        Reporting Publisher Jurisdictions
                      </p>
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-mono-tabular">
                        {selectedNode.publisherRegions.map((pr) => (
                          <span
                            key={pr.region}
                            className="px-2 py-0.5 border border-border bg-secondary/45 rounded-[2px]"
                          >
                            {REGION_LABELS[pr.region]}: {pr.count}
                          </span>
                        ))}
                      </div>
                    </div>

                    <Link
                      href={`/article/${selectedNode.id}`}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-foreground text-background hover:opacity-90 text-xs font-semibold uppercase tracking-wider rounded-[2px] transition-opacity"
                    >
                      Inspect Claims &amp; Timeline <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Select any event pin on the map to inspect coverage.</p>
                )}
              </aside>
            </section>

            {/* Two-Column Multi-Dimensional Coverage Charts */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Regional Event Origin vs Reporting Volume */}
              <div className="lg:col-span-6 border border-border bg-card p-5 rounded-[2px] space-y-4">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-border">
                  <div>
                    <h2 className="font-display text-xl font-bold flex items-center gap-2">
                      <Globe2 className="w-4 h-4 text-primary" />
                      Event Origin vs. Newsroom Output by Region
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Source: Le Témoin Indexed Corpus · Units: Event Clusters &amp; Dispatches
                    </p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={atlas.regionSummary}>
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="eventsOccurringHere" name="Events in Region" fill="#A61C1C" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="dispatchesPublishedHere" name="Dispatches Published Here" fill="#1E4D8C" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Source-Type × Political Spectrum Matrix */}
              <div className="lg:col-span-6 border border-border bg-card p-5 rounded-[2px] space-y-4">
                <div className="flex items-start justify-between gap-2 pb-2 border-b border-border">
                  <div>
                    <h2 className="font-display text-xl font-bold flex items-center gap-2">
                      <Layers className="w-4 h-4 text-primary" />
                      Source-Type × Spectrum Distribution
                    </h2>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Separates wire agencies &amp; public broadcasters from commentary desks · Units: Dispatches
                    </p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={atlas.sourceTypeMatrix} layout="vertical" margin={{ left: 20 }}>
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="label" width={135} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="left" stackId="s" name="Left" fill="#1E4D8C" />
                      <Bar dataKey="center" stackId="s" name="Center" fill="#585D68" />
                      <Bar dataKey="right" stackId="s" name="Right" fill="#A61C1C" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {/* Quick Clickable Index of All Mapped Clusters */}
            <section className="space-y-4">
              <div className="broadsheet-double-rule flex items-baseline justify-between">
                <h2 className="font-display text-2xl font-bold">Indexed Geographic Clusters</h2>
                <span className="font-mono-tabular text-xs text-muted-foreground">
                  Click any row to highlight on map
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {atlas.nodes.slice(0, 12).map((n) => (
                  <button
                    key={n.clusterId}
                    type="button"
                    onClick={() => setSelectedNode(n)}
                    className={`text-left p-4 border rounded-[2px] transition-colors space-y-2 ${
                      selectedNode?.clusterId === n.clusterId
                        ? "border-foreground bg-secondary/45"
                        : "border-border bg-card hover:border-foreground/35"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-tabular uppercase tracking-wider">
                      <span className="text-primary font-bold">{n.eventLocation.label}</span>
                      <span className="text-muted-foreground">{formatSourceCount(n.totalSources)}</span>
                    </div>
                    <p className="font-display text-sm font-bold leading-snug line-clamp-2 text-foreground">
                      {n.title}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-muted-foreground">
                      Domestic {n.localVsInternational.localCount} · International{" "}
                      {n.localVsInternational.internationalCount}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      <NewsFooter />
    </div>
  );
}

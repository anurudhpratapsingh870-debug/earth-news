import { useState, useMemo } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { BiasBar, BiasChip, PublisherAvatar } from "@/components/BiasBar";
import { formatSourceCount, parseDateSafe } from "@shared/editorial-utils";
import type { BlindspotStory } from "@shared/schema";
import { formatDistanceToNow } from "date-fns";
import { EyeOff, ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

function BlindspotCard({ story }: { story: BlindspotStory }) {
  const pubDate = parseDateSafe(story.publishedAt ?? story.createdAt);
  const timeAgo = pubDate ? formatDistanceToNow(pubDate, { addSuffix: true }) : "Recently";
  const category = story.categories?.[0]?.name || "World";
  const missedLabel =
    story.blindspotSide === "missed_by_left"
      ? "Under-covered by Left"
      : "Under-covered by Right";
  const accentBorder =
    story.blindspotSide === "missed_by_left"
      ? "border-t-[hsl(var(--bias-right))]"
      : "border-t-[hsl(var(--bias-left))]";

  return (
    <article
      className={`border border-border border-t-2 ${accentBorder} bg-card rounded-[2px] overflow-hidden hover:border-foreground/30 transition-colors flex flex-col`}
    >
      {story.heroImageUrl && (
        <Link href={`/article/${story.id}`} className="block aspect-[16/9] overflow-hidden bg-muted border-b border-border">
          <img
            src={story.heroImageUrl}
            alt={story.title}
            loading="lazy"
            className="w-full h-full object-cover"
          />
        </Link>
      )}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-sans uppercase tracking-[0.12em]">
            <span className="font-bold text-primary">{category}</span>
            <span className="px-2 py-0.5 bg-muted text-foreground font-semibold rounded-[2px]">
              {missedLabel}
            </span>
          </div>

          <Link href={`/article/${story.id}`} className="block group space-y-1.5">
            <h3 className="font-display text-xl font-bold leading-snug text-foreground group-hover:text-primary transition-colors">
              {story.title}
            </h3>
            <p className="text-sm font-reading text-muted-foreground line-clamp-3">
              {story.excerpt}
            </p>
          </Link>
        </div>

        <div className="space-y-3 pt-3 border-t border-border/70">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <PublisherAvatar name={story.publisher?.name || "LT"} bias={story.bias} size="xs" />
              <span className="font-semibold text-foreground">{story.publisher?.name}</span>
              <BiasChip bias={story.bias} size="xs" />
            </div>
            <span className="font-mono-tabular text-[11px] text-muted-foreground">
              {formatSourceCount(story.clusterBias.total)} · {timeAgo}
            </span>
          </div>

          <BiasBar
            leftPercent={story.clusterBias.leftPercent}
            centerPercent={story.clusterBias.centerPercent}
            rightPercent={story.clusterBias.rightPercent}
            height="md"
            showLabels
          />
        </div>
      </div>
    </article>
  );
}

export default function BlindspotPage() {
  const [selectedDesk, setSelectedDesk] = useState("");
  const [tab, setTab] = useState<"all" | "missed_by_left" | "missed_by_right">("all");

  const { data, isLoading } = useQuery({
    queryKey: ["blindspot"],
    queryFn: () => api.blindspot(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
  });

  const filterByDesk = (items: BlindspotStory[]) => {
    if (!selectedDesk) return items;
    return items.filter((s) =>
      s.categories?.some((c) => c.slug === selectedDesk || c.id === selectedDesk)
    );
  };

  const missedByLeft = useMemo(() => filterByDesk(data?.missedByLeft ?? []), [data, selectedDesk]);
  const missedByRight = useMemo(() => filterByDesk(data?.missedByRight ?? []), [data, selectedDesk]);

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        {/* Header */}
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <EyeOff className="w-3.5 h-3.5" /> Cluster Skew Detection
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Angles Morts
            </h1>
            <p className="font-reading text-base text-muted-foreground max-w-2xl">
              Multi-source stories receiving disproportionate attention on one side of the political
              spectrum (≥65% majority) while going largely unreported on the other (≤15%).
            </p>
          </div>
          <Link
            href="/methodology"
            className="text-xs font-semibold uppercase tracking-wider text-primary hover:underline inline-flex items-center gap-1 shrink-0"
          >
            Inspect Threshold Formula <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </header>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div className="flex items-center border border-border rounded-[2px] bg-card overflow-hidden">
            {(
              [
                { id: "all", label: `All (${missedByLeft.length + missedByRight.length})` },
                { id: "missed_by_left", label: `Missed by Left (${missedByLeft.length})` },
                { id: "missed_by_right", label: `Missed by Right (${missedByRight.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDesk("")}
              className={`px-2.5 py-1 text-xs rounded-[2px] border ${
                !selectedDesk
                  ? "bg-foreground text-background border-foreground font-semibold"
                  : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              All Desks
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedDesk(selectedDesk === cat.slug ? "" : cat.slug)}
                className={`px-2.5 py-1 text-xs rounded-[2px] border ${
                  selectedDesk === cat.slug
                    ? "bg-primary text-primary-foreground border-primary font-semibold"
                    : "border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-80 w-full rounded-sm" />
            ))}
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 ${
              tab === "all" ? "lg:grid-cols-2" : "lg:grid-cols-1 max-w-3xl"
            } gap-10`}
          >
            {(tab === "all" || tab === "missed_by_left") && (
              <section aria-label="Stories missed by Left outlets" className="space-y-5">
                <div className="pb-3 border-b-2 border-[hsl(var(--bias-right))] flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Missed by Left</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Covered predominantly by Right-leaning outlets; sparse Left pickup
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold bias-right-text">
                    {missedByLeft.length} {missedByLeft.length === 1 ? "cluster" : "clusters"}
                  </span>
                </div>

                {missedByLeft.length === 0 ? (
                  <div className="p-8 border border-border bg-card rounded-[2px] text-center text-sm text-muted-foreground">
                    No active clusters currently meet the Missed by Left skew threshold for this desk.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {missedByLeft.map((story) => (
                      <BlindspotCard key={story.id} story={story} />
                    ))}
                  </div>
                )}
              </section>
            )}

            {(tab === "all" || tab === "missed_by_right") && (
              <section aria-label="Stories missed by Right outlets" className="space-y-5">
                <div className="pb-3 border-b-2 border-[hsl(var(--bias-left))] flex items-baseline justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-bold">Missed by Right</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Covered predominantly by Left-leaning outlets; sparse Right pickup
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold bias-left-text">
                    {missedByRight.length} {missedByRight.length === 1 ? "cluster" : "clusters"}
                  </span>
                </div>

                {missedByRight.length === 0 ? (
                  <div className="p-8 border border-border bg-card rounded-[2px] text-center text-sm text-muted-foreground">
                    No active clusters currently meet the Missed by Right skew threshold for this desk.
                  </div>
                ) : (
                  <div className="space-y-5">
                    {missedByRight.map((story) => (
                      <BlindspotCard key={story.id} story={story} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      <NewsFooter />
    </div>
  );
}

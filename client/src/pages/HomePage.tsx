import { useState, useEffect, useMemo } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { BreakingTicker } from "@/components/BreakingTicker";
import { CategoryStrip } from "@/components/CategoryStrip";
import { StoryCard } from "@/components/StoryCard";
import { BiasBar, BiasChip } from "@/components/BiasBar";
import { NewsFooter } from "@/components/NewsFooter";
import { ContextualPartnerSlot } from "@/components/ContextualPartnerSlot";
import { formatSourceCount } from "@shared/editorial-utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, EyeOff, Scale, ShieldCheck, X, Globe2, CalendarClock } from "lucide-react";

const REGION_OPTIONS = [
  { value: "ALL", label: "All Regions" },
  { value: "IN", label: "India" },
  { value: "US", label: "USA" },
  { value: "GB", label: "UK" },
  { value: "EU", label: "Europe" },
  { value: "GLOBAL", label: "Global Wire" },
] as const;

export default function HomePage() {
  const { user } = useAuth();
  const searchStr = useSearch();
  const initialParams = useMemo(() => new URLSearchParams(searchStr), [searchStr]);

  const [selectedCategory, setSelectedCategory] = useState(initialParams.get("category") || "");
  const [selectedBias, setSelectedBias] = useState(initialParams.get("bias") || "");
  const [selectedRegion, setSelectedRegion] = useState(initialParams.get("region") || "ALL");
  const [searchQuery, setSearchQuery] = useState(initialParams.get("search") || "");
  const [activeTopic, setActiveTopic] = useState("");
  const [highFactualityOnly, setHighFactualityOnly] = useState(false);
  const [limit, setLimit] = useState(18);

  useEffect(() => {
    const params = new URLSearchParams(searchStr);
    const q = params.get("search") || "";
    const cat = params.get("category") || "";
    const b = params.get("bias") || "";
    const reg = params.get("region") || "ALL";
    if (q !== searchQuery) setSearchQuery(q);
    if (cat !== selectedCategory) setSelectedCategory(cat);
    if (b !== selectedBias) setSelectedBias(b);
    if (reg !== selectedRegion) setSelectedRegion(reg);
  }, [searchStr]);

  const effectiveSearch = (activeTopic || searchQuery).trim();

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
  });

  const { data: articlesData, isLoading } = useQuery({
    queryKey: ["articles", selectedCategory, selectedBias, selectedRegion, effectiveSearch, highFactualityOnly, limit],
    queryFn: () =>
      api.articles.list({
        status: "published",
        category: selectedCategory || undefined,
        bias: selectedBias || undefined,
        region: selectedRegion !== "ALL" ? selectedRegion : undefined,
        search: effectiveSearch || undefined,
        highFactualityOnly: highFactualityOnly || undefined,
        limit,
        offset: 0,
      }),
  });

  const { data: trendingArticles = [] } = useQuery({
    queryKey: ["trending"],
    queryFn: () => api.articles.trending(6),
  });

  const { data: blindspotData } = useQuery({
    queryKey: ["blindspot-preview"],
    queryFn: () => api.blindspot(),
  });

  const { data: bookmarks = [] } = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api.bookmarks.list(),
    enabled: !!user,
  });

  const bookmarkedIds = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks]);

  const articles = articlesData?.articles ?? [];
  const total = articlesData?.total ?? 0;
  const biasCounts = articlesData?.biasCounts ?? { left: 0, center: 0, right: 0, total: 0 };

  // Publisher-diverse editorial front page selection:
  // Hero lead + 4 top coverage stories from distinct publishers when possible
  const isFiltered = Boolean(
    selectedCategory || selectedBias || selectedRegion !== "ALL" || effectiveSearch || highFactualityOnly
  );

  const { heroArticle, topColumnArticles, feedArticles } = useMemo(() => {
    if (isFiltered || articles.length === 0) {
      return { heroArticle: null, topColumnArticles: [], feedArticles: articles };
    }
    const scoreLead = (a: (typeof articles)[number]) => {
      let score = 0;
      if (a.heroImageUrl) score += 100;
      if (a.isOriginal || a.publisher?.slug === "le-temoin") score += 45;
      const srcCount = a.sourceCount ?? a.clusterBias?.total ?? 1;
      if (srcCount > 1) score += 35 + Math.min(srcCount * 5, 25);
      return score;
    };

    let bestHeroIdx = 0;
    let bestScore = scoreLead(articles[0]);
    for (let i = 1; i < Math.min(articles.length, 15); i++) {
      const s = scoreLead(articles[i]);
      if (s > bestScore) {
        bestScore = s;
        bestHeroIdx = i;
      }
    }

    const hero = articles[bestHeroIdx];
    const remaining = articles.filter((_, idx) => idx !== bestHeroIdx);
    const usedPublishers = new Set<string>([hero.publisherId]);
    const topCol: typeof articles = [];
    const rest: typeof articles = [];

    for (const a of remaining) {
      if (topCol.length < 4 && !usedPublishers.has(a.publisherId)) {
        topCol.push(a);
        usedPublishers.add(a.publisherId);
      } else {
        rest.push(a);
      }
    }
    while (topCol.length < 4 && rest.length > 0) {
      topCol.push(rest.shift()!);
    }
    return { heroArticle: hero, topColumnArticles: topCol, feedArticles: rest };
  }, [articles, isFiltered]);

  const clearFilters = () => {
    setSelectedCategory("");
    setSelectedBias("");
    setSelectedRegion("ALL");
    setSearchQuery("");
    setActiveTopic("");
    setHighFactualityOnly(false);
    setLimit(18);
  };

  const blindspotTeaser =
    blindspotData?.missedByLeft?.[0] || blindspotData?.missedByRight?.[0] || null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={(q) => {
          setActiveTopic("");
          setSearchQuery(q);
        }}
      />

      <BreakingTicker articles={trendingArticles.length > 0 ? trendingArticles : articles} />

      <CategoryStrip
        categories={categories}
        activeCategory={selectedCategory}
        onSelectCategory={(slug) => {
          setSelectedCategory(slug);
          setLimit(18);
        }}
        activeTopic={activeTopic}
        onSelectTopic={(t) => {
          setActiveTopic(t);
          setSearchQuery("");
          setLimit(18);
        }}
      />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-6 pb-10">
        {/* Top Utility Filter Strip: Spectrum Filter, Regional Lens & Visual Intelligence Bar */}
        <div className="space-y-3 pb-4 mb-6 border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by political spectrum">
              <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground mr-2">
                Spectrum:
              </span>
              {(
                [
                  { value: "", label: `All (${biasCounts.total})` },
                  { value: "left", label: `Left (${biasCounts.left})` },
                  { value: "center", label: `Center (${biasCounts.center})` },
                  { value: "right", label: `Right (${biasCounts.right})` },
                ] as const
              ).map((opt) => {
                const active = selectedBias === opt.value;
                return (
                  <button
                    key={opt.value || "all"}
                    type="button"
                    onClick={() => setSelectedBias(opt.value)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[2px] border transition-colors font-mono-tabular ${
                      active
                        ? "bg-foreground text-background border-foreground"
                        : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-foreground/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setHighFactualityOnly((v) => !v)}
                data-testid="button-high-factuality-filter"
                aria-pressed={highFactualityOnly}
                className={`ml-1 sm:ml-2 px-2.5 py-1 text-xs font-medium rounded-[2px] border transition-colors inline-flex items-center gap-1.5 ${
                  highFactualityOnly
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-foreground/40"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified High-Factuality
              </button>
            </div>

            {/* Direct links to 5-Min Briefing & Story Atlas */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Link
                href="/briefing"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-border bg-card hover:border-foreground/50 rounded-[2px] font-medium transition-colors"
              >
                <CalendarClock className="w-3.5 h-3.5 text-primary" />
                5-Min Visual Briefing
              </Link>
              <Link
                href="/atlas"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-border bg-card hover:border-foreground/50 rounded-[2px] font-medium transition-colors"
              >
                <Globe2 className="w-3.5 h-3.5 text-primary" />
                Story Atlas Map
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by newsroom region">
              <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground mr-2">
                Region Lens:
              </span>
              {REGION_OPTIONS.map((reg) => {
                const active = selectedRegion === reg.value;
                return (
                  <button
                    key={reg.value}
                    type="button"
                    onClick={() => {
                      setSelectedRegion(reg.value);
                      setLimit(18);
                    }}
                    data-testid={`button-region-${reg.value.toLowerCase()}`}
                    className={`px-2.5 py-1 text-xs font-medium rounded-[2px] border transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-foreground/40"
                    }`}
                  >
                    {reg.label}
                  </button>
                );
              })}
            </div>

            {isFiltered && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  Showing <strong className="text-foreground font-mono-tabular">{total}</strong> matching
                  dispatches
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="h-7 px-2 text-xs rounded-sm"
                >
                  <X className="w-3.5 h-3.5 mr-1" /> Reset
                </Button>
              </div>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-6 space-y-4">
              <Skeleton className="aspect-[16/9] w-full rounded-sm" />
              <Skeleton className="h-9 w-5/6 rounded-sm" />
              <Skeleton className="h-4 w-full rounded-sm" />
            </div>
            <div className="lg:col-span-3 space-y-4">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 w-full rounded-sm" />
              ))}
            </div>
            <div className="lg:col-span-3 space-y-4">
              <Skeleton className="h-48 w-full rounded-sm" />
              <Skeleton className="h-48 w-full rounded-sm" />
            </div>
          </div>
        ) : articles.length === 0 ? (
          <div className="py-20 text-center border border-border bg-card rounded-sm max-w-lg mx-auto px-6">
            <h2 className="font-display text-2xl font-bold mb-2">No dispatches match this filter</h2>
            <p className="text-sm text-muted-foreground mb-5">
              Try clearing your desk, spectrum, or search criteria to inspect the full daily edition.
            </p>
            <Button onClick={clearFilters} className="rounded-sm text-xs uppercase tracking-wider">
              Return to Full Edition
            </Button>
          </div>
        ) : (
          <>
            {/* Broadsheet Front Page Grid (when unfiltered) */}
            {!isFiltered && heroArticle && (
              <section aria-label="Lead Front Page Stories" className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-10">
                {/* Lead Story Column */}
                <div className="lg:col-span-6 lg:border-r lg:border-border lg:pr-8">
                  <div className="broadsheet-double-rule mb-2">
                    <span className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                      Lead Dispatch
                    </span>
                  </div>
                  <StoryCard
                    article={heroArticle}
                    variant="hero"
                    isBookmarked={bookmarkedIds.has(heroArticle.id)}
                  />
                </div>

                {/* Secondary Top Coverage Column */}
                <div className="lg:col-span-3 lg:border-r lg:border-border lg:pr-6">
                  <div className="broadsheet-double-rule mb-1">
                    <span className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                      Top Coverage
                    </span>
                  </div>
                  <div>
                    {topColumnArticles.map((art) => (
                      <StoryCard
                        key={art.id}
                        article={art}
                        variant="compact"
                        isBookmarked={bookmarkedIds.has(art.id)}
                      />
                    ))}
                  </div>
                </div>

                {/* Right Editorial Ledger & Blindspot Rail */}
                <aside className="lg:col-span-3 space-y-6">
                  {/* Real Server-Computed Coverage Overview */}
                  <div className="border border-border bg-card p-4 rounded-[2px]">
                    <div className="flex items-center justify-between mb-3 pb-2 border-b border-border">
                      <span className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                        Edition Ledger
                      </span>
                      <span className="font-mono-tabular text-[11px] text-muted-foreground">
                        {biasCounts.total} stories
                      </span>
                    </div>
                    <BiasBar
                      leftPercent={biasCounts.left}
                      centerPercent={biasCounts.center}
                      rightPercent={biasCounts.right}
                      height="md"
                      showLabels
                    />
                    <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border/70 text-center">
                      <div>
                        <p className="font-mono-tabular text-base font-bold bias-left-text">
                          {biasCounts.left}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Left</p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-base font-bold bias-center-text">
                          {biasCounts.center}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Center</p>
                      </div>
                      <div>
                        <p className="font-mono-tabular text-base font-bold bias-right-text">
                          {biasCounts.right}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Right</p>
                      </div>
                    </div>
                  </div>

                  {/* Angles Morts (Blindspot) Spotlight */}
                  <div className="border border-border bg-card p-4 rounded-[2px]">
                    <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-border">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-primary">
                        <EyeOff className="w-3.5 h-3.5" /> Angles Morts
                      </span>
                      <Link
                        href="/blindspot"
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
                      >
                        All <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    {blindspotTeaser ? (
                      <div className="space-y-2">
                        <span className="inline-block px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-muted text-foreground rounded-[2px]">
                          {blindspotTeaser.blindspotSide === "missed_by_left"
                            ? "Under-covered by Left"
                            : "Under-covered by Right"}
                        </span>
                        <Link href={`/article/${blindspotTeaser.id}`} className="block group">
                          <h3 className="font-display text-base font-bold leading-snug group-hover:text-primary transition-colors">
                            {blindspotTeaser.title}
                          </h3>
                        </Link>
                        <p className="text-xs text-muted-foreground font-mono-tabular">
                          {formatSourceCount(blindspotTeaser.clusterBias.total)} verified
                        </p>
                        <BiasBar
                          leftPercent={blindspotTeaser.clusterBias.leftPercent}
                          centerPercent={blindspotTeaser.clusterBias.centerPercent}
                          rightPercent={blindspotTeaser.clusterBias.rightPercent}
                          height="sm"
                          showLabels
                        />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Cross-spectrum coverage alerts appear here when a multi-source story skews heavily to one side.
                      </p>
                    )}
                  </div>

                  {/* Most Read / Trending Dispatches (distinct from Hero/Top) */}
                  <div className="border border-border bg-card p-4 rounded-[2px]">
                    <div className="flex items-center justify-between mb-3 pb-2 border-b border-border">
                      <span className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
                        Most Read Dispatches
                      </span>
                    </div>
                    <ol className="space-y-3">
                      {trendingArticles.slice(0, 5).map((art, i) => (
                        <li key={art.id} className="flex gap-2.5 items-start">
                          <span className="font-display text-lg font-bold text-muted-foreground/60 leading-none mt-0.5 w-5 shrink-0">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <Link href={`/article/${art.id}`} className="group block">
                              <p className="text-xs font-display font-bold leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                {art.title}
                              </p>
                            </Link>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-[10px] text-muted-foreground truncate">
                                {art.publisher?.name}
                              </span>
                              <BiasChip bias={art.bias} size="xs" />
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Editorial Accountability & Analyst Workspace Callout */}
                  <div className="border border-foreground/20 bg-secondary/50 p-4 rounded-[2px] space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">
                      <ShieldCheck className="w-4 h-4 text-primary" />
                      Analyst Workspace
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Assemble cited Research Dossiers, monitor topic Share-of-Voice, and export verified Markdown or CSV briefs.
                    </p>
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold">
                      <Link href="/dossiers" className="text-primary hover:underline">
                        Dossiers
                      </Link>
                      <Link href="/monitors" className="text-foreground hover:underline">
                        Monitors
                      </Link>
                      <Link href="/my-bias" className="text-foreground hover:underline inline-flex items-center gap-1">
                        <Scale className="w-3 h-3" /> Media Diet
                      </Link>
                    </div>
                  </div>
                </aside>
              </section>
            )}

            {/* Privacy-Preserving Desk-Contextual Placement */}
            <div className="mb-8">
              <ContextualPartnerSlot
                deskSlug={selectedCategory || "default"}
                region={selectedRegion === "ALL" ? "ALL" : (selectedRegion as any)}
              />
            </div>

            {/* Main Dispatches Grid */}
            <section aria-label="Latest Dispatches">
              <div className="broadsheet-double-rule mb-5 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-foreground">
                  {isFiltered ? "Filtered Dispatches" : "Latest Across the Desks"}
                </h2>
                <span className="font-mono-tabular text-xs text-muted-foreground">
                  Showing {articles.length} of {total}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {feedArticles.map((art) => (
                  <StoryCard
                    key={art.id}
                    article={art}
                    variant="featured"
                    isBookmarked={bookmarkedIds.has(art.id)}
                  />
                ))}
              </div>

              {articles.length < total && (
                <div className="mt-10 text-center">
                  <Button
                    variant="outline"
                    onClick={() => setLimit((prev) => prev + 12)}
                    className="rounded-sm px-8 border-foreground/30 text-xs font-semibold uppercase tracking-[0.12em]"
                  >
                    Load More Dispatches
                  </Button>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <NewsFooter />
    </div>
  );
}

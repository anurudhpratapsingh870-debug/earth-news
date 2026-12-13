import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasBar, BiasChip } from "@/components/BiasBar";
import { calculateMediaDietScore } from "@shared/editorial-utils";
import { Scale, EyeOff, ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function MyBiasPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  const { data: stats, isLoading } = useQuery({
    queryKey: ["my-bias"],
    queryFn: () => api.myBias(),
    enabled: !!user,
  });

  const diet = stats
    ? calculateMediaDietScore(stats.leftCount, stats.centerCount, stats.rightCount)
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1120px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border space-y-2">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
            <Scale className="w-3.5 h-3.5" /> Personal Media Audit
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
            Mon Bilan · My Media Diet
          </h1>
          <p className="font-reading text-base text-muted-foreground max-w-2xl">
            An honest ledger of the political spectrum and newsrooms you actually read, calculated
            directly from your verified reading history.
          </p>
        </header>

        {authLoading ? (
          <Skeleton className="h-64 w-full rounded-sm" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <Scale className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to audit your media diet</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Once signed in, every Story Hub you inspect builds your private Left / Center / Right
              reading balance score.
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In or Subscribe
            </Button>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Skeleton className="h-44 w-full rounded-sm" />
            <Skeleton className="h-44 w-full md:col-span-2 rounded-sm" />
          </div>
        ) : !stats || stats.totalRead === 0 ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <BookOpen className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Your reading ledger is empty</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Open a few dispatches from À la Une or Angles Morts to generate your personal spectrum
              breakdown and balance score.
            </p>
            <Link href="/">
              <Button className="rounded-sm text-xs font-semibold uppercase tracking-wider">
                Browse Today’s Edition
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Top Row: Balance Score + Distribution Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 border border-border bg-card p-6 rounded-[2px] flex flex-col justify-between">
                <div>
                  <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-muted-foreground mb-2">
                    Media Balance Score
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-5xl font-bold font-mono-tabular text-foreground">
                      {diet?.score ?? 0}
                    </span>
                    <span className="font-mono-tabular text-sm text-muted-foreground">/ 100</span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-primary">{diet?.label}</p>
                </div>
                <p className="mt-4 pt-4 border-t border-border text-xs font-reading text-muted-foreground leading-relaxed">
                  {diet?.recommendation}
                </p>
              </div>

              <div className="lg:col-span-8 border border-border bg-card p-6 rounded-[2px] space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <h2 className="font-display text-xl font-bold">Spectrum Breakdown</h2>
                  <span className="font-mono-tabular text-xs text-muted-foreground">
                    {stats.totalRead} {stats.totalRead === 1 ? "dispatch" : "dispatches"} read
                  </span>
                </div>

                <BiasBar
                  leftPercent={stats.leftPercent}
                  centerPercent={stats.centerPercent}
                  rightPercent={stats.rightPercent}
                  height="lg"
                  showLabels
                />

                <div className="grid grid-cols-3 gap-4 pt-2">
                  <div className="border border-border p-3.5 rounded-[2px] bg-background/60">
                    <p className="text-[10px] font-bold uppercase tracking-wider bias-left-text">Left</p>
                    <p className="font-mono-tabular text-2xl font-bold mt-1">{stats.leftPercent}%</p>
                    <p className="font-mono-tabular text-xs text-muted-foreground">{stats.leftCount} read</p>
                  </div>
                  <div className="border border-border p-3.5 rounded-[2px] bg-background/60">
                    <p className="text-[10px] font-bold uppercase tracking-wider bias-center-text">Center</p>
                    <p className="font-mono-tabular text-2xl font-bold mt-1">{stats.centerPercent}%</p>
                    <p className="font-mono-tabular text-xs text-muted-foreground">{stats.centerCount} read</p>
                  </div>
                  <div className="border border-border p-3.5 rounded-[2px] bg-background/60">
                    <p className="text-[10px] font-bold uppercase tracking-wider bias-right-text">Right</p>
                    <p className="font-mono-tabular text-2xl font-bold mt-1">{stats.rightPercent}%</p>
                    <p className="font-mono-tabular text-xs text-muted-foreground">{stats.rightCount} read</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Row: Top Outlets + Blindspot Nudge */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 border border-border bg-card p-6 rounded-[2px]">
                <h2 className="font-display text-xl font-bold pb-3 mb-4 border-b border-border">
                  Most Read Newsrooms
                </h2>
                <div className="divide-y divide-border">
                  {stats.topPublishers.map((pub) => (
                    <div key={pub.name} className="py-3 flex items-center justify-between gap-3 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-semibold text-foreground">{pub.name}</span>
                        <BiasChip bias={pub.bias} size="xs" />
                      </div>
                      <span className="font-mono-tabular text-xs text-muted-foreground">
                        {pub.count} {pub.count === 1 ? "article" : "articles"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 border border-foreground/20 bg-secondary/45 p-6 rounded-[2px] flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                    <EyeOff className="w-4 h-4" /> Broaden Your Horizon
                  </div>
                  <h3 className="font-display text-2xl font-bold leading-snug">
                    {stats.blindspotBias
                      ? `Explore more ${stats.blindspotBias.toUpperCase()} perspectives`
                      : "Keep comparing headlines across desks"}
                  </h3>
                  <p className="text-sm font-reading text-muted-foreground leading-relaxed">
                    Visit Angles Morts to inspect multi-source stories heavily covered outside your
                    usual media orbit, or review your complete chronological reading ledger.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link href="/blindspot">
                    <Button className="rounded-sm text-xs font-semibold uppercase tracking-wider gap-1.5">
                      Open Angles Morts <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  </Link>
                  <Link href="/history">
                    <Button variant="outline" className="rounded-sm text-xs font-semibold uppercase tracking-wider bg-card">
                      Reading Ledger
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

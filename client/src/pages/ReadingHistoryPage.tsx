import { useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasChip } from "@/components/BiasBar";
import { parseDateSafe } from "@shared/editorial-utils";
import { format } from "date-fns";
import { History, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function ReadingHistoryPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["reading-history"],
    queryFn: () => api.history(40),
    enabled: !!user,
  });

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1100px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <History className="w-3.5 h-3.5" /> Chronological Record
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Reading Ledger
            </h1>
          </div>
          {user && (
            <Link href="/my-bias">
              <Button variant="outline" size="sm" className="rounded-sm text-xs gap-1.5 bg-card">
                <Scale className="w-3.5 h-3.5" /> Inspect Media Diet
              </Button>
            </Link>
          )}
        </header>

        {authLoading ? (
          <Skeleton className="h-48 w-full rounded-sm" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <History className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to track your reading ledger</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Every Story Hub you read is recorded privately so you can revisit reporting and audit
              your political spectrum balance.
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In or Subscribe
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-sm" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="border border-border bg-card p-12 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <h2 className="font-display text-2xl font-bold">No reading history recorded yet</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Once you read articles on Le Témoin, they appear chronologically here.
            </p>
            <Link href="/">
              <Button className="rounded-sm text-xs font-semibold uppercase tracking-wider">
                Read Today’s Edition
              </Button>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-border border border-border bg-card rounded-[2px]">
            {entries.map((entry) => {
              const readDate = parseDateSafe(entry.readAt);
              return (
                <Link
                  key={entry.id}
                  href={`/article/${entry.article.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-muted/40 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {entry.article.publisher?.name}
                      </span>
                      <BiasChip bias={entry.article.bias} size="xs" />
                      {entry.article.categories?.[0] && (
                        <span className="text-[10px] uppercase tracking-wider text-primary font-bold">
                          {entry.article.categories[0].name}
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-lg font-bold leading-snug text-foreground">
                      {entry.article.title}
                    </h2>
                  </div>
                  <div className="shrink-0 font-mono-tabular text-xs text-muted-foreground">
                    {readDate ? format(readDate, "dd MMM yyyy · HH:mm") : "Recently"}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

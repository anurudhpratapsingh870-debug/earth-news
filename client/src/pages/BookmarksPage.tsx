import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { StoryCard } from "@/components/StoryCard";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function BookmarksPage() {
  const { user, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [authOpen, setAuthOpen] = useState(false);

  const { data: bookmarks = [], isLoading } = useQuery({
    queryKey: ["bookmarks"],
    queryFn: () => api.bookmarks.list(),
    enabled: !!user,
  });

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        <header className="broadsheet-double-rule mb-8 pb-5 border-b border-border flex items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <Bookmark className="w-3.5 h-3.5" /> Personal Archive
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Saved Stories
            </h1>
          </div>
          {user && (
            <span className="font-mono-tabular text-xs text-muted-foreground">
              {bookmarks.length} {bookmarks.length === 1 ? "dispatch" : "dispatches"}
            </span>
          )}
        </header>

        {authLoading ? (
          <Skeleton className="h-48 w-full rounded-sm" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <Bookmark className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to access your saved archive</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Bookmark investigations and multi-source stories to revisit them across sessions.
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In or Subscribe
            </Button>
          </div>
        ) : isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-sm" />
            ))}
          </div>
        ) : bookmarks.length === 0 ? (
          <div className="border border-border bg-card p-12 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <h2 className="font-display text-2xl font-bold">No saved stories yet</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Use the bookmark icon on any card or Story Hub to keep dispatches in your archive.
            </p>
            <Link href="/">
              <Button className="rounded-sm text-xs font-semibold uppercase tracking-wider">
                Explore À la Une
              </Button>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {bookmarks.map((article) => (
              <StoryCard
                key={article.id}
                article={article}
                variant="list"
                isBookmarked={true}
                onBookmarkToggle={() => {
                  queryClient.invalidateQueries({ queryKey: ["bookmarks"] });
                }}
              />
            ))}
          </div>
        )}
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

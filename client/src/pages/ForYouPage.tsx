import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { StoryCard } from "@/components/StoryCard";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { SlidersHorizontal, Check, Compass, Loader2 } from "lucide-react";

const SUGGESTED_TOPICS = [
  "AI Governance",
  "Central Banks",
  "Energy & Climate",
  "Trade & Tariffs",
  "Public Health",
  "Diplomacy",
  "Semiconductors",
  "Elections",
];

export default function ForYouPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [authOpen, setAuthOpen] = useState(false);
  const [tunerOpen, setTunerOpen] = useState(false);
  const [followedCategories, setFollowedCategories] = useState<string[]>([]);
  const [followedTopics, setFollowedTopics] = useState<string[]>([]);
  const [preferredBias, setPreferredBias] = useState<string[]>([]);
  const [mutedPublishers, setMutedPublishers] = useState<string[]>([]);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
  });

  const { data: publishers = [] } = useQuery({
    queryKey: ["publishers"],
    queryFn: () => api.publishers.list(),
  });

  const { data: prefs } = useQuery({
    queryKey: ["preferences"],
    queryFn: () => api.preferences.get(),
    enabled: !!user,
  });

  useEffect(() => {
    if (prefs) {
      setFollowedCategories(prefs.followedCategories || []);
      setFollowedTopics(prefs.followedTopics || []);
      setPreferredBias(prefs.preferredBias || []);
      setMutedPublishers(prefs.mutedPublishers || []);
    }
  }, [prefs]);

  const { data: forYouArticles = [], isLoading: feedLoading } = useQuery({
    queryKey: ["for-you-feed", user?.id],
    queryFn: () => api.articles.forYou(24),
  });

  const savePrefsMutation = useMutation({
    mutationFn: () =>
      api.preferences.update({
        followedCategories,
        followedTopics,
        preferredBias,
        mutedPublishers,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      queryClient.invalidateQueries({ queryKey: ["for-you-feed"] });
      toast({
        title: "Mon Édition updated",
        description: "Your personalized broadsheet ranking now reflects your selected desks and spectrum.",
      });
      setTunerOpen(false);
    },
    onError: (err: any) => {
      toast({ title: "Could not save preferences", description: err.message, variant: "destructive" });
    },
  });

  const toggleItem = (list: string[], setter: (v: string[]) => void, value: string) => {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-8 pb-12">
        {/* Edition Header */}
        <div className="broadsheet-double-rule mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
          <div>
            <p className="text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary mb-1">
              Personalized Broadsheet
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Mon Édition
            </h1>
            <p className="text-sm font-reading text-muted-foreground mt-1.5 max-w-2xl">
              Curated chronologically and weighted by the desks, dossiers, and spectrum balance you
              choose—never by opaque engagement algorithms.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <Button
                variant={tunerOpen ? "default" : "outline"}
                onClick={() => setTunerOpen((v) => !v)}
                className="rounded-sm text-xs font-semibold uppercase tracking-wider gap-2"
                data-testid="button-tune-edition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {tunerOpen ? "Close Tuner" : "Tune Your Edition"}
              </Button>
            ) : (
              !authLoading && (
                <Button
                  onClick={() => setAuthOpen(true)}
                  className="rounded-sm text-xs font-semibold uppercase tracking-wider gap-2"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Sign In to Personalize
                </Button>
              )
            )}
          </div>
        </div>

        {/* Edition Tuner Panel */}
        {user && tunerOpen && (
          <section
            aria-label="Tune Your Edition Preferences"
            className="mb-10 border border-foreground/25 bg-card p-6 rounded-[2px] space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Followed Desks */}
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                  1. Priority Desks
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = followedCategories.includes(cat.id) || followedCategories.includes(cat.slug);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleItem(followedCategories, setFollowedCategories, cat.id)}
                        className={`px-2.5 py-1 text-xs rounded-[2px] border transition-colors ${
                          active
                            ? "bg-foreground text-background border-foreground font-semibold"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {active && <Check className="w-3 h-3 inline mr-1" />}
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Followed Dossiers */}
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                  2. Dossiers &amp; Beats
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_TOPICS.map((topic) => {
                    const active = followedTopics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleItem(followedTopics, setFollowedTopics, topic)}
                        className={`px-2.5 py-1 text-xs rounded-[2px] border transition-colors ${
                          active
                            ? "bg-primary text-primary-foreground border-primary font-semibold"
                            : "border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Spectrum & Muted Outlets */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                    3. Spectrum Focus
                  </h2>
                  <div className="flex gap-2">
                    {(["left", "center", "right"] as const).map((b) => {
                      const active = preferredBias.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => toggleItem(preferredBias, setPreferredBias, b)}
                          className={`flex-1 py-1.5 text-xs font-semibold uppercase tracking-wider rounded-[2px] border ${
                            active
                              ? "bg-foreground text-background border-foreground"
                              : "border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                    4. Muted Outlets ({mutedPublishers.length})
                  </h2>
                  <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1 border border-border p-2 bg-background/60 rounded-[2px]">
                    {publishers.slice(0, 18).map((pub) => {
                      const muted = mutedPublishers.includes(pub.id);
                      return (
                        <button
                          key={pub.id}
                          type="button"
                          onClick={() => toggleItem(mutedPublishers, setMutedPublishers, pub.id)}
                          className={`px-2 py-0.5 text-[11px] rounded-[2px] border ${
                            muted
                              ? "border-destructive text-destructive line-through bg-destructive/5"
                              : "border-border text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {pub.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Preferences persist across devices to your subscriber ledger.
              </p>
              <Button
                onClick={() => savePrefsMutation.mutate()}
                disabled={savePrefsMutation.isPending}
                className="rounded-sm text-xs font-semibold uppercase tracking-wider"
                data-testid="button-save-edition-prefs"
              >
                {savePrefsMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Save Edition Profile
              </Button>
            </div>
          </section>
        )}

        {/* Active Preference Summary Strip */}
        {user && (followedCategories.length > 0 || followedTopics.length > 0 || preferredBias.length > 0) && (
          <div className="mb-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="font-mono-tabular uppercase tracking-wider">Active signals:</span>
            {followedCategories.map((id) => {
              const cat = categories.find((c) => c.id === id || c.slug === id);
              return (
                <span key={id} className="px-2 py-0.5 border border-border bg-card text-foreground rounded-[2px]">
                  {cat?.name || id}
                </span>
              );
            })}
            {followedTopics.map((t) => (
              <span key={t} className="px-2 py-0.5 border border-primary/40 bg-primary/5 text-primary rounded-[2px]">
                {t}
              </span>
            ))}
            {preferredBias.map((b) => (
              <span key={b} className="px-2 py-0.5 border border-border bg-muted text-foreground uppercase rounded-[2px]">
                {b}
              </span>
            ))}
          </div>
        )}

        {/* Personalized Dispatches Grid */}
        {feedLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-80 w-full rounded-sm" />
            ))}
          </div>
        ) : forYouArticles.length === 0 ? (
          <div className="p-12 border border-border bg-card text-center rounded-[2px]">
            <h2 className="font-display text-2xl font-bold mb-2">No matching dispatches yet</h2>
            <p className="text-sm text-muted-foreground">
              Broaden your selected desks or unmute outlets in the Edition Tuner.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {forYouArticles.map((article) => (
              <StoryCard key={article.id} article={article} variant="featured" />
            ))}
          </div>
        )}
      </main>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Settings, Check, Loader2, ShieldCheck, Download, Trash2, Sparkles } from "lucide-react";

export default function SettingsPage() {
  const { user, profile, logout, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [authOpen, setAuthOpen] = useState(false);

  const [followedCategories, setFollowedCategories] = useState<string[]>([]);
  const [preferredBias, setPreferredBias] = useState<string[]>([]);
  const [mutedPublishers, setMutedPublishers] = useState<string[]>([]);
  const [readerFontSize, setReaderFontSize] = useState<"small" | "medium" | "large">("medium");
  const [exportingArchive, setExportingArchive] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
  });

  const { data: publishers = [] } = useQuery({
    queryKey: ["publishers"],
    queryFn: () => api.publishers.list(),
  });

  const { data: prefs, isLoading: prefsLoading } = useQuery({
    queryKey: ["preferences"],
    queryFn: () => api.preferences.get(),
    enabled: !!user,
  });

  const { data: billingData } = useQuery({
    queryKey: ["billing-usage"],
    queryFn: () => api.billing.usage(),
    enabled: !!user,
  });

  useEffect(() => {
    if (prefs) {
      setFollowedCategories(prefs.followedCategories || []);
      setPreferredBias(prefs.preferredBias || []);
      setMutedPublishers(prefs.mutedPublishers || []);
      setReaderFontSize((prefs.readerFontSize as "small" | "medium" | "large") || "medium");
    }
  }, [prefs]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.preferences.update({
        followedCategories,
        preferredBias,
        mutedPublishers,
        readerFontSize,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      queryClient.invalidateQueries({ queryKey: ["for-you-feed"] });
      toast({
        title: "Preferences saved",
        description: "Your Mon Édition desks, muted outlets, and reading typography are updated.",
      });
    },
    onError: (err: any) => {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => api.account.deleteAccount(),
    onSuccess: async () => {
      setDeleteDialogOpen(false);
      setDeleteConfirmText("");
      await logout().catch(() => {});
      queryClient.clear();
      toast({
        title: "Account & workspace purged",
        description: "All personal preferences, dossiers, monitors, and highlights were permanently deleted.",
      });
    },
    onError: (err: any) => {
      toast({ title: "Deletion blocked", description: err.message, variant: "destructive" });
    },
  });

  const handleExportArchive = async () => {
    setExportingArchive(true);
    try {
      const jsonText = await api.account.exportArchive();
      const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "le-temoin-account-archive.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: "Account archive exported",
        description: "Downloaded complete personal JSON ledger (profile, bookmarks, dossiers, highlights, monitors).",
      });
    } catch (err: any) {
      toast({ title: "Export failed", description: err.message, variant: "destructive" });
    } finally {
      setExportingArchive(false);
    }
  };

  const toggle = (list: string[], setter: (v: string[]) => void, id: string) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[920px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-8">
        <header className="broadsheet-double-rule pb-5 border-b border-border flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
              <Settings className="w-3.5 h-3.5" /> Subscriber Profile
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
              Reader Preferences
            </h1>
            <p className="font-reading text-sm text-muted-foreground">
              Customize your personal Mon Édition desks, muted newsrooms, and Print Reader typography.
            </p>
          </div>
          {user?.role === "admin" && (
            <Link href="/admin">
              <Button variant="outline" size="sm" className="rounded-sm text-xs gap-1.5 bg-card">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" /> Global Wire Settings in Admin
              </Button>
            </Link>
          )}
        </header>

        {authLoading || prefsLoading ? (
          <Skeleton className="h-64 w-full rounded-sm" />
        ) : !user ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto space-y-4">
            <Settings className="w-8 h-8 mx-auto text-primary" />
            <h2 className="font-display text-2xl font-bold">Sign in to manage reader preferences</h2>
            <p className="text-sm font-reading text-muted-foreground">
              Personalize your desks, typography, and muted outlets for Mon Édition.
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In or Subscribe
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Account Summary & Workspace Plan */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-border bg-card p-5 rounded-[2px] flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                    Signed in as
                  </p>
                  <p className="font-display text-xl font-bold truncate">
                    {profile?.displayName || user.email}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
                <span className="px-2.5 py-1 text-xs font-mono-tabular uppercase tracking-wider bg-muted text-foreground rounded-[2px] shrink-0">
                  {user.role}
                </span>
              </div>

              <div className="border border-border bg-card p-5 rounded-[2px] flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                    Workspace Tier
                  </p>
                  <p className="font-display text-xl font-bold" data-testid="settings-plan-name">
                    {billingData?.plan.name || "Citizen Reader"}
                  </p>
                  <p className="text-xs font-mono-tabular text-muted-foreground">
                    {billingData
                      ? `${billingData.usage.dossiersCount} dossiers · ${billingData.usage.monitorsCount} monitors · ${billingData.usage.exportsThisMonth} exports/mo`
                      : "Loading workspace quotas..."}
                  </p>
                </div>
                <Link href="/membership">
                  <Button variant="outline" size="sm" className="rounded-[2px] text-xs gap-1.5 shrink-0">
                    <Sparkles className="w-3.5 h-3.5 text-primary" /> Manage Plan
                  </Button>
                </Link>
              </div>
            </section>

            {/* Print Reader Typography */}
            <section className="border border-border bg-card p-6 rounded-[2px] space-y-3">
              <h2 className="font-display text-xl font-bold">Print Reader Typography</h2>
              <p className="text-xs text-muted-foreground">
                Default serif text scale when inspecting long-form stories in Print Reader Mode.
              </p>
              <div className="flex gap-2 pt-1">
                {(["small", "medium", "large"] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setReaderFontSize(sz)}
                    className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded-[2px] border ${
                      readerFontSize === sz
                        ? "bg-foreground text-background border-foreground"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </section>

            {/* Priority Desks */}
            <section className="border border-border bg-card p-6 rounded-[2px] space-y-3">
              <h2 className="font-display text-xl font-bold">Priority Editorial Desks</h2>
              <p className="text-xs text-muted-foreground">
                Selected desks are prioritized in your Mon Édition feed.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {categories.map((cat) => {
                  const active = followedCategories.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggle(followedCategories, setFollowedCategories, cat.id)}
                      className={`px-3 py-1.5 text-xs rounded-[2px] border transition-colors ${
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
            </section>

            {/* Spectrum Focus */}
            <section className="border border-border bg-card p-6 rounded-[2px] space-y-3">
              <h2 className="font-display text-xl font-bold">Preferred Spectrum Balance</h2>
              <p className="text-xs text-muted-foreground">
                Leave all unselected for equal representation across Left, Center, and Right newsrooms.
              </p>
              <div className="flex gap-2 pt-1">
                {(["left", "center", "right"] as const).map((b) => {
                  const active = preferredBias.includes(b);
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => toggle(preferredBias, setPreferredBias, b)}
                      className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded-[2px] border ${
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
            </section>

            {/* Muted Publishers */}
            <section className="border border-border bg-card p-6 rounded-[2px] space-y-3">
              <h2 className="font-display text-xl font-bold">
                Muted Newsrooms ({mutedPublishers.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                Muted outlets are excluded from your personal Mon Édition feed (they remain visible
                in multi-source Story Hub comparisons).
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pt-1">
                {publishers.map((pub) => {
                  const muted = mutedPublishers.includes(pub.id);
                  return (
                    <button
                      key={pub.id}
                      type="button"
                      onClick={() => toggle(mutedPublishers, setMutedPublishers, pub.id)}
                      className={`px-2.5 py-1 text-xs rounded-[2px] border transition-colors ${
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
            </section>

            <div className="flex justify-end">
              <Button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="rounded-sm px-6 text-xs font-semibold uppercase tracking-wider"
                data-testid="button-save-preferences"
              >
                {saveMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                Save Reader Preferences
              </Button>
            </div>

            {/* Data Sovereignty & Account Portability */}
            <section className="border border-border border-t-2 border-t-foreground bg-card p-6 rounded-[2px] space-y-4">
              <div className="space-y-1">
                <p className="text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-primary">
                  Zero Lock-In Guarantee
                </p>
                <h2 className="font-display text-xl font-bold">
                  Data Sovereignty &amp; Account Portability
                </h2>
                <p className="text-xs font-reading text-muted-foreground max-w-2xl">
                  Download a complete, machine-readable JSON archive of your preferences, bookmarks,
                  reading ledger, dossiers, highlights, and topic monitors—or permanently purge your
                  account data from our workspace store.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExportArchive}
                  disabled={exportingArchive}
                  className="rounded-[2px] text-xs font-semibold gap-1.5 bg-background"
                  data-testid="button-export-account"
                >
                  {exportingArchive ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-primary" />
                  )}
                  Export Full Account Archive (.json)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="rounded-[2px] text-xs font-semibold text-destructive hover:text-destructive gap-1.5 bg-background"
                  data-testid="button-open-delete-account"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Account &amp; Purge Data
                </Button>
              </div>
            </section>
          </div>
        )}
      </main>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-[440px] rounded-[2px]">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-destructive">
              Permanently Delete Account
            </DialogTitle>
            <DialogDescription className="text-xs">
              This removes your profile, preferences, bookmarks, reading ledger, dossiers,
              highlights, and narrative monitors. Core seeded administrative accounts cannot be
              deleted in demo mode.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="confirm-delete-input" className="text-xs">
              Type <span className="font-mono-tabular font-bold">DELETE</span> to confirm:
            </Label>
            <Input
              id="confirm-delete-input"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="rounded-[2px] text-sm font-mono-tabular"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDialogOpen(false)}
              className="rounded-[2px] text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteConfirmText.trim() !== "DELETE" || deleteAccountMutation.isPending}
              onClick={() => deleteAccountMutation.mutate()}
              className="rounded-[2px] text-xs"
            >
              {deleteAccountMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
              Purge Account Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

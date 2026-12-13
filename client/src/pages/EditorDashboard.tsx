import { useState, useRef, useMemo } from "react";
import { Link } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { sanitizeHtmlClient } from "@/lib/sanitize";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { AuthModal } from "@/components/AuthModal";
import { BiasChip } from "@/components/BiasBar";
import { parseDateSafe } from "@shared/editorial-utils";
import type { ArticleWithDetails, VerificationChecklist, Bias } from "@shared/schema";
import { format } from "date-fns";
import {
  Plus,
  Send,
  Save,
  Upload,
  Eye,
  FileEdit,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Bold,
  Italic,
  Heading2,
  Quote,
  List,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const EMPTY_CHECKLIST: VerificationChecklist = {
  sourcesCited: false,
  neutralHeadline: false,
  biasVerified: false,
  imageCredited: false,
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export default function EditorDashboard() {
  const { user, profile, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [statusTab, setStatusTab] = useState<"all" | "draft" | "review" | "published">("all");
  const [composerOpen, setComposerOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Editor Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [bias, setBias] = useState<Bias>("center");
  const [publisherId, setPublisherId] = useState("");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [heroImageUrl, setHeroImageUrl] = useState("");
  const [heroImageCaption, setHeroImageCaption] = useState("");
  const [heroImageCredit, setHeroImageCredit] = useState("");
  const [checklist, setChecklist] = useState<VerificationChecklist>(EMPTY_CHECKLIST);

  // Correction modal for published stories
  const [correctionArticle, setCorrectionArticle] = useState<ArticleWithDetails | null>(null);
  const [correctionNote, setCorrectionNote] = useState("");

  const isStaff = !!user && (user.role === "editor" || user.role === "admin");

  const { data: myArticlesData, isLoading: articlesLoading } = useQuery({
    queryKey: ["editor-articles", user?.id],
    queryFn: () => api.articles.list({ authorId: "me", status: "all", limit: 100 }),
    enabled: isStaff,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api.categories.list(),
    enabled: isStaff,
  });

  const { data: publishers = [] } = useQuery({
    queryKey: ["publishers"],
    queryFn: () => api.publishers.list(),
    enabled: isStaff,
  });

  const defaultPublisherId = useMemo(() => {
    const flagship = publishers.find((p) => p.slug === "le-temoin");
    return flagship?.id || publishers[0]?.id || "";
  }, [publishers]);

  const myArticles = myArticlesData?.articles ?? [];
  const filteredArticles = useMemo(() => {
    if (statusTab === "all") return myArticles;
    return myArticles.filter((a) => a.status === statusTab);
  }, [myArticles, statusTab]);

  const counts = useMemo(
    () => ({
      all: myArticles.length,
      draft: myArticles.filter((a) => a.status === "draft").length,
      review: myArticles.filter((a) => a.status === "review").length,
      published: myArticles.filter((a) => a.status === "published").length,
    }),
    [myArticles]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setSlug("");
    setExcerpt("");
    setBodyHtml("");
    setBias("center");
    setPublisherId(defaultPublisherId);
    setSelectedCategoryIds(categories[0] ? [categories[0].id] : []);
    setHeroImageUrl("");
    setHeroImageCaption("");
    setHeroImageCredit("");
    setChecklist(EMPTY_CHECKLIST);
    setPreviewMode(false);
  };

  const openNewComposer = () => {
    resetForm();
    setPublisherId(defaultPublisherId);
    setSelectedCategoryIds(categories[0] ? [categories[0].id] : []);
    setComposerOpen(true);
  };

  const openEditComposer = (art: ArticleWithDetails) => {
    setEditingId(art.id);
    setTitle(art.title);
    setSlug(art.slug);
    setExcerpt(art.excerpt);
    setBodyHtml(art.bodyHtml);
    setBias(art.bias);
    setPublisherId(art.publisherId);
    setSelectedCategoryIds(art.categories.map((c) => c.id));
    setHeroImageUrl(art.heroImageUrl || "");
    setHeroImageCaption(art.heroImageCaption || "");
    setHeroImageCredit(art.heroImageCredit || "");
    setChecklist(art.verificationChecklist || EMPTY_CHECKLIST);
    setPreviewMode(false);
    setComposerOpen(true);
  };

  const saveDraftMutation = useMutation({
    mutationFn: async (submitAfterSave: boolean) => {
      const cleanSlug = slug.trim() || `${slugify(title)}-${Date.now().toString(36).slice(-4)}`;
      const payload = {
        title: title.trim(),
        slug: cleanSlug,
        excerpt: excerpt.trim(),
        bodyHtml: bodyHtml.trim(),
        bias,
        publisherId: publisherId || defaultPublisherId,
        categoryIds: selectedCategoryIds,
        heroImageUrl: heroImageUrl.trim() || null,
        heroImageCaption: heroImageCaption.trim() || null,
        heroImageCredit: heroImageCredit.trim() || null,
        verificationChecklist: checklist,
        status: "draft",
      };

      const saved = editingId
        ? await api.articles.update(editingId, payload)
        : await api.articles.create(payload);

      if (submitAfterSave) {
        return api.articles.submitReview(saved.id, checklist);
      }
      return saved;
    },
    onSuccess: (saved, submitAfterSave) => {
      queryClient.invalidateQueries({ queryKey: ["editor-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-articles"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
      toast({
        title: submitAfterSave ? "Submitted to Managing Editor Desk" : "Draft saved",
        description: submitAfterSave
          ? `“${saved.title}” is now in the Managing Editor review queue.`
          : `“${saved.title}” saved to your newsroom drafts.`,
      });
      setComposerOpen(false);
      resetForm();
    },
    onError: (err: any) => {
      toast({ title: "Save failed", description: err.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.articles.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["editor-articles"] });
      toast({ title: "Draft deleted" });
    },
    onError: (err: any) => {
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    },
  });

  const correctionMutation = useMutation({
    mutationFn: () => api.articles.addCorrection(correctionArticle!.id, correctionNote.trim()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["editor-articles"] });
      toast({
        title: "Correction notice logged",
        description: "The transparent update notice is now displayed at the top of the dispatch.",
      });
      setCorrectionArticle(null);
      setCorrectionNote("");
    },
    onError: (err: any) => {
      toast({ title: "Failed to log correction", description: err.message, variant: "destructive" });
    },
  });

  const handleImageUpload = async (file: File) => {
    setUploading(true);
    try {
      const { url } = await api.upload(file);
      setHeroImageUrl(url);
      toast({ title: "Photograph uploaded", description: "Remember to add a caption and credit." });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const insertFormat = (before: string, after: string = "") => {
    const el = bodyRef.current;
    if (!el) {
      setBodyHtml((prev) => `${prev}${before}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = bodyHtml.slice(start, end) || "text";
    const updated = bodyHtml.slice(0, start) + before + selected + after + bodyHtml.slice(end);
    setBodyHtml(updated);
  };

  const allChecklistChecked =
    checklist.sourcesCited &&
    checklist.neutralHeadline &&
    checklist.biasVerified &&
    checklist.imageCredited;

  const canSubmit =
    title.trim().length > 3 &&
    excerpt.trim().length > 10 &&
    bodyHtml.trim().length > 10 &&
    allChecklistChecked;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[1260px] w-full mx-auto px-4 sm:px-6 pt-8 pb-14">
        {authLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-12 w-72 rounded-sm" />
            <Skeleton className="h-64 w-full rounded-sm" />
          </div>
        ) : !isStaff ? (
          <div className="border border-border bg-card p-10 rounded-[2px] text-center max-w-lg mx-auto my-12 space-y-4">
            <FileEdit className="w-8 h-8 mx-auto text-primary" />
            <h1 className="font-display text-2xl font-bold">Newsroom Studio · Staff Access</h1>
            <p className="text-sm font-reading text-muted-foreground">
              {user
                ? "Your current account has Subscriber access. Sign in with a Senior Journalist or Managing Editor account to file original reporting."
                : "Sign in with a Senior Journalist or Managing Editor pressroom account to draft, verify, and submit stories."}
            </p>
            <Button
              onClick={() => setAuthOpen(true)}
              className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6"
            >
              Sign In as Pressroom Staff
            </Button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Header */}
            <header className="broadsheet-double-rule pb-5 border-b border-border flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-[11px] font-mono-tabular uppercase tracking-[0.16em] text-primary">
                  Journalist Workspace · {profile?.displayName || user.email}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.02em]">
                  Newsroom Studio
                </h1>
                <p className="font-reading text-sm text-muted-foreground">
                  Draft original reporting, complete the 4-point Verification Gate, and submit to
                  the Managing Editor Desk for publication.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {user.role === "admin" && (
                  <Link href="/admin">
                    <Button variant="outline" size="sm" className="rounded-sm text-xs bg-card gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-primary" /> Managing Editor Console
                    </Button>
                  </Link>
                )}
                <Button
                  onClick={openNewComposer}
                  className="rounded-sm text-xs font-semibold uppercase tracking-wider gap-1.5"
                  data-testid="button-new-article"
                >
                  <Plus className="w-4 h-4" /> New Dispatch
                </Button>
              </div>
            </header>

            {/* Inline Composer or Dispatch Ledger */}
            {composerOpen ? (
              <section
                aria-label="Dispatch composer"
                className="border border-foreground/25 bg-card p-6 rounded-[2px] space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border">
                  <h2 className="font-display text-2xl font-bold">
                    {editingId ? "Edit Dispatch" : "File New Original Dispatch"}
                  </h2>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={previewMode ? "default" : "outline"}
                      size="sm"
                      onClick={() => setPreviewMode((v) => !v)}
                      className="rounded-sm text-xs gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {previewMode ? "Back to Editor" : "Live Broadsheet Preview"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setComposerOpen(false);
                        resetForm();
                      }}
                      className="rounded-sm text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>

                {previewMode ? (
                  <div className="max-w-3xl mx-auto py-4 space-y-5">
                    <div className="flex items-center gap-2">
                      <BiasChip bias={bias} />
                      <span className="text-xs font-mono-tabular uppercase tracking-wider text-muted-foreground">
                        Broadsheet Preview
                      </span>
                    </div>
                    <h1 className="font-display text-4xl font-bold leading-tight">
                      {title || "Untitled Dispatch"}
                    </h1>
                    <p className="font-reading text-lg text-muted-foreground">{excerpt}</p>
                    {heroImageUrl && (
                      <figure className="space-y-1.5">
                        <img
                          src={heroImageUrl}
                          alt={title}
                          className="w-full aspect-[16/9] object-cover border border-border"
                        />
                        {(heroImageCaption || heroImageCredit) && (
                          <figcaption className="text-xs text-muted-foreground flex justify-between">
                            <span className="italic font-reading">{heroImageCaption}</span>
                            <span className="font-mono-tabular">{heroImageCredit}</span>
                          </figcaption>
                        )}
                      </figure>
                    )}
                    <div
                      className="font-reading text-[17px] leading-[1.78] editorial-dropcap [&_p]:mb-4 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-4 [&_blockquote]:italic"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtmlClient(bodyHtml) }}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* Left 8 Columns: Story Fields */}
                    <div className="lg:col-span-8 space-y-5">
                      <div className="space-y-1.5">
                        <Label htmlFor="editor-title" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Headline *
                        </Label>
                        <Input
                          id="editor-title"
                          value={title}
                          onChange={(e) => {
                            setTitle(e.target.value);
                            if (!editingId) setSlug(slugify(e.target.value));
                          }}
                          placeholder="Clear, verifiable broadsheet headline..."
                          className="rounded-sm font-display text-lg h-11"
                          data-testid="input-editor-title"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="editor-slug" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            URL Slug
                          </Label>
                          <Input
                            id="editor-slug"
                            value={slug}
                            onChange={(e) => setSlug(slugify(e.target.value))}
                            placeholder="auto-generated-from-headline"
                            className="rounded-sm font-mono-tabular text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="editor-bias" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Editorial Lean Tag *
                          </Label>
                          <select
                            id="editor-bias"
                            value={bias}
                            onChange={(e) => setBias(e.target.value as Bias)}
                            className="w-full h-10 px-3 text-sm border border-input bg-background rounded-sm"
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="editor-excerpt" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Standfirst / Excerpt *
                        </Label>
                        <Textarea
                          id="editor-excerpt"
                          value={excerpt}
                          onChange={(e) => setExcerpt(e.target.value)}
                          placeholder="Two-sentence factual summary of the verified reporting..."
                          rows={2}
                          className="rounded-sm font-reading"
                          data-testid="textarea-editor-excerpt"
                        />
                      </div>

                      {/* Body with Formatting Toolbar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="editor-body" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Article Body (HTML Supported &amp; Sanitized) *
                          </Label>
                          <div className="flex items-center gap-1 border border-border bg-background rounded-[2px] p-0.5">
                            <button
                              type="button"
                              title="Section Heading"
                              onClick={() => insertFormat("<h2>", "</h2>")}
                              className="p-1.5 hover:bg-muted rounded-[2px]"
                            >
                              <Heading2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Bold"
                              onClick={() => insertFormat("<strong>", "</strong>")}
                              className="p-1.5 hover:bg-muted rounded-[2px]"
                            >
                              <Bold className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Italic"
                              onClick={() => insertFormat("<em>", "</em>")}
                              className="p-1.5 hover:bg-muted rounded-[2px]"
                            >
                              <Italic className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Blockquote"
                              onClick={() => insertFormat("<blockquote>", "</blockquote>")}
                              className="p-1.5 hover:bg-muted rounded-[2px]"
                            >
                              <Quote className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Bullet List"
                              onClick={() => insertFormat("<ul>\n  <li>", "</li>\n</ul>")}
                              className="p-1.5 hover:bg-muted rounded-[2px]"
                            >
                              <List className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <Textarea
                          id="editor-body"
                          ref={bodyRef}
                          value={bodyHtml}
                          onChange={(e) => setBodyHtml(e.target.value)}
                          placeholder="<p>Write your dispatch paragraphs here...</p>"
                          rows={10}
                          className="rounded-sm font-mono-tabular text-xs leading-relaxed"
                          data-testid="textarea-editor-body"
                        />
                      </div>

                      {/* Hero Photograph Uploader + Caption & Credit */}
                      <div className="border border-border bg-background/60 p-4 rounded-[2px] space-y-3">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            Lead Photograph &amp; Attribution
                          </Label>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleImageUpload(f);
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={uploading}
                            onClick={() => fileInputRef.current?.click()}
                            className="h-7 rounded-sm text-xs gap-1.5"
                          >
                            {uploading ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            Upload Image
                          </Button>
                        </div>
                        <Input
                          value={heroImageUrl}
                          onChange={(e) => setHeroImageUrl(e.target.value)}
                          placeholder="Paste image URL or upload above..."
                          aria-label="Hero image URL"
                          className="rounded-sm text-xs"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            value={heroImageCaption}
                            onChange={(e) => setHeroImageCaption(e.target.value)}
                            placeholder="Photo caption (e.g. Parliament session in Brussels)"
                            aria-label="Photo caption"
                            className="rounded-sm text-xs"
                          />
                          <Input
                            value={heroImageCredit}
                            onChange={(e) => setHeroImageCredit(e.target.value)}
                            placeholder="Photo credit (e.g. Le Témoin / AFP)"
                            aria-label="Photo credit"
                            className="rounded-sm text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Right 4 Columns: Desk Selection + Verification Gate */}
                    <div className="lg:col-span-4 space-y-6">
                      {/* Publisher */}
                      <div className="space-y-1.5">
                        <Label htmlFor="editor-publisher" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Publishing Desk / Outlet
                        </Label>
                        <select
                          id="editor-publisher"
                          value={publisherId || defaultPublisherId}
                          onChange={(e) => setPublisherId(e.target.value)}
                          className="w-full h-10 px-3 text-sm border border-input bg-background rounded-sm"
                        >
                          {publishers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Categories */}
                      <div className="space-y-2">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Editorial Desks
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {categories.map((cat) => {
                            const selected = selectedCategoryIds.includes(cat.id);
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() =>
                                  setSelectedCategoryIds(
                                    selected
                                      ? selectedCategoryIds.filter((x) => x !== cat.id)
                                      : [...selectedCategoryIds, cat.id]
                                  )
                                }
                                className={`px-2.5 py-1 text-xs rounded-[2px] border ${
                                  selected
                                    ? "bg-foreground text-background border-foreground font-semibold"
                                    : "border-border text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {cat.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Mandatory 4-Point Verification Gate */}
                      <div className="border border-foreground/25 bg-secondary/45 p-4 rounded-[2px] space-y-3">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-foreground">
                          <ShieldCheck className="w-4 h-4 text-primary" />
                          Pre-Submission Verification Gate
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          All four standards must be attested before submitting to the Managing
                          Editor Review Desk.
                        </p>
                        <div className="space-y-2.5 pt-1">
                          {(
                            [
                              {
                                key: "sourcesCited",
                                label: "Primary sources & documents cited explicitly",
                              },
                              {
                                key: "neutralHeadline",
                                label: "Headline audited for neutral, non-sensational framing",
                              },
                              {
                                key: "biasVerified",
                                label: "Political lean & desk categorization verified",
                              },
                              {
                                key: "imageCredited",
                                label: "Visuals captioned and credited (or text-only dispatch)",
                              },
                            ] as const
                          ).map((item) => (
                            <label
                              key={item.key}
                              className="flex items-start gap-2.5 text-xs cursor-pointer"
                            >
                              <Checkbox
                                checked={checklist[item.key]}
                                onCheckedChange={(checked) =>
                                  setChecklist((prev) => ({ ...prev, [item.key]: !!checked }))
                                }
                                data-testid={`checkbox-${item.key}`}
                              />
                              <span className="leading-snug text-foreground/90">{item.label}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="space-y-2.5 pt-2">
                        <Button
                          type="button"
                          onClick={() => saveDraftMutation.mutate(true)}
                          disabled={!canSubmit || saveDraftMutation.isPending}
                          className="w-full rounded-sm text-xs font-semibold uppercase tracking-wider gap-1.5 h-10"
                          data-testid="button-submit-for-review"
                        >
                          {saveDraftMutation.isPending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          Submit for Editorial Review
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => saveDraftMutation.mutate(false)}
                          disabled={
                            title.trim().length < 2 ||
                            excerpt.trim().length < 2 ||
                            bodyHtml.trim().length < 2 ||
                            saveDraftMutation.isPending
                          }
                          className="w-full rounded-sm text-xs font-semibold uppercase tracking-wider gap-1.5 h-9"
                          data-testid="button-save-draft"
                        >
                          <Save className="w-3.5 h-3.5" /> Save as Draft
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            ) : (
              /* My Dispatches Ledger */
              <section className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
                  {(
                    [
                      { id: "all", label: `All (${counts.all})` },
                      { id: "draft", label: `Drafts (${counts.draft})` },
                      { id: "review", label: `In Review (${counts.review})` },
                      { id: "published", label: `Published (${counts.published})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStatusTab(t.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] border transition-colors ${
                        statusTab === t.id
                          ? "bg-foreground text-background border-foreground"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {articlesLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-24 w-full rounded-sm" />
                    ))}
                  </div>
                ) : filteredArticles.length === 0 ? (
                  <div className="border border-border bg-card p-12 rounded-[2px] text-center space-y-3">
                    <h2 className="font-display text-xl font-bold">No dispatches in this stage</h2>
                    <p className="text-sm text-muted-foreground">
                      Start a new original dispatch to write and submit for Managing Editor review.
                    </p>
                    <Button onClick={openNewComposer} className="rounded-sm text-xs uppercase tracking-wider">
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> New Dispatch
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-border border border-border bg-card rounded-[2px]">
                    {filteredArticles.map((art) => {
                      const d = parseDateSafe(art.updatedAt ?? art.createdAt);
                      return (
                        <div
                          key={art.id}
                          className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
                        >
                          <div className="space-y-2 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-[2px] ${
                                  art.status === "published"
                                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-700/25"
                                    : art.status === "review"
                                    ? "bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-700/25"
                                    : "bg-muted text-muted-foreground border border-border"
                                }`}
                              >
                                {art.status === "published" ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <Clock className="w-3 h-3" />
                                )}
                                {art.status === "review" ? "In Review" : art.status}
                              </span>
                              <BiasChip bias={art.bias} size="xs" />
                              <span className="font-mono-tabular text-[11px] text-muted-foreground">
                                Updated {d ? format(d, "dd MMM yyyy, HH:mm") : "Recently"}
                              </span>
                            </div>

                            <h3 className="font-display text-xl font-bold leading-snug">
                              {art.title}
                            </h3>
                            <p className="text-xs font-reading text-muted-foreground line-clamp-2">
                              {art.excerpt}
                            </p>

                            {/* Revision Notes Banner from Managing Editor */}
                            {art.reviewNotes && art.status === "draft" && (
                              <div className="mt-2 p-3 border-l-4 border-primary bg-secondary/50 text-xs space-y-1">
                                <p className="font-bold uppercase tracking-wider text-primary flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> Revision Requested by Managing Editor
                                </p>
                                <p className="font-reading text-foreground">{art.reviewNotes}</p>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {art.status === "published" && (
                              <>
                                <Link href={`/article/${art.id}`}>
                                  <Button variant="outline" size="sm" className="h-8 rounded-sm text-xs gap-1">
                                    View <ExternalLink className="w-3 h-3" />
                                  </Button>
                                </Link>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setCorrectionArticle(art)}
                                  className="h-8 rounded-sm text-xs gap-1"
                                >
                                  <AlertTriangle className="w-3 h-3" /> Log Correction
                                </Button>
                              </>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditComposer(art)}
                              className="h-8 rounded-sm text-xs gap-1"
                            >
                              <FileEdit className="w-3 h-3" /> Edit
                            </Button>
                            {art.status !== "published" && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteMutation.mutate(art.id)}
                                className="h-8 rounded-sm text-xs text-destructive hover:text-destructive"
                                aria-label={`Delete draft ${art.title}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>

      {/* Transparent Correction Modal */}
      <Dialog open={!!correctionArticle} onOpenChange={(o) => !o && setCorrectionArticle(null)}>
        <DialogContent className="sm:max-w-[460px] rounded-sm bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-bold">
              Log Editorial Correction
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This signed notice will appear permanently at the top of “{correctionArticle?.title}”.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              correctionMutation.mutate();
            }}
            className="space-y-4 mt-2"
          >
            <Textarea
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder="Clarify the updated figure, name, or attribution..."
              rows={4}
              required
              minLength={5}
              className="rounded-sm text-sm"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-sm" onClick={() => setCorrectionArticle(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={correctionMutation.isPending || correctionNote.trim().length < 5}
                className="rounded-sm text-xs uppercase tracking-wider"
              >
                Publish Correction Notice
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      <NewsFooter />
    </div>
  );
}

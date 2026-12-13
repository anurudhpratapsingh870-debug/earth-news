import { useState } from "react";
import { Link } from "wouter";
import { Bookmark, BookmarkCheck, ShieldCheck } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import type { ArticleWithDetails } from "@shared/schema";
import { parseDateSafe, formatSourceCount } from "@shared/editorial-utils";
import { BiasBar, BiasChip, getArticleBiasProps } from "./BiasBar";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

interface StoryCardProps {
  article: ArticleWithDetails;
  variant?: "hero" | "featured" | "compact" | "list";
  isBookmarked?: boolean;
  onBookmarkToggle?: (articleId: string, saved: boolean) => void;
}

export function StoryCard({
  article,
  variant = "featured",
  isBookmarked = false,
  onBookmarkToggle,
}: StoryCardProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [saved, setSaved] = useState(isBookmarked);
  const [busy, setBusy] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const pubDate = parseDateSafe(article.publishedAt ?? article.createdAt);
  const timeAgo = pubDate ? formatDistanceToNow(pubDate, { addSuffix: true }) : "Recently";
  const category = article.categories?.[0]?.name || "World";
  const sourceCount = article.sourceCount ?? article.clusterBias?.total ?? 1;
  const biasProps = getArticleBiasProps(article.bias, article.clusterBias);
  const isOriginal = article.isOriginal || article.publisher?.slug === "le-temoin";
  const hasCorrection = (article.corrections?.length ?? 0) > 0;

  const handleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast({
        title: "Sign in to save dispatches",
        description: "Create a free subscriber account or sign in to build your reading archive.",
      });
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (saved) {
        await api.bookmarks.remove(article.id);
        setSaved(false);
        onBookmarkToggle?.(article.id, false);
      } else {
        await api.bookmarks.add(article.id);
        setSaved(true);
        onBookmarkToggle?.(article.id, true);
      }
    } catch (err: any) {
      toast({ title: "Could not update bookmark", description: err.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (variant === "hero") {
    return (
      <article className="group flex flex-col border-b border-border pb-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-sans uppercase tracking-[0.1em] text-muted-foreground">
            <span className="font-bold text-primary">{category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{formatSourceCount(sourceCount)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{timeAgo}</span>
            {isOriginal && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-foreground text-background text-[10px] font-semibold tracking-[0.08em] rounded-[2px]">
                <ShieldCheck className="w-3 h-3" /> Le Témoin Original
              </span>
            )}
            {hasCorrection && (
              <span className="px-1.5 py-0.5 border border-amber-700/40 bg-amber-500/10 text-amber-900 dark:text-amber-300 text-[10px] font-semibold rounded-[2px]">
                Updated
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleBookmark}
            aria-label={saved ? `Remove "${article.title}" from bookmarks` : `Save "${article.title}"`}
            className="p-1.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            {saved ? <BookmarkCheck className="w-4 h-4 text-primary" /> : <Bookmark className="w-4 h-4" />}
          </button>
        </div>

        <Link href={`/article/${article.id}`} className="block space-y-4">
          {article.heroImageUrl && !imgFailed && (
            <div className="overflow-hidden border border-border bg-muted aspect-[16/9]">
              <img
                src={article.heroImageUrl}
                alt={article.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-500"
              />
            </div>
          )}

          <div className="space-y-2.5">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold leading-[1.14] tracking-[-0.02em] text-foreground group-hover:text-primary transition-colors">
              {article.title}
            </h1>
            <p className="font-reading text-base text-muted-foreground leading-relaxed line-clamp-3">
              {article.excerpt}
            </p>
          </div>
        </Link>

        <div className="mt-4 pt-3 border-t border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-foreground">{article.publisher?.name}</span>
            <BiasChip bias={article.bias} size="xs" />
          </div>
          <div className="w-full sm:w-56">
            <BiasBar
              leftPercent={biasProps.leftPercent}
              centerPercent={biasProps.centerPercent}
              rightPercent={biasProps.rightPercent}
              isSingleSource={biasProps.isSingleSource}
              singleSourceBias={biasProps.singleSourceBias}
              height="sm"
              showMajority
            />
          </div>
        </div>
      </article>
    );
  }

  if (variant === "compact") {
    return (
      <article className="group py-4 border-b border-border last:border-b-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-sans uppercase tracking-[0.1em] text-muted-foreground">
              <span className="font-bold text-primary">{category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{formatSourceCount(sourceCount)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{timeAgo}</span>
            </div>
            <Link href={`/article/${article.id}`} className="block">
              <h3 className="font-display text-[17px] font-bold leading-[1.24] text-foreground group-hover:text-primary transition-colors line-clamp-3">
                {article.title}
              </h3>
            </Link>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-medium text-muted-foreground truncate">
                {article.publisher?.name}
              </span>
              <BiasChip bias={article.bias} size="xs" />
            </div>
            <BiasBar
              leftPercent={biasProps.leftPercent}
              centerPercent={biasProps.centerPercent}
              rightPercent={biasProps.rightPercent}
              isSingleSource={biasProps.isSingleSource}
              singleSourceBias={biasProps.singleSourceBias}
              height="xs"
            />
          </div>

          {article.heroImageUrl && !imgFailed && (
            <Link
              href={`/article/${article.id}`}
              className="shrink-0 w-24 h-20 overflow-hidden border border-border bg-muted"
            >
              <img
                src={article.heroImageUrl}
                alt={article.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            </Link>
          )}
        </div>
      </article>
    );
  }

  if (variant === "list") {
    return (
      <article className="group py-4 border-b border-border flex flex-col sm:flex-row gap-4">
        {article.heroImageUrl && !imgFailed && (
          <Link
            href={`/article/${article.id}`}
            className="shrink-0 w-full sm:w-44 h-36 sm:h-28 overflow-hidden border border-border bg-muted"
          >
            <img
              src={article.heroImageUrl}
              alt={article.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          </Link>
        )}
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-sans uppercase tracking-[0.1em] text-muted-foreground">
                <span className="font-bold text-primary">{category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{formatSourceCount(sourceCount)}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{timeAgo}</span>
                {isOriginal && (
                  <span className="px-1.5 py-0.5 bg-foreground text-background text-[9px] font-semibold rounded-[2px]">
                    Original
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleBookmark}
                aria-label={saved ? `Remove "${article.title}" from bookmarks` : `Save "${article.title}"`}
                className="p-1 text-muted-foreground hover:text-foreground transition-colors"
              >
                {saved ? <BookmarkCheck className="w-3.5 h-3.5 text-primary" /> : <Bookmark className="w-3.5 h-3.5" />}
              </button>
            </div>

            <Link href={`/article/${article.id}`} className="block space-y-1">
              <h3 className="font-display text-lg font-bold leading-[1.24] text-foreground group-hover:text-primary transition-colors line-clamp-2">
                {article.title}
              </h3>
              <p className="text-sm font-reading text-muted-foreground line-clamp-2">
                {article.excerpt}
              </p>
            </Link>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-foreground">{article.publisher?.name}</span>
              <BiasChip bias={article.bias} size="xs" />
            </div>
            <div className="w-40">
              <BiasBar
                leftPercent={biasProps.leftPercent}
                centerPercent={biasProps.centerPercent}
                rightPercent={biasProps.rightPercent}
                isSingleSource={biasProps.isSingleSource}
                singleSourceBias={biasProps.singleSourceBias}
                height="xs"
                showMajority
              />
            </div>
          </div>
        </div>
      </article>
    );
  }

  // Default: featured editorial grid card
  return (
    <article className="group flex flex-col border border-border bg-card rounded-[2px] overflow-hidden hover:border-foreground/30 transition-colors">
      {article.heroImageUrl && !imgFailed && (
        <Link href={`/article/${article.id}`} className="block aspect-[16/10] overflow-hidden bg-muted border-b border-border">
          <img
            src={article.heroImageUrl}
            alt={article.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-400"
          />
        </Link>
      )}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-sans uppercase tracking-[0.1em] text-muted-foreground">
              <span className="font-bold text-primary">{category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{formatSourceCount(sourceCount)}</span>
              {isOriginal && (
                <span className="px-1 py-0.5 bg-foreground text-background text-[9px] font-semibold rounded-[2px]">
                  Original
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleBookmark}
              aria-label={saved ? `Remove "${article.title}" from bookmarks` : `Save "${article.title}"`}
              className="p-1 text-muted-foreground hover:text-foreground transition-colors"
            >
              {saved ? <BookmarkCheck className="w-3.5 h-3.5 text-primary" /> : <Bookmark className="w-3.5 h-3.5" />}
            </button>
          </div>

          <Link href={`/article/${article.id}`} className="block space-y-1.5">
            <h3 className="font-display text-lg font-bold leading-[1.24] text-foreground group-hover:text-primary transition-colors line-clamp-3">
              {article.title}
            </h3>
            <p className="text-xs font-reading text-muted-foreground leading-relaxed line-clamp-2">
              {article.excerpt}
            </p>
          </Link>
        </div>

        <div className="pt-3 border-t border-border/70 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-foreground truncate">{article.publisher?.name}</span>
            <span className="font-mono-tabular text-[11px] text-muted-foreground shrink-0">
              {timeAgo}
            </span>
          </div>
          <BiasBar
            leftPercent={biasProps.leftPercent}
            centerPercent={biasProps.centerPercent}
            rightPercent={biasProps.rightPercent}
            isSingleSource={biasProps.isSingleSource}
            singleSourceBias={biasProps.singleSourceBias}
            height="xs"
            showMajority
          />
        </div>
      </div>
    </article>
  );
}

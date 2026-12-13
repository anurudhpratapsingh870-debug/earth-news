import { Link } from "wouter";
import type { ArticleWithDetails } from "@shared/schema";

interface BreakingTickerProps {
  articles: ArticleWithDetails[];
}

export function BreakingTicker({ articles }: BreakingTickerProps) {
  const items = articles.slice(0, 8);
  if (items.length === 0) return null;

  return (
    <div
      className="border-b border-border bg-card/80 text-foreground"
      role="region"
      aria-label="Latest press wire dispatches"
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 flex items-center h-9 overflow-hidden">
        <span className="shrink-0 mr-4 px-2 py-0.5 bg-primary text-primary-foreground text-[10px] font-sans font-bold uppercase tracking-[0.14em] rounded-[2px]">
          Wire
        </span>
        <div className="flex-1 overflow-hidden relative">
          <div className="flex items-center gap-8 whitespace-nowrap animate-ticker">
            {[...items, ...items].map((item, idx) => (
              <Link
                key={`${item.id}-${idx}`}
                href={`/article/${item.id}`}
                className="inline-flex items-center gap-2 text-xs text-foreground/85 hover:text-primary transition-colors"
              >
                <span className="font-mono-tabular text-[10px] uppercase tracking-wider text-muted-foreground">
                  {item.publisher?.name}
                </span>
                <span className="font-medium">{item.title}</span>
                <span aria-hidden="true" className="text-border ml-4">
                  ◆
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

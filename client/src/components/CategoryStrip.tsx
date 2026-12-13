import type { Category } from "@shared/schema";

interface CategoryStripProps {
  categories: Category[];
  activeCategory: string;
  onSelectCategory: (slug: string) => void;
  activeTopic?: string;
  onSelectTopic?: (topic: string) => void;
}

const FEATURED_DOSSIERS = [
  "AI Governance",
  "Central Banks",
  "Energy & Climate",
  "Trade Tariffs",
  "Public Health",
];

export function CategoryStrip({
  categories,
  activeCategory,
  onSelectCategory,
  activeTopic = "",
  onSelectTopic,
}: CategoryStripProps) {
  return (
    <div className="border-b border-border bg-background">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 h-11 overflow-x-auto scrollbar-hide">
        {/* Desks */}
        <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Editorial desks">
          <button
            type="button"
            role="tab"
            aria-selected={!activeCategory && !activeTopic}
            onClick={() => {
              onSelectCategory("");
              onSelectTopic?.("");
            }}
            className={`px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.09em] transition-colors border-b-2 ${
              !activeCategory && !activeTopic
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            All Desks
          </button>
          {categories.map((cat) => {
            const isSelected = activeCategory === cat.slug || activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectTopic?.("");
                  onSelectCategory(isSelected ? "" : cat.slug);
                }}
                className={`px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.09em] transition-colors border-b-2 ${
                  isSelected
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        {/* Active Dossiers / Topics */}
        {onSelectTopic && (
          <div className="hidden xl:flex items-center gap-2 shrink-0 pl-4 border-l border-border">
            <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
              Dossiers:
            </span>
            {FEATURED_DOSSIERS.map((topic) => {
              const selected = activeTopic.toLowerCase() === topic.toLowerCase();
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => onSelectTopic(selected ? "" : topic)}
                  className={`px-2 py-0.5 text-[11px] font-medium border transition-colors rounded-[2px] ${
                    selected
                      ? "bg-foreground text-background border-foreground"
                      : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/40"
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

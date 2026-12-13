import { BRAND } from "@shared/brand";

interface BrandMastheadProps {
  size?: "sm" | "md" | "lg";
  showSubtitle?: boolean;
  className?: string;
}

export function BrandMasthead({
  size = "md",
  showSubtitle = false,
  className = "",
}: BrandMastheadProps) {
  const titleSize =
    size === "lg"
      ? "text-3xl sm:text-4xl tracking-[-0.025em]"
      : size === "sm"
      ? "text-xl tracking-[-0.02em]"
      : "text-2xl sm:text-[26px] tracking-[-0.025em]";

  const markSize = size === "lg" ? "w-9 h-9 text-sm" : size === "sm" ? "w-6 h-6 text-[10px]" : "w-7 h-7 text-xs";

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        aria-hidden="true"
        className={`${markSize} shrink-0 border border-foreground bg-foreground text-background font-display font-bold flex items-center justify-center leading-none select-none`}
      >
        {BRAND.shortMark}
      </span>
      <div className="flex flex-col">
        <span className={`font-display font-bold leading-none text-foreground ${titleSize}`}>
          {BRAND.name}
        </span>
        {showSubtitle && (
          <span className="mt-1 text-[10px] font-sans uppercase tracking-[0.18em] text-muted-foreground leading-none">
            {BRAND.motto}
          </span>
        )}
      </div>
    </div>
  );
}

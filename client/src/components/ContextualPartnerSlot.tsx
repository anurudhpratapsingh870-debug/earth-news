import { useState } from "react";
import { Link } from "wouter";
import { matchContextualPartner } from "@shared/contextual-ads";
import type { RegionBucket } from "@shared/visual-intelligence";
import { ArrowRight, EyeOff, ShieldCheck } from "lucide-react";

interface ContextualPartnerSlotProps {
  deskSlug?: string | null;
  region?: RegionBucket | "ALL";
}

const STORAGE_KEY = "letemoin_hide_contextual_slots";

export function ContextualPartnerSlot({ deskSlug, region = "ALL" }: ContextualPartnerSlotProps) {
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (hidden) return null;

  const partner = matchContextualPartner({
    deskSlug,
    region,
    placementsEnabled: true,
  });

  if (!partner) return null;

  const dismissSlot = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage failure
    }
    setHidden(true);
  };

  return (
    <aside
      aria-label="Contextual Partner Disclosure"
      data-testid="contextual-partner-slot"
      className="border border-border bg-secondary/35 p-4 rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-mono-tabular uppercase tracking-[0.14em] text-muted-foreground">
          <span className="font-semibold text-foreground">{partner.categoryTag}</span>
          <span aria-hidden="true">·</span>
          <span>Editorial Separation Guaranteed</span>
        </div>
        <p className="font-display text-base font-bold text-foreground leading-snug">
          {partner.headline}
        </p>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
          {partner.description}{" "}
          <span className="inline-flex items-center gap-1 text-[11px] text-foreground/80">
            <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
            {partner.targetingGuarantee}
          </span>
        </p>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <Link
          href={partner.destinationPath}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-foreground/25 bg-card hover:border-foreground text-xs font-semibold rounded-[2px] transition-colors whitespace-nowrap"
        >
          {partner.destinationLabel} <ArrowRight className="w-3.5 h-3.5" />
        </Link>
        <button
          type="button"
          onClick={dismissSlot}
          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
          title="Hide contextual slots in this browser"
        >
          <EyeOff className="w-3 h-3" /> Hide
        </button>
      </div>
    </aside>
  );
}

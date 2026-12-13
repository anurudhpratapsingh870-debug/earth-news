import { Link } from "wouter";
import { BRAND } from "@shared/brand";
import { BrandMasthead } from "./BrandMasthead";

export function NewsFooter() {
  return (
    <footer className="mt-16 border-t-2 border-foreground bg-secondary/40 text-foreground">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-border">
          {/* Masthead & Charter Statement */}
          <div className="md:col-span-5 space-y-4">
            <BrandMasthead size="md" showSubtitle />
            <p className="text-sm font-reading text-muted-foreground leading-relaxed max-w-md">
              {BRAND.description} Every dispatch is indexed alongside its newsroom ownership,
              factuality dossier, and contrasting coverage across the political spectrum.
            </p>
            <div className="pt-1 flex items-center gap-4 text-[11px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
              <span>Paris · Geneva · New York</span>
              <span aria-hidden="true">·</span>
              <span>ISSN 2964-0182</span>
            </div>
          </div>

          {/* Editions & Desks */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
              Editions
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/" className="hover:text-foreground transition-colors">
                  À la Une (Front Page)
                </Link>
              </li>
              <li>
                <Link href="/briefing" className="hover:text-foreground transition-colors">
                  5-Min Visual Briefing
                </Link>
              </li>
              <li>
                <Link href="/atlas" className="hover:text-foreground transition-colors">
                  Story Atlas &amp; Coverage Map
                </Link>
              </li>
              <li>
                <Link href="/for-you" className="hover:text-foreground transition-colors">
                  Mon Édition
                </Link>
              </li>
              <li>
                <Link href="/blindspot" className="hover:text-foreground transition-colors">
                  Angles Morts
                </Link>
              </li>
              <li>
                <Link href="/publishers" className="hover:text-foreground transition-colors">
                  Sources &amp; Ownership
                </Link>
              </li>
            </ul>
          </div>

          {/* Reader Ledger */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
              Workspace
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/dossiers" className="hover:text-foreground transition-colors">
                  Research Dossiers
                </Link>
              </li>
              <li>
                <Link href="/monitors" className="hover:text-foreground transition-colors">
                  Narrative Monitors
                </Link>
              </li>
              <li>
                <Link href="/my-bias" className="hover:text-foreground transition-colors">
                  My Media Diet
                </Link>
              </li>
              <li>
                <Link href="/bookmarks" className="hover:text-foreground transition-colors">
                  Saved Stories
                </Link>
              </li>
              <li>
                <Link href="/history" className="hover:text-foreground transition-colors">
                  Reading Ledger
                </Link>
              </li>
              <li>
                <Link href="/settings" className="hover:text-foreground transition-colors">
                  Preferences &amp; Export
                </Link>
              </li>
            </ul>
          </div>

          {/* Governance & Trust */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-sans font-bold uppercase tracking-[0.14em] text-foreground">
              Editorial Trust &amp; Support
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link href="/membership" className="hover:text-foreground transition-colors">
                  Membership &amp; Workspace Tiers
                </Link>
              </li>
              <li>
                <Link href="/methodology" className="hover:text-foreground transition-colors">
                  Charte Éditoriale &amp; Methodology
                </Link>
              </li>
              <li>
                <Link href="/methodology#corrections" className="hover:text-foreground transition-colors">
                  Corrections &amp; Accountability Log
                </Link>
              </li>
              <li>
                <Link href="/dashboard" className="hover:text-foreground transition-colors">
                  Newsroom Studio (Staff)
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:text-foreground transition-colors">
                  Managing Editor Desk
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Colophon */}
        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <p className="font-mono-tabular">
            © {BRAND.foundedYear} {BRAND.copyrightHolder}. Independent Non-Profit Journalism.
          </p>
          <p className="text-[11px]">
            Ratings synthesized from independent media-bias registries. No algorithmic sensationalism.
          </p>
        </div>
      </div>
    </footer>
  );
}

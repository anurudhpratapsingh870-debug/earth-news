import { Link } from "wouter";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { BRAND } from "@shared/brand";
import { BiasBar, BiasChip, FactualityChip } from "@/components/BiasBar";
import { ShieldCheck, Scale, EyeOff, FileCheck2, Building2, AlertTriangle, Globe2, Clock } from "lucide-react";

export default function MethodologyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />

      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-12">
        {/* Masthead Header */}
        <header className="broadsheet-double-rule pb-6 border-b border-border space-y-3">
          <p className="text-[11px] font-mono-tabular uppercase tracking-[0.18em] text-primary">
            Charte Éditoriale · Public Standards
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight tracking-[-0.02em]">
            How {BRAND.name} Rates Bias, Verifies Reporting &amp; Corrects Errors
          </h1>
          <p className="font-reading text-lg text-muted-foreground leading-relaxed max-w-3xl">
            Trust in journalism cannot be asserted; it must be inspectable. Below is the complete,
            deterministic methodology governing every spectrum bar, ownership dossier, Angles Morts
            alert, and newsroom correction published in our editions.
          </p>
        </header>

        {/* Section 1: Political Spectrum Synthesis */}
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <Scale className="w-4 h-4" /> 01 · Political Spectrum Ratings
          </div>
          <h2 className="font-display text-2xl font-bold">Three-Point Print-Ink Classification</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Every indexed newsroom is assigned a Left, Center, or Right editorial lean synthesized
            from independent media-bias registries (AllSides, Ad Fontes Media, and Media Bias/Fact
            Check) alongside editorial board stance audits. We never use opaque automated sentiment
            scoring to guess an article’s politics.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="border border-border bg-card p-4 rounded-[2px] space-y-2">
              <BiasChip bias="left" />
              <p className="text-xs font-reading text-muted-foreground leading-relaxed">
                Outlets whose framing, story selection, and editorial commentary consistently lean
                progressive or center-left.
              </p>
            </div>
            <div className="border border-border bg-card p-4 rounded-[2px] space-y-2">
              <BiasChip bias="center" />
              <p className="text-xs font-reading text-muted-foreground leading-relaxed">
                Wire services, public broadcasters, and broadsheets emphasizing multi-perspective
                attribution with minimal partisan framing.
              </p>
            </div>
            <div className="border border-border bg-card p-4 rounded-[2px] space-y-2">
              <BiasChip bias="right" />
              <p className="text-xs font-reading text-muted-foreground leading-relaxed">
                Outlets whose framing, story selection, and editorial commentary consistently lean
                conservative or center-right.
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Angles Morts Formula */}
        <section className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <EyeOff className="w-4 h-4" /> 02 · Angles Morts (Blindspot) Threshold
          </div>
          <h2 className="font-display text-2xl font-bold">Strict Cluster-Level Detection</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Unlike aggregators that label single-source articles as “blindspots,” {BRAND.name} only
            flags a story cluster in <Link href="/blindspot" className="text-primary underline">Angles Morts</Link>{" "}
            when at least two distinct newsrooms cover the same event and the distribution meets our
            mathematical skew threshold:
          </p>
          <div className="border border-border bg-card p-5 rounded-[2px] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider">Missed by Left</p>
                <p className="text-xs text-muted-foreground">
                  ≥ 65% of covering outlets lean Right, and ≤ 15% lean Left.
                </p>
                <BiasBar leftPercent={0} centerPercent={25} rightPercent={75} height="sm" showLabels />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider">Missed by Right</p>
                <p className="text-xs text-muted-foreground">
                  ≥ 65% of covering outlets lean Left, and ≤ 15% lean Right.
                </p>
                <BiasBar leftPercent={75} centerPercent={25} rightPercent={0} height="sm" showLabels />
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Factuality & Ownership Dossiers */}
        <section className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <Building2 className="w-4 h-4" /> 03 · Ownership &amp; Factuality Transparency
          </div>
          <h2 className="font-display text-2xl font-bold">Open Access to Source Governance</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Every publisher entry in our{" "}
            <Link href="/publishers" className="text-primary underline">Sources &amp; Ownership Atlas</Link>{" "}
            lists its controlling entity (nonprofit foundation, publicly traded corporation,
            private individual, or public broadcaster) alongside its historical factuality record—never
            locked behind a paywall.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <FactualityChip rating="very_high" />
            <FactualityChip rating="high" />
            <FactualityChip rating="mixed" />
            <FactualityChip rating="low" />
          </div>
        </section>

        {/* Section 4: Newsroom Verification Workflow */}
        <section className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <FileCheck2 className="w-4 h-4" /> 04 · Original Journalism Workflow
          </div>
          <h2 className="font-display text-2xl font-bold">Four-Point Verification Gate</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Original investigations filed by {BRAND.name} correspondents follow a strict separation
            between drafting and publication. Journalists must complete a mandatory pre-submission
            verification checklist before a Managing Editor can approve and release the piece:
          </p>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            {[
              "Primary documents or on-record sources cited explicitly.",
              "Headline audited for neutral, non-sensational framing.",
              "Bias and desk categorization verified against charter guidelines.",
              "Photography and archival visuals properly captioned and credited.",
            ].map((item, idx) => (
              <li key={idx} className="border border-border bg-card p-3.5 rounded-[2px] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <span className="font-reading text-foreground/90">{item}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Section 5: Corrections & Accountability */}
        <section id="corrections" className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <AlertTriangle className="w-4 h-4" /> 05 · Corrections &amp; Reader Accountability
          </div>
          <h2 className="font-display text-2xl font-bold">Zero Silent Edits</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            When an error of fact, attribution, or classification is identified—either by our staff
            or through the <strong>Report Issue</strong> control on every Story Hub—the Managing
            Editor Desk logs a timestamped, signed <em>Corrections &amp; Clarifications</em> notice
            directly at the top of the article. We never silently alter published reporting.
          </p>
        </section>

        {/* Section 6: Visual Intelligence, Claims & Timeline Separation */}
        <section id="visual-intelligence" className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <Clock className="w-4 h-4" /> 06 · Event Geography, Claim Verification &amp; Timeline Separation
          </div>
          <h2 className="font-display text-2xl font-bold">Separating Facts, Timeframes &amp; Jurisdictions</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Every Story Hub and <Link href="/atlas" className="text-primary underline">Story Atlas</Link>{" "}
            entry runs on deterministic indexing rather than generative summaries. We enforce three strict
            analytic separations:
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs font-reading">
            <li className="border border-border bg-card p-4 rounded-[2px] space-y-1.5">
              <p className="font-sans font-bold uppercase tracking-wider text-foreground">
                1. Evidence Matrix
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Claims are classified strictly by cross-camp corroboration and primary records—never
                invented or paraphrased by an LLM.
              </p>
            </li>
            <li className="border border-border bg-card p-4 rounded-[2px] space-y-1.5">
              <p className="font-sans font-bold uppercase tracking-wider text-foreground">
                2. Event vs. Press Time
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Event dates inside copy are separated from newsroom publication timestamps and logged
                corrections so archival developments are never mislabeled breaking news.
              </p>
            </li>
            <li className="border border-border bg-card p-4 rounded-[2px] space-y-1.5">
              <p className="font-sans font-bold uppercase tracking-wider text-foreground">
                3. Event vs. Newsroom Place
              </p>
              <p className="text-muted-foreground leading-relaxed">
                Story pins distinguish where an event happened (e.g., Mumbai, Geneva, North Sea) from
                the jurisdiction of covering publishers to quantify local vs. international depth.
              </p>
            </li>
          </ul>
        </section>

        {/* Section 7: Privacy-Preserving Contextual Revenue */}
        <section id="sustainability" className="space-y-4 pt-6 border-t border-border">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">
            <Globe2 className="w-4 h-4" /> 07 · Free Access &amp; Contextual Sustainability
          </div>
          <h2 className="font-display text-2xl font-bold">Zero Political or Behavioral Targeting</h2>
          <p className="font-reading text-base text-foreground/90 leading-relaxed">
            Core Story Hubs, Claim Ledgers, Ownership Dossiers, the Daily 5-Minute Briefing, and the
            Story Atlas are permanently free. Optional partner notices match solely against the editorial
            desk and region of the page—never against reader political lean, personal history, or
            third-party tracking cookies—and can be hidden with one click in your browser.
          </p>
        </section>
      </main>

      <NewsFooter />
    </div>
  );
}

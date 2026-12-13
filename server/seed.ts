import { storage } from "./storage";
import { hashPassword } from "./auth";
import { normalizePublisherName } from "@shared/editorial-utils";
import { normalizeRegionCode } from "@shared/visual-intelligence";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .substring(0, 180);
}

export async function seedDatabase() {
  const existingAdmin = await storage.getUserByEmail("admin@letemoin.press");
  if (existingAdmin) {
    // Idempotent backfill: normalize publisher region codes & ensure India multi-source clusters exist even on pre-existing snapshots
    try {
      const existingPubs = await storage.listPublishers();
      for (const p of existingPubs) {
        const expected = normalizeRegionCode(p.country, p.name);
        const mapped = expected === "EU" ? "FR" : expected;
        if (mapped !== p.country && (p.country === "US" || !p.country)) {
          await storage.updatePublisher(p.id, { country: mapped });
        }
      }
      const existingIndiaCheck = await storage.listArticles({
        status: "published",
        clusterId: "cluster-india-rbi-upi-corridor",
        limit: 1,
      });
      if (existingIndiaCheck.articles.length === 0) {
        await backfillIndiaClusters(existingAdmin.id);
      }
    } catch (err) {
      console.warn("[seed] Idempotent backfill skipped:", err);
    }
    console.log("[seed] Le Témoin database already seeded, skipping base seed.");
    return;
  }

  console.log("[seed] Initializing Le Témoin newsroom & source registry...");

  // 1. Seed Staff & Reader Accounts (strict RBAC: admin / editor / reader)
  const adminHash = await hashPassword("admin123");
  const editorHash = await hashPassword("editor123");
  const readerHash = await hashPassword("reader123");

  const { user: adminUser } = await storage.createUser(
    { email: "admin@letemoin.press", passwordHash: adminHash, role: "admin", status: "active" },
    {
      userId: "",
      displayName: "Henri Laurent",
      avatarUrl: null,
      bio: "Managing Editor, Le Témoin. Oversees editorial standards, fact-checking sign-off, and source ownership transparency.",
    }
  );

  const { user: claireEditor } = await storage.createUser(
    { email: "claire@letemoin.press", passwordHash: editorHash, role: "editor", status: "active" },
    {
      userId: "",
      displayName: "Claire Moreau",
      avatarUrl: null,
      bio: "Senior Political & European Affairs Correspondent at Le Témoin.",
    }
  );

  const { user: marcEditor } = await storage.createUser(
    { email: "marc@letemoin.press", passwordHash: editorHash, role: "editor", status: "active" },
    {
      userId: "",
      displayName: "Marc Valois",
      avatarUrl: null,
      bio: "Technology, Energy & Global Markets Investigative Reporter at Le Témoin.",
    }
  );

  const { user: readerUser } = await storage.createUser(
    { email: "reader@letemoin.press", passwordHash: readerHash, role: "reader", status: "active" },
    {
      userId: "",
      displayName: "Lucas Delacroix",
      avatarUrl: null,
      bio: "Subscribed reader exploring multi-perspective world journalism.",
    }
  );

  // 2. Seed Le Témoin Flagship Publisher + Normalized Global Publishers Registry
  const { EXTENDED_PUBLISHER_BIAS_DB } = await import("./publisher-bias-db");
  const { RSS_SOURCES } = await import("./rss-sources");

  const leTemoinPub = await storage.createPublisher({
    name: "Le Témoin",
    slug: "le-temoin",
    description: "Independent European-rooted international broadsheet dedicated to verified reporting, full source attribution, and transparent corrections.",
    logoUrl: null,
    website: "https://letemoin.press",
    rssUrl: null,
    biasRating: "center",
    factualityRating: "very_high",
    ownerName: "Le Témoin Independent Press Trust",
    ownerType: "nonprofit",
    country: "FR",
    language: "en",
  });

  const rssMap = new Map<string, string>();
  RSS_SOURCES.forEach((s) => {
    try {
      const domain = new URL(s.url).hostname.replace("www.", "").toLowerCase();
      rssMap.set(domain, s.url);
    } catch {
      // ignore
    }
  });

  const seededBySlug = new Map<string, any>([["le-temoin", leTemoinPub]]);

  for (const [key, info] of Object.entries(EXTENDED_PUBLISHER_BIAS_DB)) {
    const displayName = normalizePublisherName(key);
    const slug = slugify(displayName);
    if (seededBySlug.has(slug)) continue;

    const rssUrl = rssMap.get(key.toLowerCase()) || null;
    const inferredRegion = normalizeRegionCode(
      key.endsWith(".uk") ? "GB" : key.endsWith(".in") ? "IN" : key.endsWith(".fr") ? "FR" : undefined,
      displayName
    );
    const pub = await storage.createPublisher({
      name: displayName,
      slug,
      description: `${displayName} — monitored publication in the Le Témoin Transparency Atlas.`,
      logoUrl: null,
      website: key.includes(".") ? `https://${key}` : rssUrl ? new URL(rssUrl).origin : null,
      rssUrl,
      biasRating: info.bias,
      factualityRating: info.factuality,
      ownerName: info.ownerName,
      ownerType: info.ownerType,
      country: inferredRegion === "EU" ? "FR" : inferredRegion,
      language: "en",
    });
    seededBySlug.set(slug, pub);
  }

  for (const source of RSS_SOURCES) {
    const displayName = normalizePublisherName(source.publisherName);
    const slug = slugify(displayName);
    if (!seededBySlug.has(slug)) {
      const pub = await storage.createPublisher({
        name: displayName,
        slug,
        description: `${displayName} official international wire feed.`,
        logoUrl: null,
        website: new URL(source.url).origin,
        rssUrl: source.url,
        biasRating: "center",
        factualityRating: "high",
        ownerName: displayName,
        ownerType: "corporation",
        country: source.region === "India" ? "IN" : source.region === "USA" ? "US" : source.region === "UK" ? "GB" : "GLOBAL",
        language: "en",
      });
      seededBySlug.set(slug, pub);
    }
  }

  // Helper to resolve key outlets for multi-perspective seed clusters
  const getPub = (slug: string) => seededBySlug.get(slug) || leTemoinPub;
  const pubReuters = getPub("reuters");
  const pubAP = getPub("associated-press");
  const pubBBC = getPub("bbc-news");
  const pubNYT = getPub("the-new-york-times");
  const pubGuardian = getPub("the-guardian");
  const pubWaPo = getPub("the-washington-post");
  const pubWSJ = getPub("the-wall-street-journal");
  const pubFox = getPub("fox-news");
  const pubNR = getPub("national-review");
  const pubTelegraph = getPub("the-telegraph");
  const pubHindu = getPub("the-hindu");
  const pubIndianExpress = getPub("the-indian-express");
  const pubScroll = getPub("scrollin");
  const pubSwarajya = getPub("swarajya");
  const pubBusinessStandard = getPub("business-standard");
  const pubNDTV = getPub("ndtv");
  const pubNews18 = getPub("news18");

  // 3. Categories & Tags
  const categories = await storage.listCategories();
  const catMap: Record<string, string> = {};
  categories.forEach((c) => { catMap[c.slug] = c.id; });

  const tagBreaking = await storage.createTag({ name: "Breaking", slug: "breaking" });
  const tagInvestigation = await storage.createTag({ name: "Investigation", slug: "investigation" });
  const tagEconomy = await storage.createTag({ name: "Economy", slug: "economy" });
  const tagClimate = await storage.createTag({ name: "Climate", slug: "climate" });
  const tagTech = await storage.createTag({ name: "Technology", slug: "technology" });
  const tagDiplomacy = await storage.createTag({ name: "Diplomacy", slug: "diplomacy" });

  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000);

  // 4. Seed Multi-Source Clustered Stories (True Left / Center / Right Framing Comparison)
  const clusterEnergy = "cluster-global-grid-accord";
  const clusterTrade = "cluster-transatlantic-trade";
  const clusterAI = "cluster-sovereign-ai-treaty";
  const clusterIndiaRbi = "cluster-india-rbi-upi-corridor";
  const clusterIndiaGrid = "cluster-bengaluru-clean-grid-semiconductor";
  const clusterLeftBlindspot = "cluster-rural-power-deregulation"; // Covered heavily by Right -> Missed by Left
  const clusterRightBlindspot = "cluster-ocean-carbon-audit";      // Covered heavily by Left -> Missed by Right

  const seededStories = [
    // --- ORIGINAL LE TÉMOIN INVESTIGATION (with transparent correction notice!) ---
    {
      publisherId: leTemoinPub.id,
      authorId: claireEditor.id,
      title: "Inside the 27-Nation Sovereign Compute Accord: How Public Audits Replaced Closed-Door Lobbying",
      slug: "sovereign-compute-accord-public-audits",
      excerpt: "Le Témoin obtained draft annexes from Geneva showing how European, Asian, and North American regulators agreed on mandatory safety disclosures and open procurement standards.",
      bodyHtml: `<p>In a rare display of regulatory alignment in Geneva, delegates from twenty-seven nations finalized a binding transparency charter governing large-scale public data centers and frontier algorithmic models.</p><p>Unlike earlier voluntary pledges, the Geneva Accord mandates quarterly public reliability audits, transparent energy-grid accounting, and explicit civil liability when automated decision systems affect healthcare, credit, or judicial filings.</p><blockquote>"Trust cannot be manufactured by branding; it requires open ledgers that any independent journalist or citizen can inspect," said chief negotiator Élodie Marchand following the plenary vote.</blockquote><p>Industry consortia had pushed for self-certification windows extending to 2030, while consumer coalitions argued for immediate enforcement. The compromise sets an eighteen-month compliance window backed by cross-border procurement penalties.</p>`,
      heroImageUrl: "/editorial/geneva.jpg",
      heroImageCaption: "Delegates convene outside the Palais des Nations ahead of the Geneva digital sovereignty vote.",
      heroImageCredit: "Archival Wire / Le Témoin Photo Desk",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterAI,
      publishedAt: hoursAgo(1.5),
      reviewedBy: "Henri Laurent",
      reviewedAt: hoursAgo(1.7),
      verificationChecklist: { sourcesCited: true, neutralHeadline: true, biasVerified: true, imageCredited: true },
      corrections: [
        {
          id: "corr-1",
          note: "Clarification: An earlier edition stated twenty-six signatory nations; Norway ratified the annex shortly after press time, bringing the total to twenty-seven.",
          correctedBy: "Henri Laurent (Managing Editor)",
          correctedAt: hoursAgo(0.8).toISOString(),
        },
      ],
      categoryIds: [catMap["technology"], catMap["world"]],
      tagIds: [tagInvestigation.id, tagTech.id],
    },
    {
      publisherId: pubGuardian.id,
      authorId: adminUser.id,
      title: "Historic Geneva AI Treaty Reins In Silicon Valley Monopolies With Binding Safety Rules",
      slug: "guardian-geneva-ai-treaty-safety",
      excerpt: "Civil society groups hail the 27-nation accord as a decisive check on unchecked corporate automation and labor displacement.",
      bodyHtml: `<p>Consumer advocates and European lawmakers welcomed the Geneva accord as a long-overdue boundary on unregulated algorithmic deployment across essential public services.</p><p>Labor unions noted the inclusion of mandatory worker-impact assessments before public agencies deploy automated screening tools across twenty-seven signatory nations.</p>`,
      heroImageUrl: "/editorial/technology.png",
      sourceUrl: "https://www.theguardian.com/technology",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterAI,
      publishedAt: hoursAgo(2.2),
      categoryIds: [catMap["technology"], catMap["world"]],
      tagIds: [tagTech.id],
    },
    {
      publisherId: pubWSJ.id,
      authorId: adminUser.id,
      title: "Global Tech Accord Imposes Steep Compliance Costs on Emerging AI Startups",
      slug: "wsj-tech-accord-compliance-costs",
      excerpt: "Venture investors warn that Geneva's eighteen-month audit mandate could slow capital formation and favor incumbent hyperscalers.",
      bodyHtml: `<p>Executives across North American and Asian venture desks cautioned that strict cross-border auditing rules across the twenty-seven signatory countries risk creating a compliance moat that smaller laboratories cannot afford.</p><p>Trade associations signaled plans to seek targeted exemptions for open-weight academic models.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.wsj.com/tech",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterAI,
      publishedAt: hoursAgo(2.5),
      categoryIds: [catMap["technology"], catMap["business"]],
      tagIds: [tagTech.id, tagEconomy.id],
    },
    {
      publisherId: pubReuters.id,
      authorId: adminUser.id,
      title: "Twenty-Seven Countries Sign Geneva Digital Governance and Compute Audit Framework",
      slug: "reuters-geneva-digital-governance-framework",
      excerpt: "Signatories establish an eighteen-month timeline for standardized model audits, energy disclosure, and cross-border procurement rules.",
      bodyHtml: `<p>Representatives from twenty-seven countries signed the Geneva Digital Governance Framework on Sunday, establishing uniform quarterly reliability audits for public-sector algorithmic deployments.</p>`,
      heroImageUrl: "/editorial/geneva.jpg",
      sourceUrl: "https://www.reuters.com/technology",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterAI,
      publishedAt: hoursAgo(2.8),
      categoryIds: [catMap["technology"], catMap["world"]],
      tagIds: [tagTech.id],
    },

    // --- CLUSTER 2: TRANSATLANTIC TRADE & TARIFF TALKS (Balanced 4-source) ---
    {
      publisherId: pubReuters.id,
      authorId: adminUser.id,
      title: "Central Banks Signal Extended Rate Pause as Transatlantic Industrial Trade Rebounds",
      slug: "central-banks-rate-pause-industrial-trade",
      excerpt: "Coordinated guidance from Frankfurt and Washington points to steady benchmark rates while manufacturing orders recover across core corridors.",
      bodyHtml: `<p>Monetary policymakers in Frankfurt and Washington signaled patience on rate adjustments this week, pointing to resilient industrial exports alongside lingering services inflation.</p><p>Bond yields held steady across European and North American sessions as investors priced in a gradual normalization path through mid-year.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.reuters.com/markets",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterTrade,
      publishedAt: hoursAgo(3.1),
      categoryIds: [catMap["business"], catMap["world"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubNYT.id,
      authorId: adminUser.id,
      title: "With Interest Rates Frozen, Wage Growth and Housing Affordability Take Center Stage",
      slug: "nyt-interest-rates-wage-housing-affordability",
      excerpt: "Economists say holding borrowing costs elevated continues to squeeze first-time homebuyers even as corporate earnings stabilize.",
      bodyHtml: `<p>While central bankers in Frankfurt and Washington emphasized patience on benchmark rates, household economists warned that sustained mortgage rates continue to widen regional housing disparities.</p>`,
      heroImageUrl: "/editorial/politics.png",
      sourceUrl: "https://www.nytimes.com/section/business",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterTrade,
      publishedAt: hoursAgo(3.4),
      categoryIds: [catMap["business"], catMap["politics"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubFox.id,
      authorId: adminUser.id,
      title: "Rate Hold Rewards Fiscal Discipline as Domestic Manufacturing Orders Surge Past Forecasts",
      slug: "fox-rate-hold-domestic-manufacturing-surge",
      excerpt: "Business leaders credit stable monetary policy and reshoring incentives for the sharpest quarterly jump in factory output in three years.",
      bodyHtml: `<p>Manufacturing executives pointed to resilient industrial exports and robust capital equipment orders alongside steady benchmark rates in Frankfurt and Washington.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.foxnews.com/category/us/economy",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterTrade,
      publishedAt: hoursAgo(3.9),
      categoryIds: [catMap["business"]],
      tagIds: [tagEconomy.id],
    },

    // --- CLUSTER 3: EUROPEAN & GLOBAL CLEAN GRID ACCORD ---
    {
      publisherId: pubBBC.id,
      authorId: adminUser.id,
      title: "North Sea Offshore Wind and Nuclear Interconnectors Clear Final Financing Milestone",
      slug: "north-sea-offshore-grid-financing-milestone",
      excerpt: "Nine European energy ministries back a €48 billion cross-border transmission network designed to stabilize winter power prices.",
      bodyHtml: `<p>Energy ministers from nine European capitals finalized financing guarantees for high-voltage subsea cables linking offshore wind arrays with baseload nuclear capacity.</p><p>Grid operators estimate the interconnectors will cut peak curtailment losses by nearly a third once commissioned.</p>`,
      heroImageUrl: "/editorial/energy-grid.jpg",
      sourceUrl: "https://www.bbc.com/news/science-environment",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterEnergy,
      publishedAt: hoursAgo(4.2),
      categoryIds: [catMap["world"], catMap["health"]],
      tagIds: [tagClimate.id, tagDiplomacy.id],
    },
    {
      publisherId: pubWaPo.id,
      authorId: adminUser.id,
      title: "Europe's €48B Clean Grid Pact Sets New Global Benchmark for Fossil Fuel Phaseout",
      slug: "wapo-europe-clean-grid-benchmark",
      excerpt: "Climate policy analysts call the nine-nation €48 billion subsea transmission pact a model for accelerating industrial decarbonization.",
      bodyHtml: `<p>Environmental researchers noted that cross-border subsea transmission backed by nine European capitals remains the missing backbone required to retire coal reserves without sacrificing grid reliability.</p>`,
      heroImageUrl: "/editorial/energy-grid.jpg",
      sourceUrl: "https://www.washingtonpost.com/climate-environment",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterEnergy,
      publishedAt: hoursAgo(4.6),
      categoryIds: [catMap["world"], catMap["health"]],
      tagIds: [tagClimate.id],
    },
    {
      publisherId: pubTelegraph.id,
      authorId: adminUser.id,
      title: "Taxpayers Foot Sovereign Guarantees in €48B North Sea Power Grid Gamble",
      slug: "telegraph-north-sea-grid-taxpayer-guarantees",
      excerpt: "Fiscal critics warn sovereign debt backing across the nine-nation €48 billion subsea cable pact exposes households to construction overrun risks.",
      bodyHtml: `<p>Conservative energy analysts questioned whether multi-decade sovereign guarantees from nine European ministries shield private developers from cost overruns while locking consumers into regulated surcharges.</p>`,
      heroImageUrl: "/editorial/energy-grid.jpg",
      sourceUrl: "https://www.telegraph.co.uk/business",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterEnergy,
      publishedAt: hoursAgo(5.0),
      categoryIds: [catMap["business"], catMap["world"]],
      tagIds: [tagEconomy.id],
    },

    // --- GENUINE BLINDSPOT CLUSTER A: MISSED BY LEFT (3 Right sources, 0 Left sources) ---
    {
      publisherId: pubNR.id,
      authorId: adminUser.id,
      title: "Midwest States Fast-Track Small Modular Nuclear Permits to Cut Rural Industrial Power Bills",
      slug: "nr-midwest-smr-nuclear-permits",
      excerpt: "A coalition of six state legislatures approved streamlined siting permits for modular nuclear reactors aimed at lowering rural manufacturing electricity costs.",
      bodyHtml: `<p>Six statehouses enacted coordinated permitting reforms this week to accelerate small modular reactor deployments on retired coal plant sites, citing surging agricultural and data-center demand.</p><p>Supporters argue state-level permitting cuts years of redundant federal review while keeping utility bills predictable for rural households.</p>`,
      heroImageUrl: "/editorial/politics.png",
      sourceUrl: "https://www.nationalreview.com",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterLeftBlindspot,
      publishedAt: hoursAgo(5.5),
      categoryIds: [catMap["politics"], catMap["business"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubFox.id,
      authorId: adminUser.id,
      title: "Six States Bypass Federal Bottlenecks to Approve Next-Generation Rural Nuclear Plants",
      slug: "fox-six-states-nuclear-bottlenecks",
      excerpt: "Governors celebrate the six-state deregulatory compact for modular nuclear reactors as a breakthrough for rural energy independence.",
      bodyHtml: `<p>State governors announced the six-state energy compact to accelerate modular nuclear reactor deployments as a pragmatic answer to rising peak electricity charges across industrial heartland counties.</p>`,
      heroImageUrl: "/editorial/politics.png",
      sourceUrl: "https://www.foxnews.com/politics",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterLeftBlindspot,
      publishedAt: hoursAgo(5.9),
      categoryIds: [catMap["politics"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubWSJ.id,
      authorId: adminUser.id,
      title: "State Nuclear Permitting Compact Draws $9 Billion in Private Utility Commitments",
      slug: "wsj-state-nuclear-compact-private-utility",
      excerpt: "Regional utilities pledge fresh capital for modular reactor sites after six legislatures shorten environmental review timelines.",
      bodyHtml: `<p>Three regional utility consortiums outlined $9 billion in phased site engineering budgets following the six-state legislative compact for modular nuclear reactors.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.wsj.com",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterLeftBlindspot,
      publishedAt: hoursAgo(6.2),
      categoryIds: [catMap["business"], catMap["politics"]],
      tagIds: [tagEconomy.id],
    },

    // --- GENUINE BLINDSPOT CLUSTER B: MISSED BY RIGHT (3 Left sources, 0 Right sources) ---
    {
      publisherId: pubGuardian.id,
      authorId: adminUser.id,
      title: "UN Maritime Audit Reveals Unreported Deep-Sea Trawling Carbon Emissions Rivaling Aviation",
      slug: "guardian-un-maritime-deep-sea-trawling-audit",
      excerpt: "A peer-reviewed satellite ledger tracks sediment carbon plumes across international waters, prompting calls for binding marine reserve enforcement.",
      bodyHtml: `<p>An international oceanography audit released in Geneva found that bottom-trawling fleets disturb ancient seabed carbon stores at a scale previously excluded from national climate inventories.</p><p>Marine conservationists urged shipping regulators to expand satellite transponder mandates across high-seas fishing corridors.</p>`,
      heroImageUrl: "/editorial/maritime.jpg",
      sourceUrl: "https://www.theguardian.com/environment",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterRightBlindspot,
      publishedAt: hoursAgo(6.5),
      categoryIds: [catMap["health"], catMap["world"]],
      tagIds: [tagClimate.id],
    },
    {
      publisherId: pubNYT.id,
      authorId: adminUser.id,
      title: "Satellite Tracking Uncovers Vast Hidden Carbon Plumes From Industrial Bottom Trawling",
      slug: "nyt-satellite-tracking-bottom-trawling-carbon",
      excerpt: "New oceanographic data adds pressure on maritime ministries ahead of next month's High Seas Biodiversity Treaty session.",
      bodyHtml: `<p>Scientists combined synthetic-aperture radar with autonomous seabed sensors to map previously uncounted bottom-trawling carbon releases across continental shelves.</p>`,
      heroImageUrl: "/editorial/maritime.jpg",
      sourceUrl: "https://www.nytimes.com/section/climate",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterRightBlindspot,
      publishedAt: hoursAgo(6.8),
      categoryIds: [catMap["health"], catMap["world"]],
      tagIds: [tagClimate.id],
    },
    {
      publisherId: pubWaPo.id,
      authorId: adminUser.id,
      title: "Coastal Fisheries Coalitions Demand Protections After Landmark Ocean Carbon Ledger",
      slug: "wapo-coastal-fisheries-ocean-carbon-ledger",
      excerpt: "Small-scale coastal fishing unions join environmental scientists in urging tighter satellite oversight of distant-water industrial fleets.",
      bodyHtml: `<p>Local fishing cooperatives across West Africa and South Asia backed the new satellite transparency registry tracking bottom-trawling carbon disturbances, arguing industrial fleets undercut coastal livelihoods.</p>`,
      heroImageUrl: "/editorial/world.png",
      sourceUrl: "https://www.washingtonpost.com",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterRightBlindspot,
      publishedAt: hoursAgo(7.1),
      categoryIds: [catMap["world"], catMap["health"]],
      tagIds: [tagClimate.id],
    },

    // --- INDIA POLICY & MONETARY CORRIDOR CLUSTER (5-source Domestic + Global Wire) ---
    {
      publisherId: pubHindu.id,
      authorId: adminUser.id,
      title: "Reserve Bank of India Holds Benchmark Repo Rate at 6.5% While Expanding Cross-Border UPI Settlement",
      slug: "hindu-rbi-holds-repo-rate-upi-settlement",
      excerpt: "The Reserve Bank of India monetary policy committee voted 5-1 in Mumbai to hold the repo rate at 6.5%, projecting 7.2% GDP growth alongside new bilateral UPI corridors.",
      bodyHtml: `<p>In Mumbai, the Reserve Bank of India monetary policy committee maintained the benchmark repo rate at 6.5% for a consecutive review while issuing updated guidance for real-time cross-border UPI merchant clearing.</p><p>Governor filings noted resilient urban services activity alongside careful monitoring of seasonal food price volatility across northern states.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.thehindu.com/business/Economy/",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterIndiaRbi,
      publishedAt: hoursAgo(1.9),
      categoryIds: [catMap["business"], catMap["world"]],
      tagIds: [tagEconomy.id, tagDiplomacy.id],
    },
    {
      publisherId: pubIndianExpress.id,
      authorId: adminUser.id,
      title: "RBI Monetary Policy Signals Patience on Rate Cuts Amid Urban Food Inflation Data",
      slug: "indian-express-rbi-patience-food-inflation",
      excerpt: "Central bank filings from Mumbai confirm the 6.5% repo stance remains anchored until kharif harvest arrivals stabilize household food prices.",
      bodyHtml: `<p>Policymakers in Mumbai reiterated that disinflation durability remains essential before easing the 6.5% policy rate, even as industrial credit utilization rose across manufacturing corridors.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://indianexpress.com/section/business/",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterIndiaRbi,
      publishedAt: hoursAgo(2.4),
      categoryIds: [catMap["business"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubScroll.id,
      authorId: adminUser.id,
      title: "Household Borrowing Squeeze Persists as RBI Delays Rate Relief for Small Enterprises",
      slug: "scroll-household-borrowing-squeeze-rbi-rate",
      excerpt: "Critics warn keeping the repo rate at 6.5% slows micro-enterprise hiring and prolongs elevated monthly loan repayments despite 7.2% GDP projections.",
      bodyHtml: `<p>Consumer economists in New Delhi warned that holding borrowing costs steady continues to pressure urban salaried borrowers and small textile clusters seeking working capital.</p>`,
      heroImageUrl: "/editorial/politics.png",
      sourceUrl: "https://scroll.in/latest/",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterIndiaRbi,
      publishedAt: hoursAgo(2.9),
      categoryIds: [catMap["business"], catMap["politics"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubSwarajya.id,
      authorId: adminUser.id,
      title: "Rupee Stability and Infrastructure Capex Validate RBI's 6.5% Rate Discipline",
      slug: "swarajya-rupee-stability-rbi-discipline",
      excerpt: "Market analysts credit Reserve Bank of India restraint at 6.5% for anchoring foreign sovereign bond inflows and sustaining 7.2% industrial expansion.",
      bodyHtml: `<p>Bond desks in Mumbai pointed to currency stability and public infrastructure expenditure as evidence that calibrated rate discipline supports long-term manufacturing investment.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://swarajyamag.com/economy",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterIndiaRbi,
      publishedAt: hoursAgo(3.3),
      categoryIds: [catMap["business"]],
      tagIds: [tagEconomy.id],
    },
    {
      publisherId: pubReuters.id,
      authorId: adminUser.id,
      title: "India Central Bank Keeps Key Rate Unchanged at 6.5%, Flags Robust Industrial Expansion",
      slug: "reuters-india-central-bank-rate-unchanged",
      excerpt: "The Reserve Bank of India kept its benchmark repo rate at 6.5% in Mumbai on Friday, citing 7.2% growth momentum and steady capital inflows.",
      bodyHtml: `<p>Global bond investors noted the Reserve Bank of India's 5-1 vote to retain the 6.5% repo rate aligns with cautious emerging-market central bank guidance.</p>`,
      heroImageUrl: "/editorial/world.png",
      sourceUrl: "https://www.reuters.com/world/india/",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterIndiaRbi,
      publishedAt: hoursAgo(3.6),
      categoryIds: [catMap["world"], catMap["business"]],
      tagIds: [tagEconomy.id],
    },

    // --- INDIA REGIONAL INFRASTRUCTURE & SEMICONDUCTOR CLUSTER (3-source Regional Lens) ---
    {
      publisherId: pubBusinessStandard.id,
      authorId: adminUser.id,
      title: "Bengaluru and Tamil Nadu Industrial Corridors Sign ₹34,000 Crore Clean Grid & Chip Packaging Pact",
      slug: "business-standard-bengaluru-tamil-nadu-grid-chip-pact",
      excerpt: "State grid utilities in Karnataka and Tamil Nadu finalized high-voltage renewable transmission agreements to supply semiconductor assembly parks across Bengaluru and Chennai.",
      bodyHtml: `<p>Signed in Bengaluru, the interstate power compact pairs solar-wind storage substations with dedicated semiconductor OSAT facilities in Chennai and Hosur.</p>`,
      heroImageUrl: "/editorial/technology.png",
      sourceUrl: "https://www.business-standard.com/economy",
      status: "published" as const,
      bias: "center" as const,
      clusterId: clusterIndiaGrid,
      publishedAt: hoursAgo(4.1),
      categoryIds: [catMap["technology"], catMap["business"]],
      tagIds: [tagTech.id, tagClimate.id],
    },
    {
      publisherId: pubNDTV.id,
      authorId: adminUser.id,
      title: "Southern States Push Clean Grid Transmission as Bengaluru Data-Center Power Demand Surges",
      slug: "ndtv-southern-states-clean-grid-bengaluru",
      excerpt: "Environmental planners warn rapid AI and chip-park expansion around Bengaluru and Chennai requires strict groundwater and renewable allocation audits.",
      bodyHtml: `<p>Urban policy researchers in Bengaluru urged transparent quarterly water and grid-load disclosures alongside the ₹34,000 crore transmission expansion.</p>`,
      heroImageUrl: "/editorial/energy-grid.jpg",
      sourceUrl: "https://www.ndtv.com/india-news",
      status: "published" as const,
      bias: "left" as const,
      clusterId: clusterIndiaGrid,
      publishedAt: hoursAgo(4.5),
      categoryIds: [catMap["technology"], catMap["health"]],
      tagIds: [tagClimate.id, tagTech.id],
    },
    {
      publisherId: pubNews18.id,
      authorId: adminUser.id,
      title: "Chennai-Bengaluru Semiconductor Corridor Targets 42,000 Engineering Jobs Under New Power Pact",
      slug: "news18-chennai-bengaluru-semiconductor-jobs",
      excerpt: "Industry leaders welcome the ₹34,000 crore transmission pact linking Bengaluru and Chennai electronics hubs as a milestone for domestic chip self-reliance.",
      bodyHtml: `<p>Electronics manufacturing consortia across Tamil Nadu and Karnataka projected 42,000 skilled technical roles over four years once dedicated substations come online.</p>`,
      heroImageUrl: "/editorial/technology.png",
      sourceUrl: "https://www.news18.com/business/",
      status: "published" as const,
      bias: "right" as const,
      clusterId: clusterIndiaGrid,
      publishedAt: hoursAgo(4.9),
      categoryIds: [catMap["technology"], catMap["business"]],
      tagIds: [tagTech.id, tagEconomy.id],
    },

    // --- SAMPLE SUBMITTED STORY IN EDITORIAL REVIEW QUEUE (Demonstrates Trust Workflow) ---
    {
      publisherId: leTemoinPub.id,
      authorId: marcEditor.id,
      title: "Rail Freight Corridors Across Southern Europe Post Record Shift From Diesel Trucking",
      slug: "southern-europe-rail-freight-shift-draft",
      excerpt: "Port authority filings from Marseille, Valencia, and Genoa show electrified intermodal freight volumes rose 19% following cross-border customs digitization.",
      bodyHtml: `<p>Newly disclosed customs manifests across Marseille, Valencia, and Genoa reveal that electrified rail corridors absorbed nearly one-fifth of regional container growth over the past twelve months.</p><p>Logistics directors cite standardized digital waybills—rather than subsidies alone—as the decisive bottleneck cleared between French, Spanish, and Italian rail networks.</p>`,
      heroImageUrl: "/editorial/world.png",
      heroImageCaption: "Intermodal freight cranes operating along the Mediterranean rail corridor.",
      heroImageCredit: "Marc Valois / Le Témoin",
      status: "review" as const,
      bias: "center" as const,
      clusterId: null,
      publishedAt: null,
      verificationChecklist: { sourcesCited: true, neutralHeadline: true, biasVerified: true, imageCredited: true },
      categoryIds: [catMap["business"], catMap["world"]],
      tagIds: [tagInvestigation.id, tagEconomy.id],
    },
  ];

  let firstPublishedId = "";
  for (const data of seededStories) {
    const { categoryIds, tagIds, ...articleData } = data;
    const created = await storage.createArticle(articleData as any, categoryIds.filter(Boolean), tagIds);
    if (data.status === "published") {
      await storage.publishArticle(created.id, true);
      if (!firstPublishedId) firstPublishedId = created.id;
      const views = Math.floor(Math.random() * 65) + 18;
      for (let i = 0; i < views; i++) {
        await storage.trackArticleView({ articleId: created.id, viewerId: null, referrer: null, metadata: null });
      }
    }
  }

  // 5. Seed one sample Reader Error Report for the Managing Editor Triage Queue
  if (firstPublishedId) {
    await storage.createArticleReport({
      articleId: firstPublishedId,
      reporterId: null,
      reporterEmail: "reader.audit@example.org",
      reportType: "missing_context",
      details: "Could the Geneva Accord coverage also include a direct link to the published Annex IV compliance schedule for municipal health agencies?",
    });
  }

  // 6. Seed Starter Research Dossier, Highlight & Narrative Monitor for Reader & Admin
  if (firstPublishedId) {
    for (const uid of [readerUser.id, adminUser.id]) {
      const dossier = await storage.createDossier(uid, {
        title: "Geneva Sovereign Compute Accord — Policy Brief",
        description: "Tracking regulatory convergence, labor impact, and startup compliance debates across EU, US, and wire coverage.",
        tags: ["AI Policy", "Geneva", "Compute Audits"],
      });
      await storage.pinArticleToDossier(
        dossier.id,
        uid,
        firstPublishedId,
        "Primary anchor text: 18-month compliance window and quarterly reliability audits."
      );
      await storage.createHighlight(uid, {
        articleId: firstPublishedId,
        articleTitle: "Inside the 27-Nation Sovereign Compute Accord: How Public Audits Replaced Closed-Door Lobbying",
        publisherName: "Le Témoin",
        bias: "center",
        quoteText: "Trust cannot be manufactured by branding; it requires open ledgers that any independent journalist or citizen can inspect.",
        note: "Key statement from chief negotiator Élodie Marchand on verification standards.",
      });
      await storage.createMonitor(uid, {
        name: "European Energy & Grid Policy",
        keywords: "North Sea, nuclear, grid, offshore, energy",
        minFactuality: "high_only",
      });
    }
  }

  console.log(`[seed] Le Témoin initialized: ${seededBySlug.size} normalized publishers, ${seededStories.length} curated multi-perspective & review-queue articles, starter dossiers & monitors.`);
}

async function backfillIndiaClusters(adminUserId: string) {
  const pubs = await storage.listPublishers();
  const bySlug = new Map(pubs.map((p) => [p.slug, p]));
  const fallback = pubs[0];
  if (!fallback) return;

  const ensurePub = async (
    name: string,
    slug: string,
    country: string,
    biasRating: "left" | "center" | "right",
    factualityRating: "very_high" | "high" | "mixed",
    ownerName: string,
    ownerType: "corporation" | "individual" | "nonprofit" | "government" | "unknown",
    website: string
  ) => {
    const existing = bySlug.get(slug);
    if (existing) return existing;
    const created = await storage.createPublisher({
      name,
      slug,
      description: `${name} — indexed in the Le Témoin Transparency Atlas.`,
      logoUrl: null,
      website,
      rssUrl: null,
      biasRating,
      factualityRating,
      ownerName,
      ownerType,
      country,
      language: "en",
    });
    bySlug.set(slug, created);
    return created;
  };

  const pubHindu = await ensurePub("The Hindu", "the-hindu", "IN", "center", "high", "The Hindu Group (Kasturi & Sons)", "corporation", "https://www.thehindu.com");
  const pubIndianExpress = await ensurePub("The Indian Express", "the-indian-express", "IN", "center", "high", "Indian Express Group (Viveck Goenka)", "corporation", "https://indianexpress.com");
  const pubScroll = await ensurePub("Scroll.in", "scrollin", "IN", "left", "high", "Scroll Media Inc.", "corporation", "https://scroll.in");
  const pubSwarajya = await ensurePub("Swarajya", "swarajya", "IN", "right", "mixed", "Kovai Media Private Limited", "corporation", "https://swarajyamag.com");
  const pubReuters = bySlug.get("reuters") || fallback;
  const pubBusinessStandard = await ensurePub("Business Standard", "business-standard", "IN", "center", "high", "Business Standard Private Limited", "corporation", "https://www.business-standard.com");
  const pubNDTV = await ensurePub("NDTV", "ndtv", "IN", "left", "mixed", "Adani Enterprises (AMG Media)", "corporation", "https://www.ndtv.com");
  const pubNews18 = await ensurePub("News18", "news18", "IN", "right", "mixed", "Network18 (Reliance Industries)", "corporation", "https://www.news18.com");

  const categories = await storage.listCategories();
  const catMap: Record<string, string> = {};
  categories.forEach((c) => { catMap[c.slug] = c.id; });
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000);

  const items = [
    {
      publisherId: pubHindu.id,
      title: "Reserve Bank of India Holds Benchmark Repo Rate at 6.5% While Expanding Cross-Border UPI Settlement",
      slug: "hindu-rbi-holds-repo-rate-upi-settlement",
      excerpt: "The Reserve Bank of India monetary policy committee voted 5-1 in Mumbai to hold the repo rate at 6.5%, projecting 7.2% GDP growth alongside new bilateral UPI corridors.",
      bodyHtml: `<p>In Mumbai, the Reserve Bank of India monetary policy committee maintained the benchmark repo rate at 6.5% for a consecutive review while issuing updated guidance for real-time cross-border UPI merchant clearing.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://www.thehindu.com/business/Economy/",
      bias: "center" as const,
      clusterId: "cluster-india-rbi-upi-corridor",
      publishedAt: hoursAgo(1.9),
      categoryIds: [catMap["business"], catMap["world"]].filter(Boolean),
    },
    {
      publisherId: pubIndianExpress.id,
      title: "RBI Monetary Policy Signals Patience on Rate Cuts Amid Urban Food Inflation Data",
      slug: "indian-express-rbi-patience-food-inflation",
      excerpt: "Central bank filings from Mumbai confirm the 6.5% repo stance remains anchored until kharif harvest arrivals stabilize household food prices.",
      bodyHtml: `<p>Policymakers in Mumbai reiterated that disinflation durability remains essential before easing the 6.5% policy rate.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://indianexpress.com/section/business/",
      bias: "center" as const,
      clusterId: "cluster-india-rbi-upi-corridor",
      publishedAt: hoursAgo(2.4),
      categoryIds: [catMap["business"]].filter(Boolean),
    },
    {
      publisherId: pubScroll.id,
      title: "Household Borrowing Squeeze Persists as RBI Delays Rate Relief for Small Enterprises",
      slug: "scroll-household-borrowing-squeeze-rbi-rate",
      excerpt: "Critics warn keeping the repo rate at 6.5% slows micro-enterprise hiring and prolongs elevated monthly loan repayments despite 7.2% GDP projections.",
      bodyHtml: `<p>Consumer economists in New Delhi warned that holding borrowing costs steady continues to pressure urban salaried borrowers and small textile clusters.</p>`,
      heroImageUrl: "/editorial/politics.png",
      sourceUrl: "https://scroll.in/latest/",
      bias: "left" as const,
      clusterId: "cluster-india-rbi-upi-corridor",
      publishedAt: hoursAgo(2.9),
      categoryIds: [catMap["business"], catMap["politics"]].filter(Boolean),
    },
    {
      publisherId: pubSwarajya.id,
      title: "Rupee Stability and Infrastructure Capex Validate RBI's 6.5% Rate Discipline",
      slug: "swarajya-rupee-stability-rbi-discipline",
      excerpt: "Market analysts credit Reserve Bank of India restraint at 6.5% for anchoring foreign sovereign bond inflows and sustaining 7.2% industrial expansion.",
      bodyHtml: `<p>Bond desks in Mumbai pointed to currency stability and public infrastructure expenditure as evidence supporting calibrated rate discipline.</p>`,
      heroImageUrl: "/editorial/business.png",
      sourceUrl: "https://swarajyamag.com/economy",
      bias: "right" as const,
      clusterId: "cluster-india-rbi-upi-corridor",
      publishedAt: hoursAgo(3.3),
      categoryIds: [catMap["business"]].filter(Boolean),
    },
    {
      publisherId: pubReuters.id,
      title: "India Central Bank Keeps Key Rate Unchanged at 6.5%, Flags Robust Industrial Expansion",
      slug: "reuters-india-central-bank-rate-unchanged",
      excerpt: "The Reserve Bank of India kept its benchmark repo rate at 6.5% in Mumbai on Friday, citing 7.2% growth momentum and steady capital inflows.",
      bodyHtml: `<p>Global bond investors noted the Reserve Bank of India's 5-1 vote to retain the 6.5% repo rate aligns with cautious emerging-market central bank guidance.</p>`,
      heroImageUrl: "/editorial/world.png",
      sourceUrl: "https://www.reuters.com/world/india/",
      bias: "center" as const,
      clusterId: "cluster-india-rbi-upi-corridor",
      publishedAt: hoursAgo(3.6),
      categoryIds: [catMap["business"], catMap["world"]].filter(Boolean),
    },
    {
      publisherId: pubBusinessStandard.id,
      title: "Karnataka and Tamil Nadu Clear ₹34,000 Crore Clean-Power Corridor for Semiconductor Clusters",
      slug: "bs-karnataka-tn-clean-power-semiconductor",
      excerpt: "State grid utilities in Karnataka and Tamil Nadu finalized high-voltage renewable transmission agreements to supply semiconductor assembly parks across Bengaluru and Chennai.",
      bodyHtml: `<p>Signed in Bengaluru, the interstate power compact pairs solar-wind storage substations with dedicated semiconductor OSAT facilities in Chennai and Hosur.</p>`,
      heroImageUrl: "/editorial/technology.png",
      sourceUrl: "https://www.business-standard.com/economy",
      bias: "center" as const,
      clusterId: "cluster-bengaluru-clean-grid-semiconductor",
      publishedAt: hoursAgo(4.1),
      categoryIds: [catMap["technology"], catMap["business"]].filter(Boolean),
    },
    {
      publisherId: pubNDTV.id,
      title: "Southern States Push Clean Grid Transmission as Bengaluru Data-Center Power Demand Surges",
      slug: "ndtv-southern-states-clean-grid-bengaluru",
      excerpt: "Environmental planners warn rapid AI and chip-park expansion around Bengaluru and Chennai requires strict groundwater and renewable allocation audits.",
      bodyHtml: `<p>Urban policy researchers in Bengaluru urged transparent quarterly water and grid-load disclosures alongside the ₹34,000 crore transmission expansion.</p>`,
      heroImageUrl: "/editorial/energy-grid.jpg",
      sourceUrl: "https://www.ndtv.com/india-news",
      bias: "left" as const,
      clusterId: "cluster-bengaluru-clean-grid-semiconductor",
      publishedAt: hoursAgo(4.5),
      categoryIds: [catMap["technology"], catMap["health"]].filter(Boolean),
    },
    {
      publisherId: pubNews18.id,
      title: "Chennai-Bengaluru Semiconductor Corridor Targets 42,000 Engineering Jobs Under New Power Pact",
      slug: "news18-chennai-bengaluru-semiconductor-jobs",
      excerpt: "Industry leaders welcome the ₹34,000 crore transmission pact linking Bengaluru and Chennai electronics hubs as a milestone for domestic chip self-reliance.",
      bodyHtml: `<p>Electronics manufacturing consortia across Tamil Nadu and Karnataka projected 42,000 skilled technical roles over four years once dedicated substations come online.</p>`,
      heroImageUrl: "/editorial/technology.png",
      sourceUrl: "https://www.news18.com/business/",
      bias: "right" as const,
      clusterId: "cluster-bengaluru-clean-grid-semiconductor",
      publishedAt: hoursAgo(4.9),
      categoryIds: [catMap["technology"], catMap["business"]].filter(Boolean),
    },
  ];

  for (const item of items) {
    const existing = await storage.getArticleBySlug(item.slug);
    if (existing) continue;
    const created = await storage.createArticle(
      {
        publisherId: item.publisherId,
        authorId: adminUserId,
        title: item.title,
        slug: item.slug,
        excerpt: item.excerpt,
        bodyHtml: item.bodyHtml,
        heroImageUrl: item.heroImageUrl,
        sourceUrl: item.sourceUrl,
        status: "published",
        bias: item.bias,
        clusterId: item.clusterId,
        publishedAt: item.publishedAt,
      } as any,
      item.categoryIds,
      []
    );
    await storage.publishArticle(created.id, true);
  }
  console.log("[seed] Backfilled India RBI & Clean-Grid Semiconductor multi-source clusters.");
}

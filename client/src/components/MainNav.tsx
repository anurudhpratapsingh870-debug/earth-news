import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "./ThemeProvider";
import { AuthModal } from "./AuthModal";
import { BrandMasthead } from "./BrandMasthead";
import { BRAND } from "@shared/brand";
import {
  Search,
  Sun,
  Moon,
  Bookmark,
  History,
  Settings,
  LogOut,
  FileEdit,
  ShieldCheck,
  Menu,
  X,
  User,
  Scale,
  Compass,
  EyeOff,
  Building2,
  BookOpenCheck,
  Newspaper,
  FolderKanban,
  Radar,
  Sparkles,
  Globe2,
  CalendarClock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface MainNavProps {
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
}

const PRIMARY_NAV = [
  { href: "/", label: "À la Une", icon: Newspaper },
  { href: "/briefing", label: "Briefing", icon: CalendarClock },
  { href: "/atlas", label: "Story Atlas", icon: Globe2 },
  { href: "/blindspot", label: "Angles Morts", icon: EyeOff },
  { href: "/dossiers", label: "Dossiers", icon: FolderKanban },
  { href: "/monitors", label: "Monitors", icon: Radar },
  { href: "/publishers", label: "Sources", icon: Building2 },
] as const;

const MOBILE_EXTRA_EDITIONS = [
  { href: "/for-you", label: "Mon Édition", icon: Compass },
  { href: "/my-bias", label: "Mon Bilan", icon: Scale },
] as const;

export function MainNav({ searchQuery = "", onSearchChange, onSearchSubmit }: MainNavProps) {
  const [location, setLocation] = useLocation();
  const { user, profile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [authOpen, setAuthOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchQuery);

  const todayFormatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = localSearch.trim();
    if (onSearchSubmit) {
      onSearchSubmit(trimmed);
    } else if (trimmed) {
      setLocation(`/?search=${encodeURIComponent(trimmed)}`);
    } else {
      setLocation("/");
    }
    setSearchOpen(false);
  };

  const isStaff = user && (user.role === "editor" || user.role === "admin");
  const isAdmin = user && user.role === "admin";

  return (
    <>
      <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm border-b border-border">
        {/* Tier 1: Archival Broadsheet Dateline Bar */}
        <div className="border-b border-border/70 bg-secondary/45">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-8 flex items-center justify-between text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="font-mono-tabular uppercase tracking-wider">{todayFormatted}</span>
              <span aria-hidden="true" className="hidden sm:inline text-border">
                |
              </span>
              <span className="hidden sm:inline font-sans uppercase tracking-[0.14em] text-foreground/75">
                {BRAND.editionLabel}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link
                href="/for-you"
                className="hidden lg:inline hover:text-foreground transition-colors whitespace-nowrap"
              >
                Mon Édition
              </Link>
              <Link
                href="/my-bias"
                className="hidden lg:inline hover:text-foreground transition-colors whitespace-nowrap"
              >
                Mon Bilan
              </Link>
              <Link
                href="/membership"
                className="hidden md:inline hover:text-foreground transition-colors whitespace-nowrap"
              >
                Membership
              </Link>
              <Link
                href="/methodology"
                className="hidden md:inline hover:text-foreground transition-colors whitespace-nowrap"
              >
                Editorial Charter &amp; Methodology
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                aria-label={theme === "dark" ? "Switch to Newsprint Light Mode" : "Switch to Evening Dark Mode"}
              >
                {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline text-[11px] font-medium">
                  {theme === "dark" ? "Newsprint" : "Evening"}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Tier 2: Main Masthead & Navigation Bar */}
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Mobile Drawer Trigger + Brand Masthead */}
          <div className="flex items-center gap-3">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden h-9 w-9 rounded-sm"
                  aria-label="Open navigation menu"
                  data-testid="button-mobile-menu"
                >
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[300px] bg-background border-r border-border p-0 flex flex-col">
                <SheetHeader className="p-5 border-b border-border text-left">
                  <SheetTitle className="sr-only">{BRAND.name} Navigation</SheetTitle>
                  <BrandMasthead size="sm" showSubtitle />
                </SheetHeader>

                <div className="p-4 border-b border-border">
                  <form
                    onSubmit={(e) => {
                      handleSearch(e);
                      setMobileMenuOpen(false);
                    }}
                    className="flex gap-1.5"
                  >
                    <Input
                      value={localSearch}
                      onChange={(e) => {
                        setLocalSearch(e.target.value);
                        onSearchChange?.(e.target.value);
                      }}
                      placeholder="Search dispatches..."
                      aria-label="Search dispatches"
                      className="h-9 rounded-sm text-xs"
                    />
                    <Button type="submit" size="sm" className="h-9 rounded-sm px-3">
                      <Search className="w-3.5 h-3.5" />
                    </Button>
                  </form>
                </div>

                <nav aria-label="Mobile sections" className="flex-1 overflow-y-auto p-3 space-y-1">
                  <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Sections
                  </p>
                  {[...PRIMARY_NAV, ...MOBILE_EXTRA_EDITIONS].map((item) => {
                    const active =
                      item.href === "/" ? location === "/" : location.startsWith(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium rounded-sm transition-colors ${
                          active
                            ? "bg-foreground text-background"
                            : "text-foreground/85 hover:bg-muted"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}

                  <div className="my-3 border-t border-border" />
                  <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    Reader Tools
                  </p>
                  <Link
                    href="/membership"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                  >
                    <Sparkles className="w-4 h-4" /> Membership &amp; Quotas
                  </Link>
                  <Link
                    href="/methodology"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                  >
                    <BookOpenCheck className="w-4 h-4" /> Charte &amp; Methodology
                  </Link>
                  <Link
                    href="/bookmarks"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                  >
                    <Bookmark className="w-4 h-4" /> Saved Stories
                  </Link>
                  <Link
                    href="/history"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                  >
                    <History className="w-4 h-4" /> Reading Ledger
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                  >
                    <Settings className="w-4 h-4" /> Preferences
                  </Link>

                  {isStaff && (
                    <>
                      <div className="my-3 border-t border-border" />
                      <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Newsroom
                      </p>
                      <Link
                        href="/dashboard"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                      >
                        <FileEdit className="w-4 h-4" /> Newsroom Studio
                      </Link>
                      {isAdmin && (
                        <Link
                          href="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-2.5 px-2.5 py-2 text-sm text-foreground/85 hover:bg-muted rounded-sm"
                        >
                          <ShieldCheck className="w-4 h-4" /> Managing Editor Console
                        </Link>
                      )}
                    </>
                  )}
                </nav>

                <div className="p-4 border-t border-border bg-secondary/30">
                  {user ? (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{profile?.displayName || user.email}</p>
                        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{user.role}</p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-sm text-xs"
                        onClick={() => {
                          logout();
                          setMobileMenuOpen(false);
                        }}
                      >
                        Sign Out
                      </Button>
                    </div>
                  ) : (
                    <Button
                      className="w-full rounded-sm text-xs font-semibold uppercase tracking-wider"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setAuthOpen(true);
                      }}
                    >
                      Sign In / Subscribe
                    </Button>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            <Link href="/" className="hover:opacity-90 transition-opacity">
              <BrandMasthead size="md" />
            </Link>
          </div>

          {/* Center: Primary Broadsheet Navigation */}
          <nav aria-label="Primary sections" className="hidden lg:flex items-center gap-0.5 xl:gap-1">
            {PRIMARY_NAV.map((item) => {
              const active =
                item.href === "/" ? location === "/" : location.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-2.5 xl:px-3 py-1.5 text-[13px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? "border-primary text-foreground font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Search, Bookmarks, Account */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {searchOpen ? (
              <form onSubmit={handleSearch} className="flex items-center gap-1.5">
                <Input
                  autoFocus
                  value={localSearch}
                  onChange={(e) => {
                    setLocalSearch(e.target.value);
                    onSearchChange?.(e.target.value);
                  }}
                  placeholder="Search stories, outlets..."
                  aria-label="Search stories and outlets"
                  className="h-8 w-44 sm:w-56 text-xs rounded-sm bg-card"
                  data-testid="input-nav-search"
                />
                <Button type="submit" size="sm" className="h-8 px-2.5 rounded-sm text-xs">
                  Go
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-sm"
                  aria-label="Close search"
                  onClick={() => setSearchOpen(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </form>
            ) : (
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 rounded-sm text-muted-foreground hover:text-foreground"
                aria-label="Search articles"
                onClick={() => setSearchOpen(true)}
                data-testid="button-open-search"
              >
                <Search className="w-4 h-4" />
              </Button>
            )}

            <Link
              href="/bookmarks"
              className="hidden sm:inline-flex items-center justify-center h-9 w-9 rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
              aria-label="Saved stories"
              title="Saved stories"
            >
              <Bookmark className="w-4 h-4" />
            </Link>

            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-sm gap-2 px-2.5 border-border bg-card text-xs font-medium"
                    data-testid="button-account-menu"
                  >
                    <span className="w-5 h-5 rounded-[2px] bg-foreground text-background font-display font-bold text-[10px] flex items-center justify-center">
                      {(profile?.displayName || user.email).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden md:inline max-w-[110px] truncate">
                      {profile?.displayName || user.email.split("@")[0]}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-sm border-border bg-popover">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {profile?.displayName || user.email}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                    <span className="inline-block mt-1 px-1.5 py-0.5 text-[10px] font-mono-tabular uppercase tracking-wider bg-muted text-foreground rounded-[2px]">
                      {user.role === "admin"
                        ? "Managing Editor"
                        : user.role === "editor"
                        ? "Senior Journalist"
                        : "Subscriber"}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />

                  {isStaff && (
                    <>
                      <DropdownMenuItem onClick={() => setLocation("/dashboard")}>
                        <FileEdit className="w-3.5 h-3.5 mr-2" /> Newsroom Studio
                      </DropdownMenuItem>
                      {isAdmin && (
                        <DropdownMenuItem onClick={() => setLocation("/admin")}>
                          <ShieldCheck className="w-3.5 h-3.5 mr-2" /> Managing Editor Console
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                    </>
                  )}

                  <DropdownMenuItem onClick={() => setLocation("/dossiers")}>
                    <FolderKanban className="w-3.5 h-3.5 mr-2" /> Research Dossiers
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/monitors")}>
                    <Radar className="w-3.5 h-3.5 mr-2" /> Narrative Monitors
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/membership")}>
                    <Sparkles className="w-3.5 h-3.5 mr-2" /> Membership &amp; Quotas
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setLocation("/for-you")}>
                    <Compass className="w-3.5 h-3.5 mr-2" /> Mon Édition
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/bookmarks")}>
                    <Bookmark className="w-3.5 h-3.5 mr-2" /> Saved Stories
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/history")}>
                    <History className="w-3.5 h-3.5 mr-2" /> Reading Ledger
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/my-bias")}>
                    <Scale className="w-3.5 h-3.5 mr-2" /> My Media Diet
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLocation("/settings")}>
                    <Settings className="w-3.5 h-3.5 mr-2" /> Reader Preferences
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => logout()}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="w-3.5 h-3.5 mr-2" /> Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                size="sm"
                onClick={() => setAuthOpen(true)}
                className="h-9 rounded-sm px-3.5 text-xs font-semibold uppercase tracking-[0.08em]"
                data-testid="button-sign-in"
              >
                <User className="w-3.5 h-3.5 mr-1.5" />
                Sign In
              </Button>
            )}
          </div>
        </div>
      </header>

      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
    </>
  );
}

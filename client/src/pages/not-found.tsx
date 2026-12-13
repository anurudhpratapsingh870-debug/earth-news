import { Link } from "wouter";
import { MainNav } from "@/components/MainNav";
import { NewsFooter } from "@/components/NewsFooter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <MainNav />
      <main className="flex-1 flex items-center justify-center px-4 py-20">
        <div className="border border-border bg-card p-10 rounded-[2px] max-w-md w-full text-center space-y-4">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.18em] text-primary">
            Error 404
          </p>
          <h1 className="font-display text-3xl font-bold">Page Not Found</h1>
          <p className="font-reading text-sm text-muted-foreground leading-relaxed">
            The edition or archive address you requested does not exist or has moved.
          </p>
          <div className="pt-2">
            <Link href="/">
              <Button className="rounded-sm text-xs font-semibold uppercase tracking-wider px-6">
                Return to À la Une
              </Button>
            </Link>
          </div>
        </div>
      </main>
      <NewsFooter />
    </div>
  );
}

import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { BRAND } from "@shared/brand";
import { BrandMasthead } from "./BrandMasthead";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

interface AuthModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: "login" | "register";
}

export function AuthModal({ open, onOpenChange, defaultTab = "login" }: AuthModalProps) {
  const { login, register } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<"login" | "register">(defaultTab);
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(loginEmail.trim(), loginPassword);
      toast({
        title: `Welcome back to ${BRAND.name}`,
        description: "Your edition and newsroom tools are ready.",
      });
      onOpenChange(false);
      setLoginEmail("");
      setLoginPassword("");
    } catch (err: any) {
      toast({ title: "Sign in failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await register(regEmail.trim(), regPassword, regName.trim());
      toast({
        title: "Subscriber account created",
        description: `Welcome to ${BRAND.name}. Your Mon Édition feed and bookmarks are active.`,
      });
      onOpenChange(false);
      setRegName("");
      setRegEmail("");
      setRegPassword("");
    } catch (err: any) {
      toast({ title: "Registration failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (account: { email: string; password: string }) => {
    setTab("login");
    setLoginEmail(account.email);
    setLoginPassword(account.password);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] rounded-sm border border-foreground/20 bg-card p-6">
        <DialogHeader className="border-b border-border pb-4 text-left">
          <div className="mb-2">
            <BrandMasthead size="sm" />
          </div>
          <DialogTitle className="font-display text-xl font-bold text-foreground">
            {tab === "login" ? "Sign in to your edition" : "Create a subscriber account"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {tab === "login"
              ? "Access your personalized Mon Édition desk, reading ledger, and editorial workspaces."
              : "Save articles, audit your media diet, and tailor your daily desks."}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "login" | "register")} className="mt-2">
          <TabsList className="grid w-full grid-cols-2 rounded-sm bg-muted p-0.5">
            <TabsTrigger value="login" className="rounded-sm text-xs font-semibold uppercase tracking-wider">
              Sign In
            </TabsTrigger>
            <TabsTrigger value="register" className="rounded-sm text-xs font-semibold uppercase tracking-wider">
              Create Account
            </TabsTrigger>
          </TabsList>

          <TabsContent value="login" className="mt-4 space-y-4">
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Email Address
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="name@letemoin.press"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  required
                  className="rounded-sm"
                  data-testid="input-login-email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="login-password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Password
                </Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                  className="rounded-sm"
                  data-testid="input-login-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full rounded-sm font-semibold uppercase tracking-wider text-xs h-10"
                disabled={loading}
                data-testid="button-login-submit"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Sign In
              </Button>
            </form>

            {/* Quick Pressroom Demo Credentials */}
            <div className="border-t border-border pt-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Pressroom Demo Accounts (click to fill)
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    BRAND.demoAccounts.admin,
                    BRAND.demoAccounts.editor,
                    BRAND.demoAccounts.reader,
                  ] as const
                ).map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => fillDemo(acct)}
                    className="flex items-center justify-between px-2.5 py-1.5 text-left border border-border bg-muted/40 hover:bg-muted transition-colors rounded-sm text-xs"
                  >
                    <div>
                      <span className="font-semibold text-foreground">{acct.roleLabel}</span>
                      <span className="text-muted-foreground ml-1.5">({acct.name})</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-muted-foreground">
                      {acct.email}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="register" className="mt-4">
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Full Name
                </Label>
                <Input
                  id="reg-name"
                  placeholder="Camille Laurent"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  required
                  className="rounded-sm"
                  data-testid="input-reg-name"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-email" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Email Address
                </Label>
                <Input
                  id="reg-email"
                  type="email"
                  placeholder="camille@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  required
                  className="rounded-sm"
                  data-testid="input-reg-email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-password" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Password
                </Label>
                <Input
                  id="reg-password"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  required
                  minLength={6}
                  className="rounded-sm"
                  data-testid="input-reg-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full rounded-sm font-semibold uppercase tracking-wider text-xs h-10"
                disabled={loading}
                data-testid="button-reg-submit"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Create Subscriber Account
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

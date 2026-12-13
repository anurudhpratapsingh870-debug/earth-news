import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/lib/auth-context";
import HomePage from "@/pages/HomePage";
import ForYouPage from "@/pages/ForYouPage";
import ArticleDetail from "@/pages/ArticleDetail";
import EditorDashboard from "@/pages/EditorDashboard";
import AdminDashboard from "@/pages/AdminDashboard";
import BookmarksPage from "@/pages/BookmarksPage";
import PublishersPage from "@/pages/PublishersPage";
import BlindspotPage from "@/pages/BlindspotPage";
import MyBiasPage from "@/pages/MyBiasPage";
import ReadingHistoryPage from "@/pages/ReadingHistoryPage";
import SettingsPage from "@/pages/SettingsPage";
import MethodologyPage from "@/pages/MethodologyPage";
import DossiersPage from "@/pages/DossiersPage";
import MonitorsPage from "@/pages/MonitorsPage";
import MembershipPage from "@/pages/MembershipPage";
import DailyBriefingPage from "@/pages/DailyBriefingPage";
import VisualAtlasPage from "@/pages/VisualAtlasPage";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/briefing" component={DailyBriefingPage} />
      <Route path="/atlas" component={VisualAtlasPage} />
      <Route path="/for-you" component={ForYouPage} />
      <Route path="/article/:id" component={ArticleDetail} />
      <Route path="/dashboard" component={EditorDashboard} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/bookmarks" component={BookmarksPage} />
      <Route path="/publishers" component={PublishersPage} />
      <Route path="/blindspot" component={BlindspotPage} />
      <Route path="/my-bias" component={MyBiasPage} />
      <Route path="/dossiers" component={DossiersPage} />
      <Route path="/monitors" component={MonitorsPage} />
      <Route path="/membership" component={MembershipPage} />
      <Route path="/history" component={ReadingHistoryPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/methodology" component={MethodologyPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <AuthProvider>
            <Toaster />
            <Router />
          </AuthProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

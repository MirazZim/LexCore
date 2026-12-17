import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { loadReviewPage } from "@/lib/route-preload";

const Index = lazy(() => import("./pages/Index"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const AddWordPage = lazy(() => import("./pages/AddWordPage"));
const LibraryPage = lazy(() => import("./pages/LibraryPage"));
const ReviewPage = lazy(loadReviewPage);
const ProgressPage = lazy(() => import("./pages/ProgressPage"));
const AchievementsPage = lazy(() => import("./pages/AchievementsPage"));
const GrammarRulesPage = lazy(() => import("./pages/GrammarRulesPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const DictionaryPage = lazy(() => import("./pages/DictionaryPage"));
const DailyShufflePage = lazy(() => import("./pages/DailyShufflePage"));
const WritingLabPage = lazy(() => import("./pages/WritingLabPage"));
const JournalPage = lazy(() => import("./pages/JournalPage"));
const JournalBookPage = lazy(() => import("./pages/JournalBookPage"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Dev-only routes. The conditional + static env replacement lets Vite tree-shake
// the dynamic import out of the production bundle.
const TestCREI = import.meta.env.DEV
  ? lazy(() => import("./pages/__dev/TestCREI"))
  : null;
const TestClozeAttempts = import.meta.env.DEV
  ? lazy(() => import("./pages/__dev/TestClozeAttempts"))
  : null;

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

// Keyed by location so "Next set" (a navigate to /review from /review)
// remounts the page with fresh session state instead of reusing the old one.
function ReviewRoute() {
  const location = useLocation();
  return <ReviewPage key={location.key} />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
      <Route path="/auth" element={<PublicRoute><AuthPage /></PublicRoute>} />
      <Route path="/add" element={<ProtectedRoute><AddWordPage /></ProtectedRoute>} />
      <Route path="/library" element={<ProtectedRoute><LibraryPage /></ProtectedRoute>} />
      <Route path="/review" element={<ProtectedRoute><ReviewRoute /></ProtectedRoute>} />
      <Route path="/progress" element={<ProtectedRoute><ProgressPage /></ProtectedRoute>} />
      <Route path="/achievements" element={<ProtectedRoute><AchievementsPage /></ProtectedRoute>} />
      <Route path="/grammar" element={<ProtectedRoute><GrammarRulesPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/dictionary" element={<ProtectedRoute><DictionaryPage /></ProtectedRoute>} />
      <Route path="/daily" element={<ProtectedRoute><DailyShufflePage /></ProtectedRoute>} />
      <Route path="/writing" element={<ProtectedRoute><WritingLabPage /></ProtectedRoute>} />
      <Route path="/journal" element={<ProtectedRoute><JournalPage /></ProtectedRoute>} />
      <Route path="/journal/book" element={<ProtectedRoute><JournalBookPage /></ProtectedRoute>} />
      {import.meta.env.DEV && TestCREI && (
        <Route path="/dev/test-crei" element={<ProtectedRoute><TestCREI /></ProtectedRoute>} />
      )}
      {import.meta.env.DEV && TestClozeAttempts && (
        <Route path="/dev/test-cloze" element={<ProtectedRoute><TestClozeAttempts /></ProtectedRoute>} />
      )}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Suspense fallback={<div className="min-h-screen bg-zinc-950" />}>
            <AppRoutes />
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;

import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { TransactionNotices } from "./components/notices";
import { ChainProvider } from "./lib/chain";
import { WalletProvider } from "./lib/wallet";
import { ActivityPage } from "./pages/Activity";
import { AgreementPage } from "./pages/Agreement";
import { AgreementsPage } from "./pages/Agreements";
import { CreatePage } from "./pages/Create";
import { DevelopersPage, PublicDevelopersPage } from "./pages/Developers";
import { DisputesPage } from "./pages/Disputes";
import { LandingPage } from "./pages/Landing";
import { OverviewPage } from "./pages/Overview";
import { SettingsPage } from "./pages/Settings";
import { SubmissionsPage } from "./pages/Submissions";
import "./index.css";

const TITLES: Record<string, string> = {
  "/app": "Overview", "/app/agreements": "My Agreements", "/app/create": "Create Agreement", "/app/submissions": "Work Submissions",
  "/app/disputes": "Disputes", "/app/activity": "Activity", "/app/developers": "Developers", "/app/settings": "Settings", "/developers": "Developers",
};
function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const title = TITLES[pathname] ?? (pathname.startsWith("/app/agreements/") ? `Agreement #${pathname.split("/").pop()}` : null);
    document.title = title ? `${title} · Interlynk` : "Interlynk — Trust every agreement. Secure every payment.";
  }, [pathname]);
  return null;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WalletProvider>
      <ChainProvider>
        <HashRouter>
          <PageTitle />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/developers" element={<PublicDevelopersPage />} />
            <Route path="/app" element={<AppShell />}>
              <Route index element={<OverviewPage />} />
              <Route path="agreements" element={<AgreementsPage />} />
              <Route path="agreements/:id" element={<AgreementPage />} />
              <Route path="create" element={<CreatePage />} />
              <Route path="submissions" element={<SubmissionsPage />} />
              <Route path="disputes" element={<DisputesPage />} />
              <Route path="activity" element={<ActivityPage />} />
              <Route path="developers" element={<DevelopersPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <TransactionNotices />
        </HashRouter>
      </ChainProvider>
    </WalletProvider>
  </StrictMode>,
);

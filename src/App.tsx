import { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useSession } from "./useSession";
import { api } from "./api-client";
import { OAUTH_PENDING_KEY } from "./components/StravaConnectButton";
import Login from "./pages/Login";
import Join from "./pages/Join";
import CharacterSelect from "./pages/CharacterSelect";
import Dashboard from "./pages/Dashboard";
import Admin from "./pages/Admin";
import { LoadingRing } from "./components/LoadingRing";
import { InstallPrompt } from "./components/InstallPrompt";

function Home() {
  const location = useLocation();
  const { data, loading, refresh, globalData, fellowshipId, setFellowshipId, view, setView } = useSession();
  if (loading && !data && !globalData) return <LoadingRing label="Summoning the Fellowship…" />;
  if (!data && !globalData) return <Navigate to={location.search ? `/login${location.search}` : "/login"} replace />;
  if (data && !data.user.chosenCharacter) return <CharacterSelect onChosen={refresh} />;
  return (
    <Dashboard
      me={data} refresh={refresh} globalData={globalData}
      fellowshipId={fellowshipId} setFellowshipId={setFellowshipId} view={view} setView={setView}
    />
  );
}

function AdminRoute() {
  const location = useLocation();
  const { data, loading } = useSession();
  if (loading && !data) return <LoadingRing label="Summoning the Fellowship…" />;
  if (!data) return <Navigate to={location.search ? `/login${location.search}` : "/login"} replace />;
  return <Admin me={data} />;
}

export default function App() {
  const [handoffToken] = useState<string | null>(() => {
    const t = new URLSearchParams(window.location.search).get("handoff");
    return t ? t.trim() : null;
  });
  const [claiming, setClaiming] = useState<boolean>(Boolean(handoffToken));

  useEffect(() => {
    if (!handoffToken) return;
    api
      .claimHandoff(handoffToken)
      .catch(() => {})
      .finally(() => {
        try { localStorage.removeItem(OAUTH_PENDING_KEY); } catch { /* ignore */ }
        window.history.replaceState({}, "", "/");
        setClaiming(false);
      });
  }, [handoffToken]);

  if (claiming) return <LoadingRing label="Completing Strava sign-in…" />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/join" element={<Join />} />
        <Route path="/admin" element={<AdminRoute />} />
        <Route path="/" element={<Home />} />
      </Routes>
      <InstallPrompt />
    </BrowserRouter>
  );
}

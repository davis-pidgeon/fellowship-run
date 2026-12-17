import { useState, useEffect, useRef } from "react";
import type { MeResponse, GlobalResponse, EquippedItems } from "../api-client";
import { api } from "../api-client";
import { computeAchievements, type EarnedAchievement } from "../achievements";
import { AchievementToasts } from "../components/AchievementToasts";
import { UnlockReveal } from "../components/UnlockReveal";
import type { FellowshipBadge } from "../../shared/types";
import { MapView, type MapFocus } from "../components/MapView";
import { StatsPanel } from "../components/StatsPanel";
import { CelebrationModal } from "../components/CelebrationModal";
import { Passport } from "../components/Passport";
import { Settings } from "../components/Settings";
import { QuestNote } from "../components/QuestNote";
import { ProfilePopover, ClusterPicker, type ProfileTarget, type ClusterTarget } from "../components/ProfilePopover";
import { ProfileDetail } from "../components/ProfileDetail";
import { GlobalRankingPanel } from "../components/GlobalRankingPanel";
import { FellowshipCard } from "../components/FellowshipCard";
import type { Member } from "../api-client";
import type { SideQuest } from "../../shared/sidequests";
import type { DashboardView } from "../useSession";
import { DEFAULT_COLOR } from "../../shared/characters.js";
import { resolveLoadoutOnCharacterSelect } from "../../shared/collectables.js";
import type { CharacterKey } from "../../shared/types.js";
import { syncExistingPushSubscription } from "../lib/pushClient";

export default function Dashboard({
  me, refresh, globalData, fellowshipId, setFellowshipId, view, setView,
}: {
  me: MeResponse | null;
  refresh: () => void;
  globalData: GlobalResponse | null;
  fellowshipId: string | undefined;
  setFellowshipId: (id: string) => void;
  view: DashboardView;
  setView: (v: DashboardView) => void;
}) {
  const [syncing, setSyncing] = useState(false);
  const [badges, setBadges] = useState<FellowshipBadge[]>([]);
  const [reveals, setReveals] = useState<string[]>([]);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [quest, setQuest] = useState<SideQuest | null>(null);
  const [panelCollapsed, setPanelCollapsed] = useState(true);
  const [profile, setProfile] = useState<ProfileTarget | null>(null);
  const [cluster, setCluster] = useState<ClusterTarget | null>(null);
  const [profileDetail, setProfileDetail] = useState<Member | null>(null);
  const [cardFellowshipId, setCardFellowshipId] = useState<string | null>(null);
  const [savingLoadout, setSavingLoadout] = useState(false);
  const [savingCharacter, setSavingCharacter] = useState(false);
  const [openWhatsNewSignal, setOpenWhatsNewSignal] = useState(0);

  useEffect(() => {
    if (!me) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("whatsNew") === "1") {
      setOpenWhatsNewSignal((n) => n + 1);
      params.delete("whatsNew");
      const qs = params.toString();
      window.history.replaceState({}, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    }
  }, [me]);

  const onSelectRunner = (members: Member[], pt: { x: number; y: number }) => {
    if (members.length <= 1) setProfile({ member: members[0], pt });
    else setCluster({ members, pt });
  };

  // Notes the runner has opened: they leave the map and collect in the backpack.
  // Persisted server-side (per user) so the collection survives across devices.
  const [openedQuests, setOpenedQuests] = useState<string[]>(me?.openedQuests ?? []);
  const openQuest = (q: SideQuest) => {
    setQuest(q);
    if (!openedQuests.includes(q.id)) {
      setOpenedQuests((prev) => [...prev, q.id]); // optimistic
      if (fellowshipId) api.questOpen(q.id, fellowshipId).catch(() => {}); // persist; transient failures are non-fatal
    }
  };

  // Detect newly-earned achievements for the current user and pop a toast.
  // notifiedRef seeds from the server so nothing already-seen re-fires; the first
  // pass seeds silently (no flood of pre-existing badges), later passes toast.
  const [toasts, setToasts] = useState<EarnedAchievement[]>([]);
  const notifiedRef = useRef<Set<string>>(new Set(me?.notifiedAchievements ?? []));
  const seededRef = useRef(false);
  useEffect(() => {
    if (!me) return;
    const base = me.members.find((m) => m.id === me.user.id);
    if (!base) return;
    const earned = computeAchievements({ ...base, openedQuests }).filter((a) => a.earned);
    const fresh = earned.filter((a) => !notifiedRef.current.has(a.id));
    if (fresh.length) {
      fresh.forEach((a) => notifiedRef.current.add(a.id));
      if (fellowshipId) api.achievementsSeen(fresh.map((a) => a.id), fellowshipId).catch(() => {});
      if (seededRef.current) setToasts((prev) => [...prev, ...fresh]);
    }
    seededRef.current = true;
  }, [me, openedQuests, fellowshipId]);

  // Detect newly-earned member-of-the-week badges and pop a toast, mirroring the
  // achievements effect above: first pass seeds silently, later passes toast.
  const badgeSeenRef = useRef<Set<string>>(new Set());
  const badgeSeededRef = useRef(false);
  useEffect(() => {
    if (!me) return;
    const weeks = (me.weeklyBadges ?? []).map((b) => b.week_start);
    const fresh = weeks.filter((w) => !badgeSeenRef.current.has(w));
    fresh.forEach((w) => badgeSeenRef.current.add(w));
    if (badgeSeededRef.current && fresh.length) {
      setToasts((prev) => [...prev, ...fresh.map((w) => ({ id: `week-${w}`, name: "Member of the Week!", description: `You logged the most miles the week of ${w}.`, icon: "🏅", earned: true }))]);
    }
    badgeSeededRef.current = true;
  }, [me]);

  useEffect(() => {
    if (!me?.user.pushEnabled) return;
    void syncExistingPushSubscription();
  }, [me?.user.pushEnabled]);

  const seenUnlocksRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const unseen = me?.unseenUnlocks ?? [];
    if (unseen.length === 0) return;
    const fresh = unseen.filter((k) => !seenUnlocksRef.current.has(k));
    if (fresh.length === 0) return;
    fresh.forEach((k) => seenUnlocksRef.current.add(k));
    setReveals((q) => {
      const next = [...q];
      for (const k of fresh) {
        if (!next.includes(k)) next.push(k);
      }
      return next;
    });
  }, [me?.unseenUnlocks]);

  const onSync = async () => {
    if (!fellowshipId) return;
    setSyncing(true);
    try {
      const res = await api.sync(fellowshipId);
      if (res.newBadges.length) setBadges(res.newBadges);
      if (res.newlyUnlocked?.length) {
        res.newlyUnlocked.forEach((k) => seenUnlocksRef.current.add(k));
        setReveals((q) => {
          const next = [...q];
          for (const k of res.newlyUnlocked) {
            if (!next.includes(k)) next.push(k);
          }
          return next;
        });
      }
      refresh();
    } catch (e) {
      if (e instanceof Error && e.message === "409") {
        if (window.confirm("Your Strava connection needs to be refreshed. Reconnect with Strava now?")) {
          window.location.assign("/login?error=reconnect");
        }
      }
      else if (e instanceof Error && e.message === "429") alert("Strava is busy — try again shortly.");
      else alert("Sync failed — please try again shortly.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="dashboard">
      <MapView
        members={me?.members ?? []}
        fellowshipMiles={me?.fellowshipMiles ?? 0}
        ghosts={view === "global" ? (globalData?.ghosts ?? []).filter((g) => g.fellowshipId !== fellowshipId) : undefined}
        focus={focus}
        myMiles={me?.user.totalMiles ?? 0}
        onOpenQuest={openQuest}
        onNavigate={() => setPanelCollapsed(true)}
        openedQuestIds={openedQuests}
        onSelectRunner={onSelectRunner}
        currentUserId={me?.user.id ?? globalData?.user.id}
        santaDialog={me?.santaDialog ?? globalData?.santaDialog}
      />
      {me && view !== "global" && (
        <StatsPanel
          me={me}
          onSync={onSync}
          syncing={syncing}
          onSelectMember={(id) => setFocus({ id, nonce: Date.now() })}
          collapsed={panelCollapsed}
          onCollapsedChange={setPanelCollapsed}
          fellowships={me.fellowships}
          fellowshipId={fellowshipId}
          onSelectFellowship={(id) => { setFellowshipId(id); setView("fellowship"); }}
        />
      )}
      {view === "global" && globalData && (
        <GlobalRankingPanel
          rankings={globalData.rankings}
          myFellowshipId={fellowshipId}
          onSelectFellowship={(id) => setCardFellowshipId(id)}
          collapsed={panelCollapsed}
          onCollapsedChange={setPanelCollapsed}
        />
      )}
      {me && view !== "global" && fellowshipId && (
        <button className="leaf-btn" onClick={() => setCardFellowshipId(fellowshipId)} title="Your fellowship" aria-label="Open your fellowship card">
          <img src="/leaf-brooch.png" alt="Fellowship" onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")} />
        </button>
      )}
      <CelebrationModal badges={badges} onClose={() => setBadges([])} />
      {me && (
        <Passport
          totalMiles={me.user.totalMiles}
          openedQuestIds={openedQuests}
          weeklyBadges={me.weeklyBadges ?? []}
          unlocks={me.unlocks ?? []}
          unlockProgress={me.unlockProgress}
        />
      )}
      {me && (
        <button
          className={"globe-btn" + (view === "global" ? " active" : "")}
          onClick={() => setView(view === "global" ? "fellowship" : "global")}
          title={view === "global" ? "Back to your fellowship" : "Global view"}
          aria-label="Toggle global view"
          aria-pressed={view === "global"}
        >
          <img src="/globe.png" alt="Global view" />
        </button>
      )}
      {me && <Settings me={me} refresh={refresh} openWhatsNewSignal={openWhatsNewSignal} />}
      <QuestNote quest={quest} onClose={() => setQuest(null)} />
      <ProfilePopover
        target={profile}
        onClose={() => setProfile(null)}
        onViewDetails={(m) => { setProfile(null); setProfileDetail({ ...m, fellowshipName: me?.fellowship.name }); }}
      />
      <ClusterPicker
        target={cluster}
        onClose={() => setCluster(null)}
        onPick={(m) => setCluster((c) => { setProfile({ member: m, pt: c!.pt }); return null; })}
      />
      <ProfileDetail
        member={profileDetail}
        onClose={() => setProfileDetail(null)}
        isSelf={profileDetail?.id === me?.user.id}
        unlocks={me?.unlocks ?? []}
        unlockProgress={me?.unlockProgress}
        savingLoadout={savingLoadout}
        savingCharacter={savingCharacter}
        onChangeCharacter={async (nextHero: CharacterKey) => {
          if (!profileDetail) return;
          const prevChar = profileDetail.chosenCharacter;
          const prevEquipped = profileDetail.equippedItems;
          const optimisticEquipped = resolveLoadoutOnCharacterSelect(prevChar, nextHero, prevEquipped);
          setProfileDetail((p) => (p ? { ...p, chosenCharacter: nextHero, equippedItems: optimisticEquipped } : p));
          setSavingCharacter(true);
          try {
            const res = await api.chooseCharacter(nextHero, profileDetail.color ?? DEFAULT_COLOR);
            if (res.equippedItems) {
              setProfileDetail((p) => (p ? { ...p, chosenCharacter: nextHero, equippedItems: res.equippedItems! } : p));
            }
            refresh();
          } catch {
            setProfileDetail((p) => (p ? { ...p, chosenCharacter: prevChar, equippedItems: prevEquipped } : p));
            refresh();
          } finally {
            setSavingCharacter(false);
          }
        }}
        onSaveLoadout={async (next: EquippedItems) => {
          const prev = profileDetail?.equippedItems ?? {};
          setProfileDetail((p) => (p ? { ...p, equippedItems: next } : p));
          setSavingLoadout(true);
          try {
            await api.setLoadout(next);
            refresh();
          } catch {
            // revert the optimistic update on the open card; also reconcile from server
            setProfileDetail((p) => (p ? { ...p, equippedItems: prev } : p));
            refresh();
          } finally {
            setSavingLoadout(false);
          }
        }}
      />
      <FellowshipCard
        fellowshipId={cardFellowshipId}
        isLeader={!!globalData?.rankings.find((r) => r.id === cardFellowshipId)?.isProgressLeader}
        onClose={() => setCardFellowshipId(null)}
      />
      <AchievementToasts toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
      <UnlockReveal
        queue={reveals}
        onDone={(key) => {
          seenUnlocksRef.current.add(key);
          setReveals((q) => q.filter((k) => k !== key));
          api.markUnlocksSeen([key]).catch(() => {});
        }}
      />
    </div>
  );
}

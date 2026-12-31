import { useState } from "react";
import { Navigate, Link } from "react-router-dom";
import type { MeResponse } from "../api-client";
import { isEventActive } from "../../shared/events.js";
import { AdminFellowshipsPanel } from "../components/AdminFellowshipsPanel";
import { AdminMembersPanel } from "../components/AdminMembersPanel";
import { AdminReleasePushPanel } from "../components/AdminReleasePushPanel";
import { AdminSantaDialogPanel } from "../components/AdminSantaDialogPanel";

type AdminTab = "fellowships" | "release-push" | "santa-dialog";

const ADMIN_TABS: readonly { id: AdminTab; label: string }[] = [
  { id: "fellowships", label: "Fellowships" },
  { id: "release-push", label: "Release Push" },
  { id: "santa-dialog", label: "🎅 Santa Dialog" },
];

export default function Admin({ me }: { me: MeResponse }) {
  const [activeTab, setActiveTab] = useState<AdminTab>("fellowships");
  if (!me.isAdmin) return <Navigate to="/" replace />;
  const christmasActive = isEventActive("christmas");
  const visibleTabs = christmasActive
    ? ADMIN_TABS
    : ADMIN_TABS.filter((tab) => tab.id !== "santa-dialog");

  return (
    <div className="admin-page">
      <Link to="/" className="admin-back">← Back to map</Link>
      <h1>Admin</h1>
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={"admin-tab" + (activeTab === tab.id ? " active" : "")}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {activeTab === "fellowships" && (
          <>
            <AdminFellowshipsPanel />
            <AdminMembersPanel />
          </>
        )}
        {activeTab === "release-push" && <AdminReleasePushPanel />}
        {christmasActive && activeTab === "santa-dialog" && <AdminSantaDialogPanel />}
      </div>
    </div>
  );
}

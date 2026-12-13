import { useCallback, useEffect, useRef, useState } from "react";
import { api, type MeResponse, type GlobalResponse } from "./api-client";
import { writeRememberedLoginApp } from "./lib/loginApp";

export type DashboardView = "fellowship" | "global";

export function useSession() {
  const [data, setData] = useState<MeResponse | null>(null);
  const [globalData, setGlobalData] = useState<GlobalResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fellowshipId, setFellowshipId] = useState<string | undefined>(undefined);
  const [view, setView] = useState<DashboardView>("fellowship");
  const hydratedFellowshipIdRef = useRef<string | null>(null);

  const load = useCallback((initial: boolean) => {
    if (initial) setLoading(true);
    const request =
      view === "global"
        ? api.meGlobal().then((d) => {
            setGlobalData(d);
            if (d) {
              writeRememberedLoginApp({
                stravaClientId: d.user.stravaClientId ?? null,
                fellowshipId: d.fellowships[0]?.id ?? null,
              });
            }
            return null;
          })
        : api.me(fellowshipId).then((d) => {
            setData(d);
            if (d) {
              writeRememberedLoginApp({
                stravaClientId: d.user.stravaClientId ?? null,
                fellowshipId: d.fellowship.id ?? d.fellowships[0]?.id ?? null,
              });
            }
            if (d && !fellowshipId) {
              // Avoid a redundant second /api/me fetch and Dashboard unmount when hydrating the default fellowship.
              hydratedFellowshipIdRef.current = d.fellowship.id;
              setFellowshipId(d.fellowship.id);
            }
            return d;
          });
    request
      .catch(() => {
        setData(null);
        setGlobalData(null);
      })
      .finally(() => {
        if (initial) setLoading(false);
      });
  }, [fellowshipId, view]);

  useEffect(() => {
    if (view === "fellowship" && fellowshipId && hydratedFellowshipIdRef.current === fellowshipId) {
      hydratedFellowshipIdRef.current = null;
      return;
    }
    hydratedFellowshipIdRef.current = null;
    load(true);
  }, [load, view, fellowshipId]);

  const refresh = useCallback(() => load(false), [load]);
  return { data, globalData, loading, refresh, fellowshipId, setFellowshipId, view, setView };
}

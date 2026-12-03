"use client";

import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";
import { ProfileView } from "@/components/ProfileView";
import { api } from "@/lib/api-client";
import type { ProfileStats } from "@/lib/types";

type Target = { pid: string; name: string; hue: number };

export const ProfileContext = createContext<{ open: (t: Target) => void }>({ open: () => {} });

export function ProfileProvider({
  children,
  wagerOf,
}: {
  children: ReactNode;
  wagerOf: (pid: string) => number | null;
}) {
  const [target, setTarget] = useState<Target | null>(null);
  const [loaded, setLoaded] = useState<{ pid: string; stats: ProfileStats | null; failed: boolean } | null>(null);
  const open = useCallback((t: Target) => setTarget(t), []);
  const pid = target?.pid ?? null;

  useEffect(() => {
    if (!pid) return;
    let stop = false;
    api<ProfileStats>(`/api/profile?pid=${encodeURIComponent(pid)}`)
      .then((stats) => !stop && setLoaded({ pid, stats, failed: false }))
      .catch(() => !stop && setLoaded({ pid, stats: null, failed: true }));
    return () => {
      stop = true;
    };
  }, [pid]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setTarget(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target]);

  const ready = target && loaded?.pid === target.pid ? loaded : null;
  return (
    <ProfileContext.Provider value={{ open }}>
      {children}
      {target && ready?.stats && <ProfileView stats={ready.stats} wagerNow={wagerOf(target.pid)} onClose={() => setTarget(null)} />}
      {target && !ready?.stats && (
        <div className="rc-back" onMouseDown={(e) => e.target === e.currentTarget && setTarget(null)}>
          <article className="pf-card" role="dialog" aria-modal="true" aria-label="Profile">
            <p className="pf-loading">{ready?.failed ? "Could not load this profile." : "Loading profile…"}</p>
            <button type="button" className="rc-btn solid" style={{ width: "100%" }} onClick={() => setTarget(null)}>Close</button>
          </article>
        </div>
      )}
    </ProfileContext.Provider>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { formatChance, formatSol, padRound, type Win } from "@/lib/game";

function Card({
  badge,
  badgeCls,
  win,
}: {
  badge: string;
  badgeCls: string;
  win: Win | null;
}) {
  // When a new round replaces the winner, the old one slides out while the new one drops in, then the card flashes.
  const [prev, setPrev] = useState<Win | null>(null);
  const [fresh, setFresh] = useState(false);
  const seen = useRef<number | null>(win?.round ?? null);
  const old = useRef<Win | null>(win);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    if (!win) return;
    if (seen.current === win.round) { old.current = win; return; }
    const had = seen.current != null;
    seen.current = win.round;
    if (had && old.current) {
      setPrev(old.current);
      setFresh(true);
      // These timers outlive re-renders (the poll hands us a new object every few seconds).
      timers.current.push(window.setTimeout(() => setPrev(null), 700), window.setTimeout(() => setFresh(false), 2200));
    }
    old.current = win;
  }, [win]);

  const body = (w: Win) => (
    <>
      <div className="wr-round">ROUND <span>#{padRound(w.round)}</span></div>
      <div className="wr-body">
        <Mark name={w.name} hue={w.hue} size={56} pid={w.pid} src={w.pfp} />
        <div className="wr-name">
          <strong>{w.you ? `${w.name} (you)` : w.name}</strong>
          <span className={`wr-badge ${badgeCls}`}>{badge}</span>
        </div>
      </div>
      <div className="wr-stats">
        <div><span>Won</span><strong><svg className="sol" aria-hidden><use href="#sol" /></svg> {formatSol(w.payout)}</strong></div>
        <div><span>Chance</span><strong>{formatChance(w.chance)}</strong></div>
      </div>
    </>
  );

  return (
    <section className={`wr-card panel ${badgeCls}${fresh ? " fresh" : ""}`}>
      {prev && <div className="wr-swap out" aria-hidden>{body(prev)}</div>}
      {win ? (
        <div key={win.round} className={`wr-swap${prev ? " in" : ""}`}>
          {body(win)}
        </div>
      ) : (
        <p className="none">Nothing recorded yet.</p>
      )}
    </section>
  );
}
export function WinnerRail({ lastWin, luckiest }: { lastWin: Win | null; luckiest: Win | null }) {
  return (
    <div className="wr-col">
      <Card badge="LAST WINNER" badgeCls="last" win={lastWin} />
      <Card badge="LUCK OF THE DAY" badgeCls="lucky" win={luckiest} />
    </div>
  );
}

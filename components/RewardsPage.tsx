"use client";

import { useEffect, useState } from "react";
import { Mark } from "@/components/Mark";
import { api } from "@/lib/api-client";

type Entry = { rank: number; pid: string; name: string; hue: number; pfp: string | null; wagered: number };
type View = { prizes: [string, string, string]; days: number; periodStart: number; periodEnd: number; leaders: Entry[]; lastWinners: Entry[] };

const sol = (l: number) => (l / 1e9).toLocaleString(undefined, { maximumFractionDigits: 3 });

function left(ms: number) {
  if (ms <= 0) return "ending";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${String(sec).padStart(2, "0")}s`;
}

const PLACE = ["1st", "2nd", "3rd"];

export function RewardsPage() {
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [nowMs, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    const load = () => api<View>("/api/rewards").then((v) => alive && (setView(v), setErr(null))).catch((e: Error) => alive && setErr(e.message));
    load();
    const poll = window.setInterval(load, 20_000);
    const tickT = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; window.clearInterval(poll); window.clearInterval(tickT); };
  }, []);

  if (!view) return <div className="rw">{err ? <p className="rw-empty">{err}</p> : <p className="rw-empty">Loading rewards…</p>}</div>;

  const notStarted = nowMs < view.periodStart;
  const podium = [0, 1, 2].map((i) => view.leaders[i] ?? null);
  const period = view.days === 7 ? "week" : view.days === 1 ? "day" : `${+view.days.toFixed(2)} days`;

  return (
    <div className="rw">
      <header className="rw-head panel">
        <div>
          <h1>Wager race</h1>
          <p>The top 3 players by total wagered this {period} win. Jackpot, Blackjack and Coinflip all count.</p>
        </div>
        <div className="rw-timer">
          <span>{notStarted ? "Starts in" : "Ends in"}</span>
          <b>{left((notStarted ? view.periodStart : view.periodEnd) - nowMs)}</b>
        </div>
      </header>

      <div className="rw-podium">
        {[1, 0, 2].map((i) => {
          const e = podium[i];
          return (
            <div key={i} className={`rw-place p${i + 1} panel`}>
              <span className="rw-rank">{PLACE[i]}</span>
              {e ? <Mark name={e.name} hue={e.hue} size={i === 0 ? 64 : 52} pid={e.pid} src={e.pfp} /> : <span className="rw-open" style={{ width: i === 0 ? 64 : 52, height: i === 0 ? 64 : 52 }}>?</span>}
              <strong>{e ? e.name : "Open spot"}</strong>
              <em>{e ? `${sol(e.wagered)} SOL wagered` : "Wager to take it"}</em>
              <div className="rw-prize">{view.prizes[i] || "—"}</div>
            </div>
          );
        })}
      </div>

      <section className="rw-board panel">
        <h2>Leaderboard</h2>
        {view.leaders.length === 0 ? <p className="rw-empty">No wagers yet this {period}.</p> : (
          <ol>
            {view.leaders.map((e) => (
              <li key={e.pid} className={e.rank <= 3 ? "top" : ""}>
                <span className="n">{e.rank}</span>
                <Mark name={e.name} hue={e.hue} size={30} pid={e.pid} src={e.pfp} />
                <span className="name">{e.name}</span>
                <span className="amt">{sol(e.wagered)} SOL</span>
                <span className="pz">{e.rank <= 3 ? view.prizes[e.rank - 1] : ""}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {view.lastWinners.length > 0 && (
        <section className="rw-board panel">
          <h2>Last {period}&apos;s winners</h2>
          <ol>
            {view.lastWinners.map((e) => (
              <li key={e.pid} className="top">
                <span className="n">{e.rank}</span>
                <Mark name={e.name} hue={e.hue} size={30} pid={e.pid} src={e.pfp} />
                <span className="name">{e.name}</span>
                <span className="amt">{sol(e.wagered)} SOL</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

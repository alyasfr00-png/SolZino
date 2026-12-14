"use client";

import { useEffect, useState } from "react";
import { Mark } from "@/components/Mark";
import { api } from "@/lib/api-client";
import { setSession } from "@/lib/session";

type Growth = {
  wagered: number;
  level: { n: number; name: string; minSol: number };
  next: { n: number; name: string; minSol: number; remaining: number } | null;
  progress: number;
  levels: { name: string; minSol: number; rakebackBps: number }[];
  rakeback: { enabled: boolean; rateBps: number; earned: number; claimed: number; claimable: number };
  affiliate: {
    enabled: boolean; bps: number; code: string; referrer: string | null; referred: number;
    earned: number; claimed: number; claimable: number;
    referrals: { pid: string; name: string; hue: number; pfp: string | null; wagered: number }[];
  };
  minClaim: number;
};

const sol4 = (l: number) => (l / 1e9).toFixed(4);
const pct = (bps: number) => `${+(bps / 100).toFixed(2)}%`;

function Perks({ tab }: { tab: "level" | "affiliate" }) {
  const [g, setG] = useState<Growth | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => api<Growth>("/api/growth").then(setG).catch(() => setG(null));
  useEffect(() => { void load(); }, []);

  if (!g) return null;
  const link = typeof window !== "undefined" ? `${window.location.origin}/?ref=${g.affiliate.code}` : "";

  async function claim(kind: "rakeback" | "affiliate") {
    setBusy(kind);
    setMsg(null);
    try {
      const r = await api<{ claimed: number }>("/api/growth", { method: "POST", body: { action: "claim", kind } });
      setMsg(`${sol4(r.claimed)} SOL added to your balance.`);
      const st = await api<{ me?: { balance: number } | null }>("/api/state").catch(() => null);
      if (st?.me) setSession({ balance: st.me.balance / 1e9 });
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not claim.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {tab === "level" && <section className="lvl panel">
        <div className="lvl-top">
          <span className={`lv-tag big lv${Math.min(g.level.n, 8)}`}>{g.level.n}</span>
          <div>
            <h2>{g.level.name}</h2>
            <p>{sol(g.wagered)} SOL wagered in total{g.next ? ` · ${sol(g.next.remaining)} SOL to ${g.next.name}` : " · top level reached"}</p>
          </div>
        </div>
        <div className="lvl-bar"><i style={{ width: `${Math.max(2, g.progress * 100)}%` }} /></div>
        <ul className="lvl-steps">
          {g.levels.map((lv, i) => (
            <li key={lv.name} className={`${i + 1 <= g.level.n ? "done" : ""}${i + 1 === g.level.n ? " cur" : ""}`} style={{ ["--i" as string]: i }}>
              <span className={`lv-tag lv${Math.min(i + 1, 8)}`}>{i + 1}</span>
              <b>{lv.name}</b>
              <small>{lv.minSol} SOL · {pct(lv.rakebackBps)} rakeback</small>
            </li>
          ))}
        </ul>
      </section>}

      <div className="perk-grid">
        {tab === "level" && <section className="perk panel">
          <h2><span className="perk-ic"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M4 12a8 8 0 0 1 14-5.300M20 12a8 8 0 0 1-14 5.300M18 3v4h-4M6 21v-4h4" /></svg></span>Rakeback</h2>
          <p>You get {pct(g.rakeback.rateBps)} of the house fee on every game you play back, at your level. Higher level, bigger share.</p>
          {!g.rakeback.enabled && <p className="perk-off">Rakeback is paused right now.</p>}
          <div className="perk-num"><small>Available</small><b>{sol4(g.rakeback.claimable)} <em>SOL</em></b></div>
          <div className="perk-sub">Earned {sol4(g.rakeback.earned)} · Claimed {sol4(g.rakeback.claimed)}</div>
          <button type="button" className="perk-btn" disabled={busy != null || g.rakeback.claimable < g.minClaim} onClick={() => void claim("rakeback")}>
            {busy === "rakeback" ? "Claiming…" : "Claim rakeback"}
          </button>
        </section>}

        {tab === "affiliate" && <section className="perk panel">
          <h2><span className="perk-ic"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.500 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM21 20v-1a4 4 0 0 0-3-3.900M16 4.100a3.500 3.500 0 0 1 0 6.800" /></svg></span>Affiliate</h2>
          <p>Share your link. You earn {pct(g.affiliate.bps)} of the house fee from every game your referrals play, for as long as they play.</p>
          {!g.affiliate.enabled && <p className="perk-off">The affiliate program is paused right now.</p>}
          <div className="ref-link">
            <input readOnly value={link} aria-label="Your referral link" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }}>{copied ? "Copied" : "Copy"}</button>
          </div>
          <div className="perk-num"><small>Available</small><b>{sol4(g.affiliate.claimable)} <em>SOL</em></b></div>
          <div className="perk-sub">{g.affiliate.referred} referred · Earned {sol4(g.affiliate.earned)} · Claimed {sol4(g.affiliate.claimed)}</div>
          <button type="button" className="perk-btn" disabled={busy != null || g.affiliate.claimable < g.minClaim} onClick={() => void claim("affiliate")}>
            {busy === "affiliate" ? "Claiming…" : "Claim earnings"}
          </button>
          {g.affiliate.referrer && <p className="perk-sub">You joined through {g.affiliate.referrer}.</p>}
        </section>}
      </div>
      {msg && <p className="perk-msg">{msg}</p>}

      {tab === "affiliate" && g.affiliate.referrals.length > 0 && (
        <section className="rw-board panel">
          <h2>Your referrals</h2>
          <ol>
            {g.affiliate.referrals.map((r) => (
              <li key={r.pid}>
                <Mark name={r.name} hue={r.hue} size={30} pid={r.pid} src={r.pfp} />
                <span className="name">{r.name}</span>
                <span className="amt">{sol(r.wagered)} SOL wagered</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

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

function parts(ms: number): [string, string][] {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? [[String(d), "days"], [two(h), "hrs"], [two(m), "min"], [two(sec), "sec"]] : [[two(h), "hrs"], [two(m), "min"], [two(sec), "sec"]];
}

const Crown = () => (
  <svg className="rw-crown" width="30" height="22" viewBox="0 0 30 22" aria-hidden><path fill="currentColor" d="M2 6l6 5 7-9 7 9 6-5-3 14H5z" /><circle cx="15" cy="2.500" r="1.800" fill="currentColor" /></svg>
);
const Cup = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4m-4 2h8" /></svg>
);

export function RewardsPage() {
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [nowMs, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState<"race" | "level" | "affiliate">("race");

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
      <div className="rw-tabs" role="tablist" aria-label="Rewards">
        {([["race", "Wager race"], ["level", "Level & rakeback"], ["affiliate", "Affiliate"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab !== "race" && <Perks tab={tab} />}
      {tab === "race" && <>
      <header className="rw-head panel">
        <span className="rw-cup"><Cup /></span>
        <div className="rw-ht">
          <h1>Wager race <i className="rw-live"><u />{notStarted ? "Soon" : "Live"}</i></h1>
          <p>The top 3 players by total wagered this {period} win. Jackpot, Blackjack, Coinflip and Rock Paper Scissors all count.</p>
        </div>
        <div className="rw-timer">
          <span>{notStarted ? "Starts in" : "Ends in"}</span>
          <div className="rw-clock">
            {parts((notStarted ? view.periodStart : view.periodEnd) - nowMs).map(([v, l]) => (
              <div key={l}><b>{v}</b><small>{l}</small></div>
            ))}
          </div>
        </div>
      </header>

      <div className="rw-podium">
        {[1, 0, 2].map((i) => {
          const e = podium[i];
          return (
            <div key={i} className={`rw-place p${i + 1} panel`} style={{ ["--d" as string]: `${[.25, 0, .5][i]}s` }}>
              {i === 0 && e && <Crown />}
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
            {view.leaders.map((e, idx) => (
              <li key={e.pid} className={e.rank <= 3 ? "top" : ""} style={{ ["--i" as string]: idx }}>
                <i className="rw-fill" style={{ width: `${Math.max(4, (e.wagered / Math.max(1, view.leaders[0].wagered)) * 100)}%` }} />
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
      </>}
    </div>
  );
}

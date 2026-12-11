"use client";

import { useEffect, useState } from "react";
import { FraudPanel, GamesPanel, TransactionsPanel, UsersPanel } from "@/components/AdminTools";

type PayoutIssue = {
  id: number;
  payout: number;
  status: string;
  sig: string | null;
  winner: string | null;
  winnerPid: string | null;
  settledAt: number | null;
  error: string | null;
};

type Stats = {
  fees: number;
  rounds: number;
  volume: number;
  maintenance: boolean;
  bans: { pid: string; reason: string; at: number }[];
  payouts: PayoutIssue[];
  problems: { game: string; label: string; player: string; lamports: number; status: string; error: string | null }[];
  chatMutes: { pid: string; name: string; minsLeft: number; reason: string }[];
  chatBans: { pid: string; name: string; reason: string }[];
  pin: { name: string; text: string } | null;
  houseLamports: number | null;
  houseAddress: string | null;
  rewards: { prizes: [string, string, string]; days: number; startAt: number };
  growth: {
    settings: { levels: { name: string; minSol: number; rakebackBps: number }[]; rakebackEnabled: boolean; affiliateEnabled: boolean; affiliateBps: number };
    grants: { pid: string; name: string; level: number; levelName: string }[];
    rakebackPaid: number; affiliatePaid: number; referred: number;
    topReferrers: { pid: string; name: string; n: number; earned: number }[];
  };
  forceWin: { enabled: boolean; pid: string | null; bettors: { pid: string; name: string }[] };
};

const L = 1e9;

export default function AdminPage() {
  const [key, setKey] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [banPid, setBanPid] = useState("");
  const [banReason, setBanReason] = useState("");
  const [chatPid, setChatPid] = useState("");
  const [chatMins, setChatMins] = useState(10);
  const [rw, setRw] = useState<{ prizes: [string, string, string]; days: string; start: string } | null>(null);
  const [rwSaved, setRwSaved] = useState(false);
  const [gr, setGr] = useState<{ levels: string; rb: boolean; af: boolean; afPct: string } | null>(null);
  const [grSaved, setGrSaved] = useState(false);
  const [refPid, setRefPid] = useState("");
  const [refBy, setRefBy] = useState("");
  const [lvPid, setLvPid] = useState("");
  const [lvNum, setLvNum] = useState("1");
  const [tab, setTab] = useState<"overview" | "users" | "games" | "transactions" | "fraud" | "payouts" | "players" | "growth" | "rewards">("overview");

  async function load(k = key) {
    setErr(null);
    const res = await fetch("/api/admin", { headers: { "x-admin-key": k } });
    const data = await res.json();
    if (!res.ok) return setErr(data.error ?? "Failed");
    setStats(data);
    if (data.growth) {
      const g = data.growth.settings;
      setGr({
        levels: g.levels.map((l: { name: string; minSol: number; rakebackBps: number }) => `${l.name}, ${l.minSol}, ${l.rakebackBps / 100}`).join("\n"),
        rb: g.rakebackEnabled, af: g.affiliateEnabled, afPct: String(g.affiliateBps / 100),
      });
    }
    if (data.rewards) {
      const d = new Date(data.rewards.startAt);
      const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
      setRw({ prizes: data.rewards.prizes, days: String(data.rewards.days), start: local });
    }
  }

  async function act(body: Record<string, unknown>) {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": key },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.error ?? "Failed");
    await load();
  }

  useEffect(() => {
    const saved = sessionStorage.getItem("solzino-admin");
    if (saved) {
      setKey(saved);
      void load(saved);
    }
  }, []);

  if (!stats) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0518", color: "#f4f1ff", display: "grid", placeItems: "center" }}>
        <form onSubmit={(e) => { e.preventDefault(); sessionStorage.setItem("solzino-admin", key); void load(); }} style={{ display: "flex", flexDirection: "column", gap: 12, width: 280 }}>
          <h2>Admin</h2>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Admin key" style={{ padding: 12, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
          <button type="submit" style={{ padding: 12, borderRadius: 8, background: "#7c5cff", color: "#fff", border: 0, fontWeight: 700 }}>Enter</button>
          {err && <p style={{ color: "#ff6b6b" }}>{err}</p>}
        </form>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0a0518", color: "#f4f1ff", padding: 32, fontFamily: "system-ui" }}>
      <h1>Solzino Admin</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, margin: "24px 0" }}>
        <Stat label="House fees" value={`${(stats.fees / L).toFixed(3)} SOL`} />
        <Stat label="Settled rounds" value={String(stats.rounds)} />
        <Stat label="Total volume" value={`${(stats.volume / L).toFixed(3)} SOL`} />
        <Stat label="Maintenance" value={stats.maintenance ? "ON" : "OFF"} />
        <Stat label="Payout problems" value={String(stats.problems.length)} /><Stat label="Failed payouts" value={String(stats.problems.filter((p) => p.status === "failed").length)} />
        <Stat label="House wallet" value={stats.houseLamports == null ? "unknown" : `${(stats.houseLamports / L).toFixed(4)} SOL`} />
      </div>

      <div className="adm-tabs" style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 0 24px", padding: 5, borderRadius: 14, background: "#140a28", border: "1px solid #2a1a50", width: "fit-content", maxWidth: "100%" }}>
        {([["overview", "Overview"], ["users", "User management"], ["games", "Game monitoring"], ["transactions", "Transactions"], ["fraud", "Fraud & abuse"], ["payouts", "Payouts"], ["players", "Players & chat"], ["growth", "Levels & affiliate"], ["rewards", "Wager race"]] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} style={{ padding: "9px 16px", borderRadius: 10, border: 0, fontWeight: 700, fontSize: 14, cursor: "pointer", color: tab === id ? "#fff" : "#9a92ba", background: tab === id ? "linear-gradient(180deg,#8f72ff,#5f3de8)" : "transparent" }}>
            {label}{id === "payouts" && stats.problems.length > 0 ? ` (${stats.problems.length})` : ""}
          </button>
        ))}
      </div>

      {tab === "users" && <UsersPanel adminKey={key} act={act} />}
      {tab === "games" && <GamesPanel adminKey={key} />}
      {tab === "transactions" && <TransactionsPanel adminKey={key} />}
      {tab === "fraud" && <FraudPanel adminKey={key} act={act} />}

      {tab === "rewards" && rw && (
        <section style={{ marginBottom: 32 }}>
          <h2>Rewards (wager race)</h2>
          <p style={{ color: "#9a92ba" }}>Top 3 by total wagered in each period win these prizes. Periods repeat back to back from the start time. Prizes are shown on the Rewards page; you pay them out yourself.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRwSaved(false);
              await act({ action: "rewards", prizes: rw.prizes, days: Number(rw.days), startAt: new Date(rw.start).getTime() });
              setRwSaved(true);
            }}
            style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginTop: 12 }}
          >
            {(["1st prize", "2nd prize", "3rd prize"] as const).map((label, i) => (
              <label key={label} style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a92ba" }}>
                {label}
                <input value={rw.prizes[i]} onChange={(e) => { const prizes = [...rw.prizes] as [string, string, string]; prizes[i] = e.target.value; setRw({ ...rw, prizes }); }} placeholder="e.g. 1 SOL" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff", width: 140 }} />
              </label>
            ))}
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a92ba" }}>
              Period length (days)
              <input type="number" min="0.05" step="any" value={rw.days} onChange={(e) => setRw({ ...rw, days: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff", width: 120 }} />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a92ba" }}>
              Start time (your local time)
              <input type="datetime-local" value={rw.start} onChange={(e) => setRw({ ...rw, start: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
            </label>
            <button type="submit" style={{ padding: "10px 16px", borderRadius: 8, background: "#7c5cff", color: "#fff", border: 0, fontWeight: 700 }}>Save</button>
            <button type="button" onClick={() => { if (confirm("Start a new period now? The current leaderboard resets.")) void act({ action: "rewards-restart" }); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#2a2150", color: "#fff", border: "1px solid #444", fontWeight: 700 }}>Restart period now</button>
            {rwSaved && <span style={{ color: "#3fe0a0" }}>Saved</span>}
          </form>
        </section>
      )}

      {tab === "growth" && gr && (
        <section style={{ marginBottom: 32 }}>
          <h2>Levels, rakeback and affiliate</h2>
          <p style={{ color: "#9a92ba" }}>
            Level comes from lifetime wager and shows next to chat names. Rakeback pays a share of the house fee a player contributed, at their level's rate.
            Affiliate pays the referrer a share of the house fee from players who joined through their link. Both are claimed by players into their game balance.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, margin: "16px 0" }}>
            <Stat label="Rakeback paid" value={`${(stats.growth.rakebackPaid / L).toFixed(4)} SOL`} />
            <Stat label="Affiliate paid" value={`${(stats.growth.affiliatePaid / L).toFixed(4)} SOL`} />
            <Stat label="Referred players" value={String(stats.growth.referred)} />
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setGrSaved(false);
              const levels = gr.levels.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
                const [name, min, rb] = line.split(",").map((x) => x.trim());
                return { name, minSol: Number(min), rakebackBps: Math.round(Number(rb) * 100) };
              });
              await act({ action: "growth", levels, rakebackEnabled: gr.rb, affiliateEnabled: gr.af, affiliateBps: Math.round(Number(gr.afPct) * 100) });
              setGrSaved(true);
            }}
            style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 520 }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a92ba" }}>
              Levels, one per line: name, wager needed in SOL, rakeback % (first level must be 0 SOL)
              <textarea value={gr.levels} rows={7} onChange={(e) => setGr({ ...gr, levels: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff", fontFamily: "monospace" }} />
            </label>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={gr.rb} onChange={(e) => setGr({ ...gr, rb: e.target.checked })} /> Rakeback on</label>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={gr.af} onChange={(e) => setGr({ ...gr, af: e.target.checked })} /> Affiliate program on</label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "#9a92ba" }}>
              Affiliate share of the house fee (%)
              <input type="number" min="0" max="100" step="any" value={gr.afPct} onChange={(e) => setGr({ ...gr, afPct: e.target.value })} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff", width: 140 }} />
            </label>
            <div><button type="submit" style={{ padding: "10px 16px", borderRadius: 8, background: "#7c5cff", color: "#fff", border: 0, fontWeight: 700 }}>Save</button>{grSaved && <span style={{ color: "#3fe0a0", marginLeft: 10 }}>Saved</span>}</div>
          </form>
          <h3 style={{ marginTop: 20 }}>Top referrers</h3>
          {stats.growth.topReferrers.length === 0 ? <p style={{ color: "#9a92ba" }}>No referrals yet.</p> : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {stats.growth.topReferrers.map((t) => (
                <li key={t.pid} style={{ padding: "8px 0", borderBottom: "1px solid #222" }}>{t.name} ({t.pid}) · {t.n} referred · {(t.earned / L).toFixed(4)} SOL earned</li>
              ))}
            </ul>
          )}
          <h3 style={{ marginTop: 20 }}>Set or clear a player's referrer</h3>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={refPid} onChange={(e) => setRefPid(e.target.value)} placeholder="Username" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
            <input value={refBy} onChange={(e) => setRefBy(e.target.value)} placeholder="Referrer username (empty to clear)" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
            <button type="button" onClick={() => { void act({ action: "set-referrer", pid: refPid, ref: refBy }); setRefPid(""); setRefBy(""); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#3a2a5a", color: "#fff", border: 0, fontWeight: 700 }}>Apply</button>
          </div>
        </section>
      )}

      {tab === "payouts" && <section style={{ marginBottom: 32 }}>
        <h2>Payouts</h2>
        <p style={{ color: "#9a92ba" }}>
          Rounds whose prize has not been sent. A failed payout stays here and retries on its own.
          {stats.houseAddress ? ` House: ${stats.houseAddress}` : ""}
        </p>
        {stats.payouts.length === 0 ? <p style={{ color: "#9a92ba" }}>No payout problems.</p> : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {stats.payouts.map((p) => (
              <li key={p.id} style={{ padding: "12px 0", borderBottom: "1px solid #222" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <strong>Round {p.id} · {(p.payout / L).toFixed(4)} SOL · {p.status}</strong>
                  <button type="button" onClick={() => act({ action: "retry-payout", roundId: p.id })} style={{ padding: "8px 12px", borderRadius: 8, background: "#2a2150", color: "#fff", border: "1px solid #444", fontWeight: 700 }}>Retry</button>
                </div>
                <div style={{ color: "#c8c0e0", marginTop: 4 }}>{p.winner ?? "unknown"} ({p.winnerPid ?? "no pid"})</div>
                {p.error && <div style={{ color: "#ffb4b4", marginTop: 4 }}>{p.error}</div>}
                {p.sig && <div style={{ color: "#9a92ba", marginTop: 4, wordBreak: "break-all" }}>sig {p.sig}</div>}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {tab === "payouts" && <section style={{ marginBottom: 32 }}>
        <h2>All games: payouts not delivered</h2>
        <p style={{ color: "#9a92ba" }}>Jackpot, Blackjack, Coinflip and Rock Paper Scissors. Failed ones retry on their own every few seconds.</p>
        {stats.problems.length === 0 ? <p style={{ color: "#9a92ba" }}>Nothing stuck.</p> : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {stats.problems.map((p, i) => (
              <li key={i} style={{ padding: "8px 0", borderBottom: "1px solid #222", color: p.status === "failed" ? "#ffb4b4" : "#c8c0e0" }}>
                {p.label} · {p.player} · {(p.lamports / L).toFixed(4)} SOL · <strong>{p.status}</strong>{p.error ? ` · ${p.error}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {tab === "players" && (
        <section style={{ marginBottom: 32 }}>
          <h2>Give a level</h2>
          <p style={{ color: "#9a92ba" }}>
            Set a player's level by hand. They keep whichever is higher, the one you give or the one they earn by wagering, and rakeback follows it.
            Type their username (a player id works too). Choose "Remove" to take your grant away again.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            <input value={lvPid} onChange={(e) => setLvPid(e.target.value)} placeholder="Username" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
            <select value={lvNum} onChange={(e) => setLvNum(e.target.value)} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }}>
              <option value="0">Remove my grant</option>
              {stats.growth.settings.levels.map((l, i) => <option key={l.name} value={i + 1}>Level {i + 1} · {l.name}</option>)}
            </select>
            <button type="button" onClick={() => { void act({ action: "set-level", pid: lvPid, level: Number(lvNum) }); setLvPid(""); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#7c5cff", color: "#fff", border: 0, fontWeight: 700 }}>Apply</button>
          </div>
          {stats.growth.grants.length === 0 ? <p style={{ color: "#9a92ba" }}>No levels given by hand.</p> : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {stats.growth.grants.map((g) => (
                <li key={g.pid} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #222" }}>
                  <span>{g.name} ({g.pid}) · Level {g.level} {g.levelName}</span>
                  <button type="button" onClick={() => act({ action: "set-level", pid: g.pid, level: 0 })} style={{ background: "none", border: 0, color: "#a995ff", cursor: "pointer" }}>Remove</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "players" && <section style={{ marginBottom: 32 }}>
        <h2>Chat moderation</h2>
        <p style={{ color: "#9a92ba" }}>
          The Owner account can also do this from the chat itself (the ⋯ on each message). Pinned: {stats.pin ? `${stats.pin.name}: ${stats.pin.text}` : "nothing"}
          {stats.pin && <button type="button" onClick={() => act({ action: "chat-unpin" })} style={{ marginLeft: 10, background: "none", border: 0, color: "#a995ff", cursor: "pointer" }}>Unpin</button>}
        </p>
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          <input value={chatPid} onChange={(e) => setChatPid(e.target.value)} placeholder="Username" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
          <select value={chatMins} onChange={(e) => setChatMins(Number(e.target.value))} style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }}>
            <option value={10}>10 minutes</option><option value={60}>1 hour</option><option value={1440}>24 hours</option><option value={10080}>7 days</option>
          </select>
          <button type="button" onClick={() => { void act({ action: "chat-mute", pid: chatPid, minutes: chatMins }); setChatPid(""); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#3a2a5a", color: "#fff", border: 0, fontWeight: 700 }}>Mute</button>
          <button type="button" onClick={() => { void act({ action: "chat-ban", pid: chatPid }); setChatPid(""); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#5a2a2a", color: "#fff", border: 0, fontWeight: 700 }}>Ban from chat</button>
        </div>
        {stats.chatMutes.length === 0 && stats.chatBans.length === 0 ? <p style={{ color: "#9a92ba" }}>Nobody is muted or banned from chat.</p> : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {stats.chatMutes.map((m) => (
              <li key={`m${m.pid}`} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #222" }}>
                <span>Muted · {m.name} ({m.pid}) · {m.minsLeft} min left</span>
                <button type="button" onClick={() => act({ action: "chat-unmute", pid: m.pid })} style={{ background: "none", border: 0, color: "#a995ff", cursor: "pointer" }}>Unmute</button>
              </li>
            ))}
            {stats.chatBans.map((b) => (
              <li key={`b${b.pid}`} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #222" }}>
                <span>Chat ban · {b.name} ({b.pid})</span>
                <button type="button" onClick={() => act({ action: "chat-unban", pid: b.pid })} style={{ background: "none", border: 0, color: "#a995ff", cursor: "pointer" }}>Unban</button>
              </li>
            ))}
          </ul>
        )}
      </section>}

      {tab === "overview" && <section style={{ marginBottom: 32 }}>
        <h2>Maintenance</h2>
        <p style={{ color: "#9a92ba" }}>When on, betting, joining Blackjack, Coinflip or Rock Paper Scissors, and tips are paused for everyone, and a banner shows on the site. Games already in progress finish and pay out.</p>
        <button type="button" onClick={() => act({ action: "maintenance", on: !stats.maintenance })} style={{ padding: "10px 18px", borderRadius: 10, background: stats.maintenance ? "#3a1a1a" : "#1a3a2a", color: "#fff", border: "1px solid #444", fontWeight: 700 }}>
          {stats.maintenance ? "Turn off" : "Turn on"}
        </button>
      </section>}

      {tab === "overview" && stats.forceWin.enabled && (
        <section style={{ marginBottom: 32 }}>
          <h2>Force next jackpot winner</h2>
          <p style={{ color: "#9a92ba" }}>Pick a player in the current round; they win it instead of the drawn ticket, then this resets. Their fairness proof will not verify.</p>
          <p style={{ color: "#9a92ba" }}>Currently forced: {stats.forceWin.pid ?? "none"}</p>
          <select value={stats.forceWin.pid ?? ""} onChange={(ev) => act({ action: "force-win", pid: ev.target.value })} style={{ padding: 10, borderRadius: 8, background: "#111", color: "#fff", border: "1px solid #444" }}>
            <option value="">Off (normal draw)</option>
            {stats.forceWin.bettors.map((b) => <option key={b.pid} value={b.pid}>{b.name} ({b.pid})</option>)}
          </select>
        </section>
      )}

      {tab === "players" && <section>
        <h2>Bans</h2>
        <p style={{ color: "#9a92ba" }}>Banned users cannot bet. Outcomes stay fair — no force win/lose.</p>
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <input value={banPid} onChange={(e) => setBanPid(e.target.value)} placeholder="Username" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
          <input value={banReason} onChange={(e) => setBanReason(e.target.value)} placeholder="Reason" style={{ padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" }} />
          <button type="button" onClick={() => { void act({ action: "ban", pid: banPid, reason: banReason }); setBanPid(""); setBanReason(""); }} style={{ padding: "10px 16px", borderRadius: 8, background: "#5a2a2a", color: "#fff", border: 0, fontWeight: 700 }}>Ban</button>
        </div>
        {stats.bans.length === 0 ? <p style={{ color: "#9a92ba" }}>No bans.</p> : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {stats.bans.map((b) => (
              <li key={b.pid} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #222" }}>
                <span>{b.pid} — {b.reason || "no reason"}</span>
                <button type="button" onClick={() => act({ action: "unban", pid: b.pid })} style={{ background: "none", border: 0, color: "#a995ff", cursor: "pointer" }}>Unban</button>
              </li>
            ))}
          </ul>
        )}
      </section>}
      {err && <p style={{ color: "#ff6b6b", marginTop: 16 }}>{err}</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "#140a28", border: "1px solid #2a1a50", borderRadius: 14, padding: 16 }}>
      <div style={{ color: "#9a92ba", fontSize: 13 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800 }}>{value}</div>
    </div>
  );
}

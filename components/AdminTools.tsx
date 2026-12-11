"use client";

import { useCallback, useEffect, useState } from "react";

const L = 1e9;
const sol = (n: number, d = 4) => `${n < 0 ? "\u2212" : ""}${(Math.abs(n) / L).toFixed(d)} SOL`;
const when = (t: number | null) => (t ? new Date(t).toLocaleString() : "never");
const field = { padding: 10, borderRadius: 8, border: "1px solid #333", background: "#1a1035", color: "#fff" } as const;
const row = { padding: "10px 0", borderBottom: "1px solid #222" } as const;
const muted = { color: "#9a92ba" } as const;
const btn = (bg: string) => ({ padding: "8px 14px", borderRadius: 8, background: bg, color: "#fff", border: 0, fontWeight: 700, cursor: "pointer" }) as const;

type User = { pid: string; name: string; joined: number; wagered: number; bets: number; lastBet: number | null; net: number; won: number; played: number; banned: boolean; chatLimited: boolean };
type Games = { perGame: { game: string; matches24h: number; volume24h: number; fees24h: number; live: number; waiting: number }[]; recent: { game: string; id: number; status: string; stake: number; a: string; b: string | null; winner: string | null; payout: number | null; at: number }[] };
type Txs = { kinds: { kind: string; n: number; sum: number }[]; rows: { id: number; player: string; pid: string | null; kind: string; lamports: number; ref: string; at: number }[]; withdrawals: { id: number; name: string | null; lamports: number; status: string; sig: string | null; at: number }[]; entries24h: number; moved24h: number };
type Flag = { level: "high" | "medium" | "low"; type: string; detail: string; pids: string[]; anyBanned: boolean };

function useView<T>(adminKey: string, query: string, every = 0) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const res = await fetch(`/api/admin?${query}`, { headers: { "x-admin-key": adminKey } });
    const j = await res.json();
    if (!res.ok) return setErr(j.error ?? "Failed");
    setErr(null); setData(j);
  }, [adminKey, query]);
  useEffect(() => {
    void load();
    if (!every) return;
    const t = setInterval(() => void load(), every);
    return () => clearInterval(t);
  }, [load, every]);
  return { data, err, load };
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ background: "#140a28", border: "1px solid #2a1a50", borderRadius: 14, padding: 14 }}>
      <div style={{ ...muted, fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 19, fontWeight: 800 }}>{value}</div>
    </div>
  );
}

export function UsersPanel({ adminKey, act }: { adminKey: string; act: (b: Record<string, unknown>) => Promise<void> }) {
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const { data, err, load } = useView<{ users: User[] }>(adminKey, `view=users&q=${encodeURIComponent(applied)}`);
  return (
    <section style={{ marginBottom: 32 }}>
      <h2>User management</h2>
      <p style={muted}>Find a player, see what they wagered and won, then ban, unban, or mute them in chat.</p>
      <form onSubmit={(e) => { e.preventDefault(); setApplied(q); }} style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by username or player id" style={{ ...field, width: 320, maxWidth: "100%" }} />
        <button type="submit" style={btn("#7c5cff")}>Search</button>
      </form>
      {err && <p style={{ color: "#ff6b6b" }}>{err}</p>}
      {data && data.users.length === 0 && <p style={muted}>No players found.</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {data?.users.map((u) => (
          <li key={u.pid} style={{ ...row, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div>
              <strong>{u.name}</strong> <span style={muted}>({u.pid})</span>
              {u.banned && <span style={{ color: "#ff8a8a", marginLeft: 8 }}>BANNED</span>}
              {u.chatLimited && <span style={{ color: "#f0c060", marginLeft: 8 }}>chat limited</span>}
              <div style={{ ...muted, fontSize: 13, marginTop: 3 }}>
                Joined {when(u.joined)} · Last bet {when(u.lastBet)} · {u.bets} bets · wagered {sol(u.wagered)} · won {u.won} of {u.played} games ·{" "}
                <span style={{ color: u.net >= 0 ? "#3fe0a0" : "#ff8a8a" }}>net {sol(u.net)}</span>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {u.banned
                ? <button type="button" style={btn("#2a3a5a")} onClick={async () => { await act({ action: "unban", pid: u.pid }); void load(); }}>Unban</button>
                : <button type="button" style={btn("#5a2a2a")} onClick={async () => { const reason = prompt(`Ban ${u.name}? Reason:`); if (reason == null) return; await act({ action: "ban", pid: u.pid, reason }); void load(); }}>Ban</button>}
              <button type="button" style={btn("#3a2a5a")} onClick={async () => { await act({ action: "chat-mute", pid: u.pid, minutes: 60 }); void load(); }}>Mute 1h</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GamesPanel({ adminKey }: { adminKey: string }) {
  const { data, err } = useView<Games>(adminKey, "view=games", 5000);
  return (
    <section style={{ marginBottom: 32 }}>
      <h2>Game monitoring</h2>
      <p style={muted}>Last 24 hours per game, and the latest matches. Refreshes every 5 seconds.</p>
      {err && <p style={{ color: "#ff6b6b" }}>{err}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, margin: "14px 0" }}>
        {data?.perGame.map((g) => (
          <div key={g.game} style={{ background: "#140a28", border: "1px solid #2a1a50", borderRadius: 14, padding: 14 }}>
            <strong>{g.game}</strong>
            <div style={{ ...muted, fontSize: 13, marginTop: 6, lineHeight: 1.6 }}>
              {g.matches24h} games · volume {sol(g.volume24h, 3)}<br />house fees {sol(g.fees24h, 4)}
              {(g.live > 0 || g.waiting > 0) && <><br /><span style={{ color: "#3fe0a0" }}>{g.live} live · {g.waiting} waiting</span></>}
            </div>
          </div>
        ))}
      </div>
      <h3>Latest matches</h3>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {data?.recent.map((m) => (
          <li key={`${m.game}${m.id}`} style={row}>
            <strong>{m.game} #{m.id}</strong> · {m.a}{m.b ? ` vs ${m.b}` : ""} · stake {sol(m.stake, 3)} · <span style={{ color: m.status === "playing" ? "#3fe0a0" : "#c8c0e0" }}>{m.status}</span>
            {m.winner ? ` · winner ${m.winner}${m.payout ? ` (${sol(m.payout)})` : ""}` : ""}
            <span style={{ ...muted, marginLeft: 8, fontSize: 12 }}>{when(m.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TransactionsPanel({ adminKey }: { adminKey: string }) {
  const [kind, setKind] = useState("");
  const { data, err } = useView<Txs>(adminKey, `view=transactions&kind=${encodeURIComponent(kind)}`, 10000);
  return (
    <section style={{ marginBottom: 32 }}>
      <h2>Transaction monitoring</h2>
      <p style={muted}>Every balance movement recorded in the ledger, newest first, plus withdrawals.</p>
      {err && <p style={{ color: "#ff6b6b" }}>{err}</p>}
      {data && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, margin: "14px 0" }}>
            <Tile label="Entries in 24h" value={String(data.entries24h)} />
            <Tile label="SOL moved in 24h" value={sol(data.moved24h, 3)} />
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            <button type="button" onClick={() => setKind("")} style={btn(kind === "" ? "#7c5cff" : "#2a2150")}>All</button>
            {data.kinds.map((k) => <button key={k.kind} type="button" onClick={() => setKind(k.kind)} style={btn(kind === k.kind ? "#7c5cff" : "#2a2150")}>{k.kind} ({k.n})</button>)}
          </div>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {data.rows.map((r) => (
              <li key={r.id} style={{ ...row, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <span><strong>{r.player}</strong> <span style={muted}>· {r.kind} · {when(r.at)}</span></span>
                <strong style={{ color: r.lamports >= 0 ? "#3fe0a0" : "#ff8a8a" }}>{r.lamports >= 0 ? "+" : ""}{sol(r.lamports)}</strong>
              </li>
            ))}
          </ul>
          <h3 style={{ marginTop: 20 }}>Withdrawals</h3>
          {data.withdrawals.length === 0 ? <p style={muted}>No withdrawals.</p> : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {data.withdrawals.map((w) => (
                <li key={w.id} style={row}>{w.name ?? "unknown"} · {sol(w.lamports)} · <strong style={{ color: w.status === "sent" ? "#3fe0a0" : "#f0c060" }}>{w.status}</strong> <span style={{ ...muted, fontSize: 12 }}>{when(w.at)}</span></li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

export function FraudPanel({ adminKey, act }: { adminKey: string; act: (b: Record<string, unknown>) => Promise<void> }) {
  const { data, err, load } = useView<{ flags: Flag[] }>(adminKey, "view=fraud", 20000);
  const color = { high: "#ff6b6b", medium: "#f0c060", low: "#9a92ba" } as const;
  return (
    <section style={{ marginBottom: 32 }}>
      <h2>Fraud and abuse detection</h2>
      <p style={muted}>
        Automatic checks: two accounts paying from one wallet, a wallet playing itself, the same pair meeting 5+ times in 3 days, win rates of 80%+ over 12+ games,
        large wagers from brand-new accounts, and cancel spam. A flag is a lead to look into, not proof.
      </p>
      {err && <p style={{ color: "#ff6b6b" }}>{err}</p>}
      {data && data.flags.length === 0 && <p style={{ color: "#3fe0a0" }}>Nothing suspicious found.</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {data?.flags.map((f, i) => (
          <li key={i} style={{ ...row, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <span>
              <strong style={{ color: color[f.level], textTransform: "uppercase", fontSize: 12, marginRight: 8 }}>{f.level}</strong>
              <strong>{f.type}</strong>
              <div style={{ ...muted, marginTop: 3, fontSize: 14 }}>{f.detail}</div>
            </span>
            {f.anyBanned ? <span style={{ color: "#ff8a8a" }}>already banned</span> : (
              <button type="button" style={btn("#5a2a2a")} onClick={async () => { if (!confirm(`Ban ${f.pids.length} player(s) from betting?`)) return; for (const pid of f.pids) await act({ action: "ban", pid, reason: f.type }); void load(); }}>
                Ban {f.pids.length > 1 ? "both" : "player"}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { DuoAvatars, type Duo } from "@/components/DuoAvatars";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BlackjackGame } from "@/components/BlackjackGame";
import { useSolUsd } from "@/hooks/useSolUsd";
import { api } from "@/lib/api-client";
import { payBlackjack } from "@/lib/bj-pay";
import { getSession, setSession, useSession } from "@/lib/session";

type Row = Duo & { id: number; stake: number; players: 1 | 2; status: "waiting" | "playing" | "settled"; mine: boolean };
type Lobby = { minBet: number; maxBet: number; matches: Row[] };
const L = 1_000_000_000;

export const newClientSeed = () => {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

export function CardsIcon({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="bj-ico">
      <defs>
        <linearGradient id="bjc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a58bff" /><stop offset="1" stop-color="#5a38e0" /></linearGradient>
      </defs>
      <g transform="rotate(-14 24 34)"><rect x="8" y="12" width="30" height="42" rx="5" fill="url(#bjc)" stroke="#d6c9ff" strokeOpacity=".7" /></g>
      <g transform="rotate(10 40 34)"><rect x="26" y="8" width="30" height="42" rx="5" fill="#2a1768" stroke="#c9b8ff" strokeOpacity=".8" />
        <path d="M41 20c4 5 8 8 8 12a4.5 4.5 0 0 1-8 2.500A4.500 4.500 0 0 1 33 32c0-4 4-7 8-12z" fill="#e9e1ff" />
        <path d="M39.500 40h3l1 5h-5z" fill="#e9e1ff" /></g>
    </svg>
  );
}

const fmt = (n: number) => (n >= 1 ? n.toFixed(2) : n.toFixed(n < 0.01 ? 3 : 2));

export function BlackjackLobby({ initialOpen = null }: { initialOpen?: number | null }) {
  const session = useSession();
  const usd = useSolUsd();
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(initialOpen);
  const [joining, setJoining] = useState<number | null>(null);
  const [sort, setSort] = useState<"high" | "low" | "new">("high");
  const [filter, setFilter] = useState<"all" | "s" | "m" | "l">("all");

  const load = useCallback(async () => {
    try { setLobby(await api<Lobby>("/api/blackjack")); } catch { /* keep the last list */ }
  }, []);
  useEffect(() => {
    void load();
    const id = window.setInterval(load, 2000);
    return () => window.clearInterval(id);
  }, [load]);

  const available = session.walletSol ?? session.balance;
  const value = Number(amount);
  const usdText = usd != null && value > 0 ? `~$${(value * usd).toFixed(value * usd < 1 ? 2 : 0)}` : "~$0";

  const setAmt = (v: string) => { if (v === "" || /^\d*\.?\d{0,4}$/.test(v)) setAmount(v); };
  const add = (n: number) => setAmt(String(Math.round((value + n) * 1e4) / 1e4));

  async function create() {
    setErr(null);
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    if (!Number.isFinite(value) || value <= 0) return setErr("Enter a bet amount greater than 0.");
    setBusy(true);
    try {
      const out = (await payBlackjack(value, { action: "create", clientSeed: newClientSeed() })) as { id: number };
      setAmount("");
      void load();
      setOpen(out.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create the match.");
    } finally {
      setBusy(false);
      void api<{ me?: { balance: number } | null }>("/api/state").then((s) => s.me && setSession({ balance: s.me.balance / L })).catch(() => {});
    }
  }

  async function join(m: Row) {
    setErr(null);
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    setJoining(m.id);
    try {
      await payBlackjack(m.stake / L, { action: "join", id: m.id, clientSeed: newClientSeed() });
      void load();
      setOpen(m.id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not join the match.");
    } finally {
      setJoining(null);
      void api<{ me?: { balance: number } | null }>("/api/state").then((s) => s.me && setSession({ balance: s.me.balance / L })).catch(() => {});
    }
  }

  const rows = useMemo(() => {
    let r = (lobby?.matches ?? []).filter((m) => {
      const s = m.stake / L;
      return filter === "all" || (filter === "s" ? s < 0.1 : filter === "m" ? s >= 0.1 && s < 1 : s >= 1);
    });
    r = [...r].sort((a, b) => (sort === "new" ? b.id - a.id : sort === "high" ? b.stake - a.stake || b.id - a.id : a.stake - b.stake || b.id - a.id));
    return r;
  }, [lobby, sort, filter]);

  return (
    <>
      <section className="bj-hero panel">
        <div className="bj-brand">
          <CardsIcon />
          <div>
            <h1>BLACKJACK</h1>
            <p>Beat your opponent in Blackjack.</p>
          </div>
        </div>
        <form className="bj-bet" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <label className="bj-lbl" htmlFor="bj-amt">Bet Amount <span>{usdText}</span></label>
          <div className="bj-input">
            <svg className="sol" aria-hidden><use href="#sol" /></svg>
            <input id="bj-amt" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmt(e.target.value)} />
            <select aria-label="Currency" defaultValue="SOL"><option>SOL</option></select>
          </div>
        </form>
        <div className="bj-quick">
          <button type="button" onClick={() => add(0.1)}>+0.1</button>
          <button type="button" onClick={() => add(1)}>+1</button>
        </div>
        <div className="bj-create">
          <p className="bj-avail">Available: <svg className="sol" aria-hidden><use href="#sol" /></svg> <b>{available == null ? "—" : available.toFixed(5)}</b></p>
          <button type="button" className="bj-btn primary" disabled={busy} onClick={() => void create()}>
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M6 4l14 8-14 8z" /></svg>
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </section>
      {err && <p className="bj-err" role="alert">{err}</p>}

      <section className="bj-list panel">
        <header>
          <h2>ALL GAMES <b>{rows.length}</b></h2>
          <span className="bj-pill"><svg className="sol" aria-hidden><use href="#sol" /></svg> Payouts are settled in SOL</span>
          <div className="bj-sort">
            <label>Sort By
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="high">High to Low</option><option value="low">Low to High</option><option value="new">Newest</option>
              </select>
            </label>
            <label>Amount
              <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">All</option><option value="s">Under 0.1</option><option value="m">0.1 – 1</option><option value="l">1 and up</option>
              </select>
            </label>
          </div>
        </header>
        {rows.length === 0 && <p className="bj-empty">No matches yet. Create one and wait for an opponent.</p>}
        <ul>
          {rows.map((m) => (
            <li key={m.id} className="bj-row" role="button" tabIndex={0} onClick={() => setOpen(m.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpen(m.id); } }}>
              <DuoAvatars m={m} />
              <div className="bj-rname"><b>Blackjack #{m.id}</b><small>{m.mine ? "Your match" : "Blackjack"}</small></div>
              <span className="bj-stake"><svg className="sol" aria-hidden><use href="#sol" /></svg>{fmt(m.stake / L)}</span>
              <span className="bj-players" aria-label={`${m.players} of 2 players`}>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zm6.500 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3 0-6 1.500-6 4v2h12v-2c0-2.500-3-4-6-4zm6.500.500c-.4 0-.8 0-1.200.1 1.200.9 1.900 2.100 1.900 3.400v2h5v-1.500c0-2.300-2.500-4-5.700-4z" /></svg>
                {m.players} / 2
              </span>
              <span className={`bj-status ${m.status}`}>
                <i />{m.status === "waiting" ? "Waiting…" : m.status === "playing" ? "In Game" : "Finished"}
              </span>
              {m.status === "waiting" && !m.mine ? (
                <button type="button" className="bj-join" disabled={joining != null} onClick={(e) => { e.stopPropagation(); void join(m); }}>
                  {joining === m.id ? "Joining…" : <>Join<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 4l-1.400 1.400L16.200 11H4v2h12.200l-5.600 5.600L12 20l8-8z" /></svg></>}
                </button>
              ) : m.mine && m.status === "playing" ? (
                <button type="button" className="bj-join" onClick={() => setOpen(m.id)}>Play</button>
              ) : <span className="bj-join-gap" />}
              <button type="button" className="bj-view" aria-label={`View Blackjack #${m.id}`} onClick={() => setOpen(m.id)}>
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 5C6.500 5 2.700 9 1.500 12c1.200 3 5 7 10.500 7s9.300-4 10.500-7C21.300 9 17.500 5 12 5zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" /></svg>
              </button>
            </li>
          ))}
        </ul>
      </section>
      {open != null && <BlackjackGame id={open} onClose={() => { setOpen(null); void load(); }} />}
    </>
  );
}

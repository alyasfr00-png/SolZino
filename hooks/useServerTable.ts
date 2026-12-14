"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import { getPayBet } from "@/lib/pay-bet";
import { HASH_BEAT_MS, LAND_MS, SPIN_MS, buildSpin, type ChatMessage, type Phase, type Seat, type Win } from "@/lib/game";
import { armedTipCover, getSession, setSession } from "@/lib/session";
import type { PublicBet, ServerState, Spin, WinInfo } from "@/lib/types";

const L = 1e9;

export type OwnerData = {
  payouts: { game: string; label: string; player: string; lamports: number; status: string; error: string | null }[];
  mutes: { pid: string; name: string; minsLeft: number; reason: string }[];
  bans: { pid: string; name: string; reason: string }[];
};

function seatsFrom(bets: PublicBet[], mePid: string | null): Seat[] {
  const map = new Map<string, Seat>();
  for (const b of bets) {
    const cur = map.get(b.pid);
    if (cur) cur.wager += b.lamports / L;
    else map.set(b.pid, { id: b.pid, name: b.name, hue: b.hue, wager: b.lamports / L, you: b.pid === mePid, pfp: b.pfp ?? null });
  }
  return [...map.values()];
}

const toWin = (w: WinInfo | null, mePid: string | null): Win | null =>
  w ? { pid: w.pid, name: w.name, hue: w.hue, you: w.pid === mePid, payout: w.payout / L, fee: w.fee / L, pot: w.pot / L, chance: w.chance, round: w.round, at: w.at, pfp: w.pfp ?? null } : null;

export function useServerTable() {
  const [srv, setSrv] = useState<ServerState | null>(null);
  const [offset, setOffset] = useState(0);
  const [clock, setClock] = useState(0);
  const [rail, setRail] = useState<{ last: Win | null; lucky: Win | null }>({ last: null, lucky: null });
  const [shownProof, setShownProof] = useState<ServerState["proof"]>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [seatOpen, setSeatOpen] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [pendingChat, setPendingChat] = useState<string | null>(null);
  const latest = useRef<{ srv: ServerState | null; offset: number }>({ srv: null, offset: 0 });
  const revealedFor = useRef<number | null>(null);
  const spinStart = useRef<{ id: number; at: number } | null>(null);
  const pendingAt = useRef(0);

  const applyReveal = useCallback((s: ServerState) => {
    const me = s.me?.pid ?? null;
    setRail({ last: toWin(s.lastWin, me), lucky: toWin(s.luckiest, me) });
    setShownProof(s.proof);
    setSession({ balance: s.me ? s.me.balance / L : null });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const s = await api<ServerState>("/api/state");
      latest.current = { srv: s, offset: s.now - Date.now() };
      setSrv(s);
      setOffset(s.now - Date.now());
      setBanner(null);
      setSession({
        pid: s.me?.pid ?? null,
        tipLamports: s.me?.tipBalance ?? 0,
        notices: s.me?.notices ?? [],
        depositCode: s.me?.depositCode ?? null,
        house: s.config.house,
        network: s.config.network,
        devCredit: s.config.devCredit,
        minBet: s.config.minBet / L,
        maxWithdraw: s.config.maxWithdraw / L,
      });
      if (s.round.status !== "settled" || revealedFor.current === s.round.id) applyReveal(s);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Lost connection to the server.");
    }
  }, [applyReveal]);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await refresh();
      if (!stop) timer = setTimeout(loop, 1000);
    };
    void loop();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [refresh]);

  useLayoutEffect(() => {
    let id = 0;
    const tick = () => {
      setClock(Date.now());
      const status = latest.current.srv?.round.status;
      const hot = status === "locked" || status === "settled" || status === "countdown";
      id = window.setTimeout(tick, hot ? 200 : 1000);
    };
    tick();
    return () => window.clearTimeout(id);
  }, []);

  const mePid = srv?.me?.pid ?? null;
  const seats = useMemo(() => (srv ? seatsFrom(srv.round.bets, mePid) : []), [srv, mePid]);
  const status = srv?.round.status;

  // Clock drives the sequence, so a cancelled timer cannot leave the reel stuck on "Block hashed".
  if (status === "settled" && srv && spinStart.current?.id !== srv.round.id) {
    const age = srv.round.settledAt != null ? clock + offset - srv.round.settledAt : 0;
    const late = age > HASH_BEAT_MS + SPIN_MS + LAND_MS + 2_000;
    spinStart.current = { id: srv.round.id, at: late ? clock - (HASH_BEAT_MS + SPIN_MS + 1) : clock };
  }
  const started = spinStart.current;
  const spinElapsed = status === "settled" && started && started.id === srv?.round.id ? clock - started.at : 0;

  let phase: Phase = "betting";
  if (status === "locked") phase = "mining";
  if (status === "settled") {
    if (spinElapsed < HASH_BEAT_MS) phase = "hashed";
    else if (spinElapsed < HASH_BEAT_MS + SPIN_MS + LAND_MS + 800) phase = "drawing";
    else phase = "reveal";
  }

  useEffect(() => {
    if (phase !== "reveal" || !srv || status !== "settled") return;
    if (revealedFor.current === srv.round.id) return;
    revealedFor.current = srv.round.id;
    if (latest.current.srv) applyReveal(latest.current.srv);
  }, [phase, status, srv, applyReveal]);

  const spin: Spin | null = useMemo(() => {
    if (!srv?.result || phase !== "drawing") return null;
    return { seq: buildSpin(seats, srv.result.winnerPid, srv.round.id), seats, winnerId: srv.result.winnerPid, ms: SPIN_MS };
  }, [srv, phase, seats]);

  const endsAt = srv?.round.endsAt ?? null;
  const remainMs = endsAt && clock ? Math.max(0, endsAt - (clock + offset)) : (srv?.config.roundMs ?? 50_000);
  const pot = (srv?.round.total ?? 0) / L;
  const me = seats.find((s) => s.you);

  // Build the visible chat list: system intro + live server messages.
  const messages: ChatMessage[] = useMemo(() => {
    const meId = mePid;
    const live: ChatMessage[] = (srv?.chat ?? []).map((c) => ({
      id: `c${c.id}`,
      kind: "talk" as const,
      name: c.name,
      hue: c.hue,
      text: c.text,
      you: c.pid === meId,
      at: c.at,
      pid: c.pid,
      pfp: c.pfp ?? null,
      role: c.role ?? null,
      level: c.level,
      levelName: c.levelName,
      rowId: c.id,
      replyTo: c.replyTo != null ? String(c.replyTo) : null,
      replyName: c.replyName ?? null,
      replyText: c.replyText ?? null,
    }));
    if (pendingChat && meId) {
      const me = srv?.me;
      const mine = [...(srv?.chat ?? [])].reverse().find((c) => c.pid === meId);
      // Show the real name/level/avatar immediately: live data, else the last known copy from this browser.
      let cached: { name?: string; hue?: number; pfp?: string | null; level?: number; levelName?: string } = {};
      try { cached = JSON.parse(localStorage.getItem(`sz-me-${meId}`) ?? "{}"); } catch { /* ignore */ }
      const who = {
        name: me?.name ?? mine?.name ?? cached.name ?? "Player",
        hue: me?.hue ?? mine?.hue ?? cached.hue ?? 265,
        pfp: me?.pfp ?? mine?.pfp ?? cached.pfp ?? null,
        level: mine?.level ?? cached.level,
        levelName: mine?.levelName ?? cached.levelName,
      };
      if (me?.name || mine) { try { localStorage.setItem(`sz-me-${meId}`, JSON.stringify(who)); } catch { /* ignore */ } }
      live.push({
        level: who.level,
        levelName: who.levelName,
        id: "pending",
        kind: "talk",
        name: who.name,
        hue: who.hue,
        text: pendingChat,
        you: true,
        at: pendingAt.current,
        pid: meId,
        pfp: who.pfp,
        role: me?.isOwner ? "owner" : null,
      });
    }
    return live;
  }, [srv?.chat, srv?.me, mePid, pendingChat]);

  const sendChat = useCallback(async (text: string, replyTo?: number | null) => {
    const clean = text.replace(/\s+/g, " ").trim().slice(0, 180);
    if (!getSession().pid) return void setSeatOpen(true);
    if (!clean) return;
    setChatError(null);
    pendingAt.current = Date.now();
    setPendingChat(clean);
    try {
      await api("/api/chat", { method: "POST", body: replyTo ? { text: clean, replyTo } : { text: clean } });
      await refresh();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setPendingChat(null);
    }
  }, [refresh]);

  const isOwner = Boolean(srv?.me?.isOwner);
  const [ownerData, setOwnerData] = useState<OwnerData | null>(null);
  const loadOwner = useCallback(async () => {
    try { setOwnerData(await api<OwnerData>("/api/owner")); } catch { /* not the owner, or offline */ }
  }, []);
  useEffect(() => {
    if (!isOwner) return;
    const first = window.setTimeout(loadOwner, 0);
    const t = window.setInterval(loadOwner, 20_000);
    return () => { window.clearTimeout(first); window.clearInterval(t); };
  }, [isOwner, loadOwner]);
  const modChat = useCallback(async (body: Record<string, unknown>) => {
    setChatError(null);
    try {
      await api("/api/chat", { method: "POST", body });
      await Promise.all([refresh(), loadOwner()]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Could not do that.");
    }
  }, [refresh, loadOwner]);

  const placeBet = useCallback(async (raw: string) => {
    const sol = Number(raw);
    if (!Number.isFinite(sol) || sol <= 0) return "Enter an amount greater than 0.";
    if (!getSession().pid) {
      setSeatOpen(true);
      return "Sign in to join the jackpot.";
    }
    try {
      const pay = getPayBet();
      const { noticeId } = armedTipCover(Math.round(sol * L));
      if (pay) {
        // Real path: send SOL from Privy wallet, then register the bet with the tx sig.
        await pay(sol);
      } else {
        // Dev fallback only (no Privy wallet registered on client).
        await api("/api/bet", { method: "POST", body: { sol, noticeId } });
      }
      setSession({ armedTip: null });
      await refresh();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Could not place the bet.";
    }
  }, [refresh]);

  return {
    messages, sendChat, chatError, isOwner, ownerData: isOwner ? ownerData : null, modChat, chatPin: srv?.chatPin ?? null, maintenance: Boolean(srv?.maintenance), seated: Boolean(mePid), seatOpen, setSeatOpen,
    round: srv?.round.id ?? 0, phase, remainMs, running: endsAt != null, pot,
    yourWager: me?.wager ?? 0, yourChance: me && pot > 0 ? me.wager / pot : 0,
    seats, spotlight: srv?.result?.winnerPid ?? null, spin, result: srv?.result ?? null, banner,
    lastWin: rail.last, luckiest: rail.lucky, placeBet,
    fair: srv ? { seedHash: srv.round.seedHash, status: srv.round.status, targetSlot: srv.round.targetSlot, proof: shownProof, network: srv.config.network, demoBots: srv.config.demoBots } : null,
  };
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { newClientSeed, CardsIcon } from "@/components/BlackjackLobby";
import { Mark } from "@/components/Mark";
import { Deck, PlayingCard } from "@/components/PlayingCard";
import { api } from "@/lib/api-client";
import { verifyBlackjack, type BlackjackProof, type Card, type Seat } from "@/lib/blackjackFair";
import { getPayBet } from "@/lib/pay-bet";
import { getSession } from "@/lib/session";

type SeatView = {
  pid: string; name: string; hue: number; pfp: string | null; state: "play" | "stand" | "bust" | null;
  cardCount: number; cards: Card[] | null; total: number | null; soft: boolean; natural: boolean; deadline: number | null;
};
type MatchView = {
  id: number; status: "waiting" | "playing" | "settled" | "cancelled"; stake: number; seedHash: string; feeBps: number;
  mySeat: Seat | null; A: SeatView | null; B: SeatView | null; cardsDealt: number;
  winner: "A" | "B" | "push" | null; reason: string | null; fee: number | null; payout: number | null;
  proof: (BlackjackProof & { reason: string | null }) | null; now: number;
};
const L = 1_000_000_000;
const sol = (n: number) => (n / L).toFixed(n / L >= 1 ? 2 : 3).replace(/0+$/, "").replace(/\.$/, ".0");

function Plate({ p, fallback, stake, status, me }: { p: SeatView | null; fallback: string; stake: number; status?: string; me: boolean }) {
  return (
    <div className={`bj-plate${me ? " me" : ""}`}>
      {p ? <Mark name={p.name} hue={p.hue} size={52} src={p.pfp} /> : <span className="bj-ghost" aria-hidden />}
      <div>
        <span className={`bj-tag${me ? " me" : ""}`}>{me ? "YOU" : "OPPONENT"}</span>
        <b>{p?.name ?? fallback}</b>
        <span className="bj-pstake"><svg className="sol" aria-hidden><use href="#sol" /></svg>{sol(stake)}</span>
        {status && <small>{status}</small>}
      </div>
    </div>
  );
}

/** Big, obvious hand total. Hidden for the opponent until the cards are revealed. */
function Total({ p, show }: { p: SeatView | null; show: boolean }) {
  if (!p || p.cardCount === 0) return null;
  const bust = p.state === "bust";
  const label = bust ? "BUST" : p.natural ? "BLACKJACK" : "TOTAL";
  const value = show && p.total != null ? p.total : "?";
  return (
    <div className={`bj-total${bust ? " bust" : ""}${p.natural ? " bj" : ""}${show ? "" : " hidden"}`} aria-label={`Total ${value}`}>
      <b>{value}</b>
      <small>{label}{show && p.soft && !p.natural && !bust ? " · soft" : ""}</small>
    </div>
  );
}

function Hand({ seat, view, faceUp, from }: { seat: SeatView | null; view: MatchView; faceUp: boolean; from: "top" | "bottom" }) {
  const count = seat?.cardCount ?? 0;
  return (
    <div className={`bj-hand ${from}`}>
      {Array.from({ length: count }, (_, i) => {
        const isA = seat === view.A;
        // Opening deal goes A, B, A, B; later hits fly in at once.
        const delay = i < 2 ? (isA ? i * 2 : i * 2 + 1) * 190 : 0;
        return <RevealCard key={i} card={seat?.cards?.[i] ?? null} faceUp={faceUp} delay={delay} from={from} />;
      })}
    </div>
  );
}

/** Lands face-down, then turns over once it arrives. Polling must not restart this, so it keys off mount only. */
function RevealCard({ card, faceUp, delay, from }: { card: Card | null; faceUp: boolean; delay: number; from: "top" | "bottom" }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLanded(true), delay + 650);
    return () => window.clearTimeout(id);
  }, [delay]);
  return <PlayingCard card={card} faceUp={faceUp && landed} delay={delay} from={from} />;
}

export function BlackjackGame({ id, onClose }: { id: number; onClose: () => void }) {
  const [m, setM] = useState<MatchView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(0);
  const [check, setCheck] = useState<{ commitMatches: boolean; handsMatch: boolean } | null>(null);
  const [skew, setSkew] = useState(0);

  const load = useCallback(async () => {
    try {
      const v = await api<MatchView>(`/api/blackjack/match?id=${id}`);
      setSkew(v.now - Date.now());
      setM(v);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load the match.");
    }
  }, [id]);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 900);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => setClock(Date.now()), 500);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.clearInterval(t); window.removeEventListener("keydown", esc); };
  }, [onClose]);

  // Real verification: recompute the shuffle in this browser from the revealed seeds.
  const proof = m?.proof;
  useEffect(() => {
    if (!proof) return setCheck(null);
    let stop = false;
    void verifyBlackjack(proof).then((r) => { if (!stop) setCheck(r); });
    return () => { stop = true; };
  }, [proof]);

  async function move(mv: "hit" | "stand") {
    setBusy(true); setErr(null);
    try {
      setM(await api<MatchView>("/api/blackjack/match", { method: "POST", body: { id, move: mv } }));
    } catch (e) { setErr(e instanceof Error ? e.message : "Move failed."); } finally { setBusy(false); }
  }

  async function join() {
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    if (!m) return;
    setBusy(true); setErr(null);
    try {
      const target = { path: "/api/blackjack", body: { action: "join", id, clientSeed: newClientSeed() } };
      const pay = getPayBet();
      if (pay) await pay(m.stake / L, target);
      else await api("/api/blackjack", { method: "POST", body: { ...target.body, sol: m.stake / L } });
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not join."); } finally { setBusy(false); }
  }

  async function cancel() {
    setBusy(true); setErr(null);
    try { await api("/api/blackjack", { method: "POST", body: { action: "cancel", id } }); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not cancel."); setBusy(false); }
  }

  const mine = m?.mySeat ?? null;
  const youSeat: Seat = mine ?? "A";
  const oppSeat: Seat = youSeat === "A" ? "B" : "A";
  const you = m ? (youSeat === "A" ? m.A : m.B) : null;
  const opp = m ? (oppSeat === "A" ? m.A : m.B) : null;
  const over = m?.status === "settled";
  const playing = m?.status === "playing";
  const myTurn = playing && you?.state === "play" && mine != null;
  const secs = you?.deadline && clock ? Math.max(0, Math.ceil((you.deadline - (clock + skew)) / 1000)) : null;

  let pill = "Loading…";
  if (m) {
    if (m.status === "waiting") pill = "Waiting for opponent…";
    else if (m.status === "cancelled") pill = "Match cancelled";
    else if (over) pill = m.reason ?? "Match over";
    else if (mine && you?.state !== "play") pill = "Waiting for opponent to finish…";
    else if (mine) pill = secs != null ? `Your move · ${secs}s` : "Your move";
    else pill = "Match in progress";
  }
  const outcome = !m || !over ? null : m.winner === "push" ? "push" : m.winner === mine ? "win" : mine ? "lose" : "done";
  const winnerName = m?.winner === "A" ? m.A?.name : m?.winner === "B" ? m.B?.name : null;

  const stateText = (s: SeatView | null) => (s?.state === "bust" ? "Bust" : s?.state === "stand" ? "Standing" : undefined);

  return (
    <div className="bj-modal" role="dialog" aria-modal="true" aria-label={`Blackjack #${id}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bj-game panel">
        <header className="bj-gh">
          <CardsIcon size={42} />
          <h2>Blackjack <span>#{id}</span></h2>
          <span className="bj-pot">Pot <svg className="sol" aria-hidden><use href="#sol" /></svg> {m ? sol(m.stake * 2) : "—"}</span>
          <button type="button" className="bj-x" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className={`bj-status-pill${over ? ` ${outcome}` : ""}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          {pill}
        </div>

        {m && (
          <div className="bj-table">
            <div className="bj-seat top">
              <Plate p={opp} fallback="Waiting for opponent" stake={m.stake} status={stateText(opp)} me={false} />
              {opp ? <Hand seat={opp} view={m} faceUp={over} from="top" /> : (
                <div className="bj-hand top"><div className="bj-slot" /><div className="bj-slot" /></div>
              )}
              <Total p={opp} show={!!over} />
            </div>
            {over ? (
              <div className={`bj-result ${outcome}`}>
                <b>{outcome === "win" ? "You win" : outcome === "lose" ? "You lose" : outcome === "push" ? "Push" : `${winnerName ?? "Nobody"} wins`}</b>
                <span>
                  {outcome === "push" ? "Tie. Both stakes are refunded." : outcome === "win" ? `+${sol(m.payout ?? 0)} SOL` : outcome === "lose" ? `-${sol(m.stake)} SOL` : `${sol(m.payout ?? 0)} SOL`}
                  {m.reason && outcome !== "push" ? ` · ${m.reason}` : ""}
                </span>
              </div>
            ) : (
              <div className="bj-vs" aria-hidden>VS</div>
            )}
            <div className="bj-seat bottom">
              <Plate p={you} fallback="You" stake={m.stake} status={stateText(you)} me />
              {you ? <Hand seat={you} view={m} faceUp from="bottom" /> : (
                <div className="bj-hand bottom"><div className="bj-slot" /><div className="bj-slot" /></div>
              )}
              <Total p={you} show />
            </div>
            <Deck left={52 - m.cardsDealt} />
          </div>
        )}

        <div className="bj-actions">
          {m?.status === "waiting" && !mine && (
            <button type="button" className="bj-btn primary wide" disabled={busy} onClick={() => void join()}>{busy ? "Joining…" : `Join for ${sol(m.stake)} SOL`}</button>
          )}
          {m?.status === "waiting" && mine && (
            <button type="button" className="bj-btn ghost wide" disabled={busy} onClick={() => void cancel()}>Cancel and refund</button>
          )}
          {(playing || (m && mine && !over && m.status !== "waiting" && m.status !== "cancelled")) && mine && (
            <>
              <button type="button" className="bj-btn primary" disabled={!myTurn || busy} onClick={() => void move("hit")}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M13 2L4 14h6l-1 8 9-12h-6z" /></svg>Hit
              </button>
              <button type="button" className="bj-btn ghost" disabled={!myTurn || busy} onClick={() => void move("stand")}>
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M9 3a1.500 1.500 0 0 1 3 0v6h1V4a1.500 1.500 0 0 1 3 0v5h1V6a1.500 1.500 0 0 1 3 0v8c0 4.500-3 8-7.500 8S6 19 5 15l-2-4a1.500 1.500 0 0 1 2.500-1.600L8 12z" /></svg>Stand
              </button>
            </>
          )}
          {over && <button type="button" className="bj-btn ghost wide" onClick={onClose}>Back to lobby</button>}
        </div>
        {err && <p className="bj-err" role="alert">{err}</p>}

        {m && (
          <details className="bj-fair" open={over}>
            <summary>Provably fair</summary>
            <dl>
              <dt>Server seed hash (committed before anyone joined)</dt><dd><code>{m.seedHash}</code></dd>
              {proof ? (
                <>
                  <dt>Server seed (revealed)</dt><dd><code>{proof.serverSeed}</code></dd>
                  <dt>Creator client seed</dt><dd><code>{proof.creatorSeed}</code></dd>
                  <dt>Joiner client seed</dt><dd><code>{proof.joinerSeed}</code></dd>
                  <dt>Nonce (match id)</dt><dd><code>{proof.matchId}</code></dd>
                </>
              ) : (
                <><dt>Server seed</dt><dd>Revealed when the match ends.</dd></>
              )}
            </dl>
            {proof && (
              <p className="bj-checks">
                {check == null ? "Verifying in your browser…" : (
                  <>
                    <span className={check.commitMatches ? "ok" : "bad"}>{check.commitMatches ? "✓" : "✗"} SHA-256(server seed) equals the committed hash</span>
                    <span className={check.handsMatch ? "ok" : "bad"}>{check.handsMatch ? "✓" : "✗"} Both hands match the deck shuffled from the seeds</span>
                  </>
                )}
              </p>
            )}
            <p className="bj-note">Deck = Fisher-Yates shuffle driven by HMAC-SHA256(server seed, &quot;creatorSeed:joinerSeed:nonce:counter&quot;). Cards deal A, B, A, B; each hit takes the next card.</p>
          </details>
        )}
      </div>
    </div>
  );
}

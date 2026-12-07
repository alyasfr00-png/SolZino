"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newClientSeed, CardsIcon } from "@/components/BlackjackLobby";
import { Mark } from "@/components/Mark";
import { Deck, PlayingCard } from "@/components/PlayingCard";
import { api } from "@/lib/api-client";
import { handValue, isNatural, verifyBlackjack, type BlackjackProof, type Card, type Seat } from "@/lib/blackjackFair";
import { payBlackjack } from "@/lib/bj-pay";
import { getSession } from "@/lib/session";
import { blockHashed, bjBust, bjHit, bjLose, bjStand, bjWin, cardDeal, cardFlip, minePulse, settle } from "@/lib/sound";

type SeatView = {
  pid: string; name: string; hue: number; pfp: string | null; state: "play" | "stand" | "bust" | null;
  cardCount: number; upCard: Card | null; cards: Card[] | null; total: number | null; soft: boolean; natural: boolean; deadline: number | null;
};
type MatchView = {
  id: number; status: "waiting" | "playing" | "settled" | "cancelled"; stake: number; seedHash: string; feeBps: number;
  startedAt: number | null; mySeat: Seat | null; turn: Seat | null; turnMs?: number; A: SeatView | null; B: SeatView | null; cardsDealt: number;
  winner: "A" | "B" | "push" | null; reason: string | null; fee: number | null; payout: number | null;
  proof: (BlackjackProof & { reason: string | null }) | null; now: number;
  myPayout?: { kind: string; status: string; lamports: number } | null; myTip?: number;
};

function payNote(status: string, kind: string) {
  const what = kind === "win" ? "Winnings" : "Refund";
  if (status === "sent") return `${what} sent to your wallet.`;
  if (status === "ledger") return `${what} added to your balance.`;
  if (status === "submitted") return `${what} sent, confirming…`;
  return `${what} being paid out…`;
}
const L = 1_000_000_000;
const DEAL_STEP = 520; // ms between the four opening cards
const DEAL_FLY = 1100; // ms a card spends travelling from the deck
const MINE_MS = 2600;
const HASHED_MS = 1700;
const OPENING_MS = 3 * DEAL_STEP + DEAL_FLY + 500;
const sol = (n: number) => (n / L).toFixed(n / L >= 1 ? 2 : 3).replace(/0+$/, "").replace(/\.$/, ".0");

/** The turn timer: one CSS animation per turn, started from the real time left, so the line moves smoothly and matches the seconds shown. */
function TimerRing({ w, h, deadline, skew, total }: { w: number; h: number; deadline: number; skew: number; total: number }) {
  // Frozen at mount (the parent re-keys per turn): changing these mid-run would restart the animation.
  const [t] = useState(() => {
    const rem = Math.max(0, deadline - (Date.now() + skew));
    const run = Math.min(rem, total);
    return { run, wait: rem - run, redAt: Math.max(0, rem - total * 0.25) };
  });
  return (
    <svg className="bj-ring" width={w} height={h} aria-hidden>
      <rect x="1.5" y="1.5" width={w - 3} height={h - 3} rx={(h - 3) / 2} pathLength={100} strokeDasharray="100"
        style={{
          strokeDashoffset: 100 * (1 - t.run / (total || 1)),
          animation: `bjRing ${t.run}ms linear ${t.wait}ms forwards, bjRingRed 1ms linear ${t.redAt}ms forwards`,
        }} />
    </svg>
  );
}

function Plate({ p, fallback, stake, status, result, me, tag, timer }: { p: SeatView | null; fallback: string; stake: number; status?: string; result?: "won" | "lost" | "push"; me: boolean; tag?: string; timer?: { deadline: number; skew: number; total: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const on = timer != null && size.w > 0;
  // One CSS animation per turn, started from the real time left, so the line moves smoothly and matches the seconds shown.
  return (
    <div ref={box} className={`bj-plate${me ? " me" : ""}`}>
      {on && (
        <TimerRing key={timer!.deadline} w={size.w} h={size.h} deadline={timer!.deadline} skew={timer!.skew} total={timer!.total} />
      )}
      {p ? <Mark name={p.name} hue={p.hue} size={52} src={p.pfp} /> : <span className="bj-ghost" aria-hidden />}
      <div>
        <span className={`bj-tag${me ? " me" : ""}`}>{tag ?? (me ? "YOU" : "OPPONENT")}</span>
        <b>{p?.name ?? fallback}</b>
        <span className="bj-pstake"><svg className="sol" aria-hidden><use href="#sol" /></svg>{sol(stake)}</span>
        {status && <small className={result ? `res ${result}` : undefined}>{status}</small>}
      </div>
    </div>
  );
}

/** Big, obvious hand total, worked out from the cards that have actually landed. The opponent shows ? until the reveal. */
function Total({ cards, show, hidden }: { cards: Card[]; show: boolean; hidden: boolean }) {
  if (cards.length < 2) return null;
  const v = handValue(cards);
  const natural = isNatural(cards);
  const label = v.bust ? "BUST" : natural ? "BLACKJACK" : "TOTAL";
  const value = hidden ? "?" : v.total;
  return (
    <div className={`bj-total${show && v.bust ? " bust" : ""}${show && natural ? " bj" : ""}${hidden ? " hidden" : " reveal"}`} aria-label={`Total ${value}`}>
      <b>{value}</b>
      <small>{hidden ? "TOTAL" : label}{!hidden && v.soft && !natural && !v.bust ? " · soft" : ""}</small>
    </div>
  );
}

function Hand({ seat, view, faceUp, upN = 0, from, mine }: { seat: SeatView | null; view: MatchView; faceUp: boolean; upN?: number; from: "top" | "bottom"; mine: boolean }) {
  const count = seat?.cardCount ?? 0;
  const [landed, setLanded] = useState(0);
  const onLand = useCallback(() => setLanded((n) => n + 1), []);
  const cards = seat?.cards ?? null;
  // Only count cards that have finished flying in, so a total never appears before its card.
  const seen = cards ? cards.slice(0, Math.min(landed, cards.length)) : [];
  const allIn = landed >= count && count > 0;
  return (
    <>
      <div className={`bj-hand ${from}`}>
        {Array.from({ length: count }, (_, i) => {
          const isA = seat === view.A;
          // Opening deal goes A, B, A, B; later hits fly in at once.
          const delay = i < 2 ? 250 + (isA ? i * 2 : i * 2 + 1) * DEAL_STEP : 0;
          const up = !cards && i === 0 && !!seat?.upCard; // opponent's face-up card
          return <RevealCard key={i} card={cards?.[i] ?? (up ? seat!.upCard : null)} faceUp={faceUp || up || i < upN} delay={delay} from={from} onLand={onLand} />;
        })}
      </div>
      {mine ? (
        <Total cards={seen} show hidden={false} />
      ) : faceUp || (upN >= count && count > 0) ? (
        allIn && cards ? <Total cards={cards} show hidden={false} /> : null
      ) : (
        landed >= 2 ? <Total cards={Array.from({ length: Math.min(landed, count) }, () => ({ r: "2", s: "S" as const }))} show={false} hidden /> : null
      )}
    </>
  );
}

/** Flies in from the deck face-down, then turns over once it has landed. Keyed on mount so polling never restarts it. */
function RevealCard({ card, faceUp, delay, from, onLand }: { card: Card | null; faceUp: boolean; delay: number; from: "top" | "bottom"; onLand: () => void }) {
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    const dealt = window.setTimeout(cardDeal, delay);
    const done = window.setTimeout(() => { setLanded(true); onLand(); }, delay + DEAL_FLY);
    return () => { window.clearTimeout(dealt); window.clearTimeout(done); };
  }, [delay, onLand]);
  const up = faceUp && landed;
  const was = useRef(false);
  useEffect(() => {
    if (up && !was.current && card) cardFlip();
    was.current = up;
  }, [up, card]);
  return <PlayingCard card={card} faceUp={up} delay={delay} from={from} />;
}

export function BlackjackGame({ id, onClose }: { id: number; onClose: () => void }) {
  const [m, setM] = useState<MatchView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(0);
  const [check, setCheck] = useState<{ commitMatches: boolean; handsMatch: boolean } | null>(null);
  const [skew, setSkew] = useState(0);
  const [intro, setIntro] = useState<null | "mining" | "hashed" | "done">(null);
  const [revealAt, setRevealAt] = useState(0);
  const [flipN, setFlipN] = useState(0); // cards turned over so far at the showdown
  const [verdict, setVerdict] = useState(false); // win/loss shown only after the cards are turned
  const liveSeen = useRef(false);
  const showdown = useRef(false);
  const prevStatus = useRef<string | null>(null);
  const introStarted = useRef(false);
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const v = await api<MatchView>(`/api/blackjack/match?id=${id}`);
      setSkew(v.now - Date.now());
      const fresh = v.startedAt != null && v.now - v.startedAt < 8000;
      const justStarted = prevStatus.current === "waiting" && v.status !== "waiting";
      prevStatus.current = v.status;
      if (v.status === "playing" || v.status === "waiting") liveSeen.current = true;
      if (!introStarted.current && (v.status === "playing" || v.status === "settled") && (fresh || justStarted)) {
        introStarted.current = true;
        setIntro("mining");
        setRevealAt(Date.now() + MINE_MS + HASHED_MS + OPENING_MS);
        let beat = 0;
        const pulse = window.setInterval(() => minePulse(beat++), 330);
        const t1 = window.setTimeout(() => { window.clearInterval(pulse); setIntro("hashed"); blockHashed(); }, MINE_MS);
        const t2 = window.setTimeout(() => setIntro("done"), MINE_MS + HASHED_MS);
        timers.current.push(pulse, t1, t2);
      }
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
  useEffect(() => () => timers.current.forEach((t) => { window.clearTimeout(t); window.clearInterval(t); }), []);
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
    if (mv === "hit") bjHit(); else bjStand();
    try {
      setM(await api<MatchView>("/api/blackjack/match", { method: "POST", body: { id, move: mv } }));
    } catch (e) { setErr(e instanceof Error ? e.message : "Move failed."); } finally { setBusy(false); }
  }

  async function join() {
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    if (!m) return;
    setBusy(true); setErr(null);
    try {
      await payBlackjack(m.stake / L, { action: "join", id, clientSeed: newClientSeed() });
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not join."); } finally { setBusy(false); }
  }

  async function cancel() {
    setBusy(true); setErr(null);
    try { await api("/api/blackjack", { method: "POST", body: { action: "cancel", id } }); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not cancel."); setBusy(false); }
  }

  const mine = m?.mySeat ?? null;
  const watching = mine == null && m?.status !== "waiting";
  const youSeat: Seat = mine ?? "A";
  const oppSeat: Seat = youSeat === "A" ? "B" : "A";
  // A viewer who is not seated sees the creator on top and an empty "You" seat to join; spectators see both players.
  const you = m ? (mine == null ? (watching ? m.A : null) : youSeat === "A" ? m.A : m.B) : null;
  const opp = m ? (mine == null ? (watching ? m.B : m.A) : oppSeat === "A" ? m.A : m.B) : null;
  const plateResult = (_s: SeatView | null, letter: Seat): "won" | "lost" | "push" | undefined =>
    !m?.winner ? undefined : m.winner === "push" ? "push" : m.winner === letter ? "won" : "lost";
  const nameOf = (s: Seat) => (s === "A" ? m?.A?.name : m?.B?.name) ?? "Player";
  const bustReason = (r: string | null) => {
    if (r !== "Opponent busted" || !m?.winner || m.winner === "push") return r;
    const loser: Seat = m.winner === "A" ? "B" : "A";
    return mine ? (loser === mine ? "You busted" : "Opponent busted") : `${nameOf(loser)} busted`;
  };
  const reasonText = bustReason(m?.reason ?? null);
  const dealing = intro === "mining" || intro === "hashed";
  const revealed = clock >= revealAt;
  const ended = m?.status === "settled" && revealed && !dealing;
  const over = ended && verdict;
  const playing = m?.status === "playing";
  const myTurn = playing && !dealing && revealed && m?.turn === mine && you?.state === "play" && mine != null;
  const turnMs = m?.turnMs ?? 45_000;
  const left = (d: number | null | undefined) => (d && clock ? Math.min(turnMs, Math.max(0, d - (clock + skew))) : null);
  const secs = left(you?.deadline) != null ? Math.ceil(left(you?.deadline)! / 1000) : null;
  const ringOf = (sv: SeatView | null) => (playing && !dealing && revealed && sv?.deadline ? { deadline: sv.deadline, skew, total: turnMs } : null);

  let pill = "Loading…";
  if (m) {
    if (m.status === "waiting") pill = "Waiting for opponent…";
    else if (m.status === "cancelled") pill = "Match cancelled";
    else if (ended && !verdict) pill = "Revealing cards…";
    else if (over) pill = reasonText ?? "Match over";
    else if (mine && !myTurn) pill = dealing || !revealed ? "Dealing…" : "Opponent's turn";
    else if (mine) pill = secs != null ? `Your move · ${secs}s` : "Your move";
    else pill = "Match in progress";
  }
  const outcome = !m || !over ? null : m.winner === "push" ? "push" : m.winner === mine ? "win" : mine ? "lose" : "done";
  const winnerName = m?.winner === "A" ? m.A?.name : m?.winner === "B" ? m.B?.name : null;

  // Sounds for outcomes, once per match.
  const sounded = useRef<string | null>(null);
  const bustHeard = useRef(false);
  const youBust = you?.state === "bust";
  useEffect(() => {
    if (youBust && !bustHeard.current && !dealing) { bustHeard.current = true; bjBust(); }
  }, [youBust, dealing]);
  useEffect(() => {
    if (!outcome || sounded.current === `${id}:${outcome}`) return;
    sounded.current = `${id}:${outcome}`;
    window.setTimeout(() => { if (outcome === "win") bjWin(); else if (outcome === "lose") bjLose(); else settle(); }, 700);
  }, [outcome, id]);

  const youLetter: Seat = mine ?? "A";
  const oppCount = opp?.cardCount ?? 0;
  // When a match finishes in front of you, turn the opponent's cards over one at a time, then show who won.
  useEffect(() => {
    if (!ended || showdown.current) return;
    showdown.current = true;
    if (!liveSeen.current) { setFlipN(99); setVerdict(true); return; }
    const ids: number[] = [];
    const total = Math.max(oppCount, 1);
    for (let i = 0; i < total; i++) ids.push(window.setTimeout(() => setFlipN(i + 1), 600 + i * 800));
    ids.push(window.setTimeout(() => setVerdict(true), 600 + total * 800 + 500));
    timers.current.push(...ids);
  }, [ended, oppCount]);

  const stateText = (s: SeatView | null, letter: Seat) => {
    if (over && m?.winner) {
      if (m.winner === "push") return "Push";
      const res = m.winner === letter ? "Won" : "Lost";
      return s?.state === "bust" ? `${res} · Bust` : res;
    }
    return s?.state === "bust" ? "Bust" : s?.state === "stand" ? "Standing" : undefined;
  };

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
              <Plate p={opp} fallback="Waiting for opponent" stake={m.stake} status={stateText(opp, youLetter === "A" ? "B" : "A")} result={over ? plateResult(opp, youLetter === "A" ? "B" : "A") : undefined} timer={ringOf(opp)} me={false} tag={watching ? "PLAYER 2" : undefined} />
              {opp && !dealing ? <Hand seat={opp} view={m} faceUp={false} upN={ended ? flipN : 0} from="top" mine={false} /> : (
                <div className="bj-hand top"><div className="bj-slot" /><div className="bj-slot" /></div>
              )}
            </div>
            {over ? (
              <div className={`bj-result ${outcome}`}>
                <i className="bj-res-ico" aria-hidden>{outcome === "win" ? "★" : outcome === "lose" ? "✕" : outcome === "push" ? "=" : "♛"}</i>
                <b>{outcome === "win" ? "You won" : outcome === "lose" ? "You lost" : outcome === "push" ? "Push" : `${winnerName ?? "Nobody"} won`}</b>
                <span>
                  {outcome === "push" ? (m.reason === "Both players busted" ? "Tie, both busted. Stakes refunded." : "Tie. Both stakes are refunded.") : outcome === "win" ? `+${sol(m.payout ?? 0)} SOL` : outcome === "lose" ? `-${sol(m.stake)} SOL` : `${sol(m.payout ?? 0)} SOL`}
                  {reasonText && outcome !== "push" ? ` · ${reasonText}` : ""}
                </span>
                {(m.myTip ?? 0) > 0 && outcome === "push" && <small className="bj-paynote">The voucher part went back to your tip balance.</small>}
              </div>
            ) : (
              <div className="bj-vs" aria-hidden>VS</div>
            )}
            <div className="bj-seat bottom">
              <Plate p={you} fallback="You" stake={m.stake} status={stateText(you, youLetter)} result={over ? plateResult(you, youLetter) : undefined} timer={ringOf(you)} me={!watching} tag={watching ? "PLAYER 1" : undefined} />
              {you && !dealing ? <Hand seat={you} view={m} faceUp={!watching} upN={watching && ended ? flipN : 0} from="bottom" mine={!watching} /> : (
                <div className="bj-hand bottom"><div className="bj-slot" /><div className="bj-slot" /></div>
              )}
            </div>
            <Deck left={dealing || m.status === "waiting" ? 52 : 52 - m.cardsDealt} />
            {dealing && (
              <div className={`bj-intro ${intro}`} role="status" aria-live="polite">
                <div className="bj-block" aria-hidden><i /><i /><i /><i /></div>
                {intro === "mining" ? (
                  <><b>Mining block<span className="dots" /></b><small>Locking in the seeds for this deck</small><div className="bj-bar"><i /></div></>
                ) : (
                  <><b>Block hashed</b><small>Commit <code>{m.seedHash.slice(0, 20)}…</code></small></>
                )}
              </div>
            )}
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
          <details className="bj-fair">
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

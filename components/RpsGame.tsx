"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { newClientSeed } from "@/components/BlackjackLobby";
import { Mark } from "@/components/Mark";
import { RpsHand } from "@/components/RpsHand";
import { api } from "@/lib/api-client";
import { payRps } from "@/lib/rps-pay";
import { PICK_MS, SHAKE_MS, READY_MS, verifyRounds, type Move, type Seat } from "@/lib/rpsFair";
import { getSession } from "@/lib/session";
import { bjLose, bjWin, rpsLock, rpsPoint, rpsReveal, rpsShake, rpsTie, settle, tick } from "@/lib/sound";

type PlayerView = { pid: string; name: string; hue: number; pfp: string | null };
type RoundV = { n: number; a: Move; b: Move; w: Seat | null; at: number; aSalt: string; bSalt: string; aHash: string; bHash: string; aAuto: boolean; bAuto: boolean };
type MatchView = {
  id: number; status: "waiting" | "playing" | "settled" | "cancelled"; stake: number; feeBps: number;
  mySeat: Seat | null; A: PlayerView | null; B: PlayerView | null;
  roundNo: number; roundStart: number | null; pickMs: number; revealMs: number; endMs: number;
  aLocked: boolean; bLocked: boolean; aHash: string | null; bHash: string | null; myPick: Move | null;
  scoreA: number; scoreB: number; ties: number; rounds: RoundV[];
  winner: Seat | null; fee: number | null; payout: number | null; settledAt: number | null;
  myPayout: { kind: string; status: string; lamports: number } | null; myTip: number; now: number;
};

const L = 1_000_000_000;
const sol = (n: number) => (n / L).toFixed(n / L >= 1 ? 2 : 3).replace(/0+$/, "").replace(/\.$/, ".0");
const NAME: Record<Move, string> = { rock: "Rock", paper: "Paper", scissors: "Scissors" };
const PUMP_HITS = [0, 1000, 2000]; // each fist hits the bottom exactly as the clock reads 3, 2, 1
const OVER_MS = SHAKE_MS + 1400; // the match result appears, and its sound plays, at this moment of the final round
type Stage = { key: number; s: "lead" | "shake" | "show" | "over" | "idle"; e: number; n: number };

function payNote(status: string, kind: string) {
  const what = kind === "win" ? "Winnings" : "Refund";
  if (status === "sent") return `${what} sent to your wallet.`;
  if (status === "ledger") return `${what} added to your balance.`;
  if (status === "submitted") return `${what} sent, confirming…`;
  return `${what} being paid out…`;
}

function Pips({ score }: { score: number }) {
  return <span className="rps-pips" aria-label={`${score} of 2 rounds`}>{[0, 1].map((i) => <i key={i} className={i < score ? "on" : ""} />)}</span>;
}

function Player({ p, fallback, stake, you, state, status, score }: {
  p: PlayerView | null; fallback: string; stake: number; you: boolean; state: "win" | "lose" | null; status: string; score: number;
}) {
  return (
    <div className={`cf-player rps-player${state ? ` ${state}` : ""}${p ? "" : " empty"}`}>
      <div className="cf-ava">
        {p ? <Mark name={p.name} hue={p.hue} size={92} src={p.pfp} /> : <span className="bj-ghost cf-ghost" aria-hidden />}
      </div>
      <span className={`bj-tag${you ? " me" : ""}`}>{you ? "YOU" : p ? "PLAYER" : "OPEN SEAT"}</span>
      <b className="cf-name">{p?.name ?? fallback}</b>
      <Pips score={score} />
      <span className="cf-stake"><svg className="sol" aria-hidden><use href="#sol" /></svg>{sol(stake)}</span>
      <small className={`rps-state${status === "Locked in" ? " lock" : ""}`}>{status}</small>
    </div>
  );
}

/** The disc between the hands. It owns its own clock so the rest of the table never re-renders for the countdown. */
function Disc({ mode, target, total, offset, locked, hide, count }: { mode: "pick" | "ready" | "vs" | "count"; target: number; total: number; offset: RefObject<number>; locked: boolean; hide?: boolean; count?: number }) {
  const [sec, setSec] = useState(0);
  const ring = useRef({ target: 0, el: 0 });
  const lastSec = useRef(-1);
  useEffect(() => {
    if (mode === "vs" || mode === "count") return;
    const step = () => {
      const s = Math.max(0, Math.ceil((target - (Date.now() + offset.current)) / 1000));
      setSec(s);
      if (s !== lastSec.current) {
        lastSec.current = s;
        if (s > 0 && s <= READY_MS / 1000 && mode === "ready") tick(false);
        else if (s > 0 && s <= 5 && mode === "pick" && !locked) tick(true);
      }
    };
    step();
    const t = window.setInterval(step, 40);
    return () => window.clearInterval(t);
  }, [mode, target, offset, locked]);
  // How far into the countdown we already are, fixed once per round so the ring never jumps on re-render.
  if (ring.current.target !== target) ring.current = { target, el: Math.max(0, total - (target - (Date.now() + offset.current))) };
  const elapsed = ring.current.el;
  const urgent = mode === "pick" && sec > 0 && sec <= 5 && !locked;
  return (
    <div className={`rps-disc${urgent ? " urgent" : ""}${hide ? " hide" : ""}`}>
      <svg viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="28" className="bg" />
        {mode === "pick" && <circle key={target} cx="32" cy="32" r="28" className="fg" style={{ animationDuration: `${total}ms`, animationDelay: `-${elapsed}ms` }} />}
        {mode === "ready" && <circle cx="32" cy="32" r="28" className="fg full" />}
      </svg>
      <b key={mode === "count" ? count : mode === "ready" ? Math.min(sec, 4) : mode}>
        {mode === "vs" ? "VS" : mode === "count" ? count : mode === "ready" && sec > READY_MS / 1000 ? "VS" : Math.max(1, sec)}
      </b>
    </div>
  );
}

export function RpsGame({ id, onClose }: { id: number; onClose: () => void }) {
  const [m, setM] = useState<MatchView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<{ round: number; move: Move } | null>(null);
  const [check, setCheck] = useState<boolean[] | null>(null);
  const offset = useRef(0); // server clock minus this browser's clock, so every screen counts from the same moment
  const handled = useRef<number | null>(null);
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const t0 = Date.now();
      const v = await api<MatchView>(`/api/rps/match?id=${id}`);
      offset.current = v.now - (t0 + Date.now()) / 2;
      setM(v);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load the game.");
    }
  }, [id]);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 800);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const mine = m?.mySeat ?? null;
  const rounds = m?.rounds ?? [];
  const last = rounds.length ? rounds[rounds.length - 1] : null;
  const settled = m?.status === "settled";

  // The reveal of each round runs from the round's own server timestamp. Picture and sound are both fired from the
  // same timer callbacks, so the result appears on screen at the moment its sound plays.
  useLayoutEffect(() => {
    if (!m || !last || handled.current === last.at) return;
    handled.current = last.at;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    const final = m.status === "settled";
    const key = last.at;
    const p = Date.now() - (last.at - offset.current); // ms since this round was revealed, on this browser's clock
    const hold = final ? m.endMs : m.revealMs;
    const s: Stage["s"] = p < 0 ? "lead" : p < SHAKE_MS ? "shake" : final ? (p >= OVER_MS ? "over" : "show") : p < hold ? "show" : "idle";
    const countAt = (q: number) => Math.max(1, 3 - Math.floor(q / 1000));
    setStage({ key, s, e: p < SHAKE_MS ? Math.max(0, p) : p - SHAKE_MS, n: s === "shake" ? countAt(p) : 0 });
    const at = (ms: number, fn: () => void) => {
      const d = ms - p;
      if (d >= 0) timers.current.push(window.setTimeout(fn, d));
    };
    const since = () => Date.now() - (last.at - offset.current);
    // Three pumps: each lands as the disc shows 3, 2, 1, and its thump plays on the same tick.
    PUMP_HITS.forEach((ms, i) => at(ms, () => {
      rpsShake(i);
      setStage((c) => (i === 0 ? { key, s: "shake", e: Math.max(0, since()), n: 3 } : c && c.key === key ? { ...c, n: 3 - i } : c));
    }));
    at(SHAKE_MS, () => { setStage({ key, s: "show", e: 0, n: 0 }); rpsReveal(); });
    const meWon = mine ? (last.w == null ? null : last.w === mine) : null;
    at(SHAKE_MS + 450, () => (last.w == null ? rpsTie() : rpsPoint(mine ? meWon === true : true)));
    if (final) {
      at(OVER_MS, () => {
        setStage((cur) => ({ key, s: "over", e: cur?.key === key ? cur.e : 0, n: 0 }));
        if (m.winner == null || !mine) settle();
        else if (m.winner === mine) bjWin();
        else bjLose();
      });
    } else {
      at(hold, () => { setStage((cur) => ({ key, s: "idle", e: cur?.key === key ? cur.e : 0, n: 0 })); setOpen(true); });
    }
  }, [m, last, mine]);

  // The next round opens at roundStart (server time).
  useEffect(() => {
    if (!m || m.roundStart == null || m.status !== "playing") return;
    const d = m.roundStart - (Date.now() + offset.current);
    if (d <= 0) { setOpen(true); return; }
    setOpen(false);
    const t = window.setTimeout(() => setOpen(true), d);
    return () => window.clearTimeout(t);
  }, [m?.roundStart, m?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = last && stage && stage.key === last.at ? stage : last ? ({ key: last.at, s: "lead", e: 0, n: 0 } as Stage) : null;
  const phase: "wait" | "ready" | "pick" | "lead" | "shake" | "show" | "over" =
    !m || m.status === "waiting" || m.status === "cancelled" ? "wait"
      : cur?.s === "lead" ? "lead" : cur?.s === "shake" ? "shake" : cur?.s === "show" ? "show" : cur?.s === "over" || settled ? "over"
      : open ? "pick" : "ready";

  // A round only counts once its hands have been shown, so the score never spoils the reveal.
  const shown = phase === "shake" || phase === "lead" ? rounds.slice(0, -1) : rounds;
  const scoreA = shown.filter((r) => r.w === "A").length;
  const scoreB = shown.filter((r) => r.w === "B").length;

  const myMove = m && mine ? (chosen && chosen.round === m.roundNo ? chosen.move : m.myPick) : null;
  const iLocked = !!myMove || (mine === "A" ? m?.aLocked : mine === "B" ? m?.bLocked : false);

  useEffect(() => {
    if (phase !== "over" || !shown.length) return setCheck(null);
    let stop = false;
    void verifyRounds(shown).then((r) => { if (!stop) setCheck(r); });
    return () => { stop = true; };
  }, [phase, shown.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(move: Move) {
    if (!m || iLocked) return;
    setErr(null);
    setChosen({ round: m.roundNo, move });
    rpsLock();
    try { await api("/api/rps", { method: "POST", body: { action: "pick", id, move } }); await load(); }
    catch (e) { setChosen(null); setErr(e instanceof Error ? e.message : "Could not lock in your move."); }
  }
  async function join() {
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    if (!m) return;
    setBusy(true); setErr(null);
    try { await payRps(m.stake / L, { action: "join", id, clientSeed: newClientSeed() }); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not join."); } finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true); setErr(null);
    try { await api("/api/rps", { method: "POST", body: { action: "cancel", id } }); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not cancel."); setBusy(false); }
  }

  const over = phase === "over";
  const win = m?.winner ?? null;
  const outcome = !over || !m ? null : !mine ? "done" : win == null ? "done" : win === mine ? "win" : "lose";
  const stateOf = (seat: Seat): "win" | "lose" | null => (over && win ? (win === seat ? "win" : "lose") : null);
  const winnerP = win === "A" ? m?.A : win === "B" ? m?.B : null;
  const lockedOf = (seat: Seat) => (seat === "A" ? m?.aLocked : m?.bLocked) || (seat === mine && !!myMove);
  const statusOf = (seat: Seat) => {
    if (!m || m.status === "waiting" || m.status === "cancelled") return "";
    if (phase === "lead") return "Locked in";
    if (phase === "pick") return lockedOf(seat) ? "Locked in" : "Choosing…";
    if (phase === "ready") return "Get ready";
    return "";
  };

  let pill = "Loading…";
  if (m) {
    if (m.status === "waiting") pill = "Waiting for opponent…";
    else if (m.status === "cancelled") pill = "Game cancelled";
    else if (phase === "ready") pill = `Round ${m.roundNo} · get ready`;
    else if (phase === "pick") pill = iLocked ? `Round ${m.roundNo} · waiting for the other player` : `Round ${m.roundNo} · choose your move`;
    else if (phase === "lead") pill = `Round ${last?.n} · moves locked in`;
    else if (phase === "shake") pill = `Round ${last?.n} · rock, paper, scissors…`;
    else if (phase === "show" && last) pill = last.w == null ? `Round ${last.n} · tie, replaying` : `Round ${last.n} · ${last.w === "A" ? m.A?.name : m.B?.name} wins the round`;
    else if (over) pill = win == null ? "Draw · stakes returned" : `${winnerP?.name ?? "Player"} wins the match`;
  }

  // What each hand shows: a fist until the reveal, then the real move.
  const revealed = phase === "show" || phase === "over";
  const face = (seat: Seat): Move | "fist" => (revealed && last ? (seat === "A" ? last.a : last.b) : "fist");
  const handCls = (seat: Seat) => {
    if (phase === "shake") return "pump";
    if (revealed && last) return last.w == null ? "show tie" : last.w === seat ? "show win" : "show lose";
    return `idle${phase === "lead" || ((phase === "pick" || phase === "ready") && lockedOf(seat)) ? " locked" : ""}`;
  };
  const discMode = phase === "pick" ? "pick" : phase === "ready" ? "ready" : phase === "shake" ? "count" : "vs";
  const discTarget = m ? (phase === "pick" ? m.roundStart! + m.pickMs : m.roundStart ?? 0) : 0;

  return (
    <div className="bj-modal" role="dialog" aria-modal="true" aria-label={`Rock Paper Scissors #${id}`} onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="bj-game cf-game rps-game panel">
        <header className="bj-gh">
          <span className="rps-logo" aria-hidden><RpsHand move="rock" up size={38} /></span>
          <h2>Rock Paper Scissors <span>#{id}</span></h2>
          <span className="bj-pot">Pot <svg className="sol" aria-hidden><use href="#sol" /></svg> {m ? sol(m.stake * 2) : "—"}</span>
          <button type="button" className="bj-x" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className={`bj-status-pill${over && outcome && outcome !== "done" ? ` ${outcome}` : ""}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          {pill}
        </div>

        {m && (
          <div className="cf-table rps-table">
            <Player p={m.A} fallback="Creator" stake={m.stake} you={mine === "A"} state={stateOf("A")} status={statusOf("A")} score={scoreA} />
            <div className="cf-center rps-center">
              <div className="rps-bo3">BEST OF 3</div>
              <div className={`rps-arena${phase === "pick" || phase === "ready" ? " calm" : ""}`}>
                <div className="rps-side A">
                  <div key={`A-${phase === "shake" ? "s" : revealed ? `r${last?.n}` : "i"}`} className={`rps-hand ${handCls("A")}`} style={{ ["--e" as string]: cur?.e ?? 0 }}>
                    <RpsHand move={face("A")} tone="A" size={150} />
                  </div>
                  {revealed && last && <b className={`rps-label ${last.w == null ? "tie" : last.w === "A" ? "win" : "lose"}`}>{NAME[last.a]}</b>}
                </div>
                <Disc mode={discMode} target={discTarget} total={m.pickMs} offset={offset} locked={!!iLocked} hide={phase === "show" || phase === "over"} count={cur?.n ?? 0} />
                <div className="rps-side B">
                  <div key={`B-${phase === "shake" ? "s" : revealed ? `r${last?.n}` : "i"}`} className={`rps-hand ${handCls("B")}`} style={{ ["--e" as string]: cur?.e ?? 0 }}>
                    <RpsHand move={m.status === "waiting" ? "fist" : face("B")} tone="B" size={150} />
                  </div>
                  {revealed && last && <b className={`rps-label ${last.w == null ? "tie" : last.w === "B" ? "win" : "lose"}`}>{NAME[last.b]}</b>}
                </div>
              </div>
              <div className="rps-score" aria-live="polite">
                <span className={mine === "A" ? "me" : ""}>{scoreA}</span><i>–</i><span className={mine === "B" ? "me" : ""}>{scoreB}</span>
              </div>
              {shown.length > 0 && (
                <ul className="rps-hist" aria-label="Rounds">
                  {shown.map((r) => (
                    <li key={r.n} className={r.w == null ? "tie" : mine && r.w === mine ? "win" : mine ? "lose" : ""}>
                      <small>R{r.n}</small>
                      <RpsHand move={r.a} tone="A" size={24} up /><em>vs</em><RpsHand move={r.b} tone="B" size={24} up />
                      <small>{r.w == null ? "Tie" : r.w === "A" ? m.A?.name : m.B?.name}</small>
                    </li>
                  ))}
                </ul>
              )}
              {over && (
                <div className={`cf-verdict${outcome ? ` ${outcome}` : ""}`}>
                  {win == null ? (
                    <><b>Draw</b><small>Three ties in a row. Stakes returned, no fee{m.myPayout ? ` · ${payNote(m.myPayout.status, m.myPayout.kind)}` : ""}</small></>
                  ) : (
                    <>
                      <b>{outcome === "win" ? "You" : (winnerP?.name ?? "Player")}</b>
                      <span>WON</span>
                      {mine && (
                        <small>
                          {outcome === "win" ? `+${sol(m.payout ?? 0)} SOL` : `You lost ${sol(m.stake)} SOL`}
                          {m.myPayout ? ` · ${payNote(m.myPayout.status, m.myPayout.kind)}` : ""}
                        </small>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
            <Player p={m.B} fallback="Waiting for opponent" stake={m.stake} you={mine === "B"} state={stateOf("B")} status={statusOf("B")} score={scoreB} />
          </div>
        )}

        {m && mine && phase === "pick" && (
          <div className={`rps-pad${iLocked ? " locked" : ""}`} role="group" aria-label="Choose your move">
            {(["rock", "paper", "scissors"] as const).map((mv) => (
              <button key={mv} type="button" className={myMove === mv ? "on" : ""} disabled={iLocked} onClick={() => void choose(mv)}>
                <RpsHand move={mv} tone={mine} size={84} up />
                <small>{NAME[mv]}</small>
              </button>
            ))}
          </div>
        )}
        {m && mine && phase === "pick" && (
          <p className="bj-note rps-hint">{iLocked ? "Locked in. Moves are revealed together." : `No pick in ${Math.ceil(PICK_MS / 1000)}s and a random move is played for you.`}</p>
        )}

        <div className="bj-actions">
          {m?.status === "waiting" && !mine && (
            <button type="button" className="bj-btn primary wide" disabled={busy} onClick={() => void join()}>
              {busy ? "Joining…" : `Join for ${sol(m.stake)} SOL`}
            </button>
          )}
          {m?.status === "waiting" && mine && (
            <button type="button" className="bj-btn ghost wide" disabled={busy} onClick={() => void cancel()}>Cancel and refund</button>
          )}
          {over && <button type="button" className="bj-btn ghost wide" onClick={onClose}>Back to lobby</button>}
        </div>
        {err && <p className="bj-err" role="alert">{err}</p>}

        {m && (
          <details className="bj-fair cf-fair">
            <summary><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 2.500l8 3v6c0 4.800-3.300 8.700-8 10-4.700-1.300-8-5.200-8-10v-6z" /><path d="M8.300 12.200l2.700 2.700 4.800-5" fill="none" stroke="#17141f" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>Fairness</summary>
            <p className="bj-note">
              Every move is locked in with a hash, SHA-256 of the move and a random salt, before the round is revealed. Both moves open together, so neither player can see or change theirs.
              First to 2 rounds wins and takes the pot minus the {m.feeBps / 100}% house fee. Ties replay the round. Three ties in a row end the match: whoever leads wins, and a level match is refunded in full with no fee.
              Anyone who does not pick in {PICK_MS / 1000} seconds gets a random move.
            </p>
            {shown.length > 0 ? (
              <dl>
                {shown.map((r, i) => (
                  <div key={r.n}>
                    <dt>Round {r.n}{check ? (check[i] ? " ✓ hashes match" : " ✗ mismatch") : ""}</dt>
                    <dd><code>{m.A?.name}: {r.a}:{r.aSalt}{r.aAuto ? " (auto)" : ""}</code><br /><code>{r.aHash}</code></dd>
                    <dd><code>{m.B?.name}: {r.b}:{r.bSalt}{r.bAuto ? " (auto)" : ""}</code><br /><code>{r.bHash}</code></dd>
                  </div>
                ))}
              </dl>
            ) : <p className="bj-note">Moves and salts appear here as each round is revealed.</p>}
            {m.status === "playing" && phase === "pick" && (m.aHash || m.bHash) && (
              <dl>
                {m.aHash && <><dt>{m.A?.name} locked</dt><dd><code>{m.aHash}</code></dd></>}
                {m.bHash && <><dt>{m.B?.name} locked</dt><dd><code>{m.bHash}</code></dd></>}
              </dl>
            )}
          </details>
        )}
      </div>
    </div>
  );
}

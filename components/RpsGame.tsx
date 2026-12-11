"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newClientSeed } from "@/components/BlackjackLobby";
import { Mark } from "@/components/Mark";
import { RpsHand } from "@/components/RpsHand";
import { api } from "@/lib/api-client";
import { payRps } from "@/lib/rps-pay";
import { PICK_MS, REVEAL_MS, SHAKE_MS, verifyRounds, type Move, type Seat } from "@/lib/rpsFair";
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
const PUMP_HITS = [360, 1160, 1960]; // when each fist reaches the bottom of its pump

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

export function RpsGame({ id, onClose }: { id: number; onClose: () => void }) {
  const [m, setM] = useState<MatchView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(0);
  const [chosen, setChosen] = useState<{ round: number; move: Move } | null>(null);
  const [check, setCheck] = useState<boolean[] | null>(null);
  const offset = useRef(0); // server clock minus this browser's clock, so every screen counts from the same moment
  const played = useRef<Set<string>>(new Set());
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
    const t = window.setInterval(() => setClock(Date.now()), 80);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.clearInterval(t); window.removeEventListener("keydown", esc); };
  }, [onClose]);

  const mine = m?.mySeat ?? null;
  const sNow = (clock || Date.now()) + offset.current;
  const rounds = m?.rounds ?? [];
  const last = rounds.length ? rounds[rounds.length - 1] : null;
  const settled = m?.status === "settled";
  const holdMs = settled ? (m?.endMs ?? REVEAL_MS) : REVEAL_MS;
  const elLast = last ? sNow - last.at : Infinity;
  const revealing = !!last && elLast < holdMs;
  const phase: "wait" | "ready" | "pick" | "shake" | "show" | "over" =
    !m || m.status === "waiting" || m.status === "cancelled" ? "wait"
      : revealing ? (elLast < SHAKE_MS ? "shake" : "show")
      : settled ? "over"
      : sNow < (m.roundStart ?? 0) ? "ready" : "pick";

  // Score and history only count a round once its hands have been shown, so nothing is spoiled early.
  const shown = rounds.filter((r) => sNow >= r.at + SHAKE_MS);
  const scoreA = shown.filter((r) => r.w === "A").length;
  const scoreB = shown.filter((r) => r.w === "B").length;
  const remain = m && phase === "pick" ? Math.max(0, (m.roundStart ?? 0) + m.pickMs - sNow) : 0;
  const readyIn = m && phase === "ready" ? Math.max(0, (m.roundStart ?? 0) - sNow) : 0;

  const myMove = m && mine ? (chosen && chosen.round === m.roundNo ? chosen.move : m.myPick) : null;
  const iLocked = !!myMove || (mine === "A" ? m?.aLocked : mine === "B" ? m?.bLocked : false);

  // Sound and timing for each round, all scheduled from the round's own server timestamp.
  useEffect(() => {
    if (!m || !last) return;
    const key = `${id}:${last.at}`;
    if (played.current.has(key)) return;
    played.current.add(key);
    const el = Date.now() + offset.current - last.at;
    const final = m.status === "settled";
    if (el >= (final ? m.endMs : REVEAL_MS)) return;
    const at = (ms: number, fn: () => void) => {
      const d = ms - el;
      if (d >= 0) timers.current.push(window.setTimeout(fn, d));
    };
    PUMP_HITS.forEach((ms, i) => at(ms, () => rpsShake(i)));
    at(SHAKE_MS, rpsReveal);
    const meWon = mine ? (last.w == null ? null : last.w === mine) : null;
    at(SHAKE_MS + 450, () => (last.w == null ? rpsTie() : mine ? rpsPoint(meWon === true) : rpsPoint(true)));
    if (final) {
      at(SHAKE_MS + 1500, () => {
        if (m.winner == null) settle();
        else if (!mine) settle();
        else if (m.winner === mine) bjWin();
        else bjLose();
      });
    }
  }, [m, last, id, mine]);

  // Countdown ticks for the last five seconds of a pick, and for the three-two-one before round one.
  const sec = phase === "pick" ? Math.ceil(remain / 1000) : phase === "ready" ? Math.ceil(readyIn / 1000) : 0;
  useEffect(() => {
    if (sec <= 0) return;
    if (phase === "ready") tick(false);
    else if (phase === "pick" && sec <= 5 && !iLocked) tick(true);
  }, [sec, phase, iLocked]);

  const proofRounds = shown;
  useEffect(() => {
    if (!settled || phase !== "over" || !proofRounds.length) return setCheck(null);
    let stop = false;
    void verifyRounds(proofRounds).then((r) => { if (!stop) setCheck(r); });
    return () => { stop = true; };
  }, [settled, phase, proofRounds.length]); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (phase === "pick") return lockedOf(seat) ? "Locked in" : "Choosing…";
    if (phase === "ready") return "Get ready";
    return "";
  };

  let pill = "Loading…";
  if (m) {
    if (m.status === "waiting") pill = "Waiting for opponent…";
    else if (m.status === "cancelled") pill = "Game cancelled";
    else if (phase === "ready") pill = `Round ${m.roundNo} starts in ${Math.max(1, Math.ceil(readyIn / 1000))}`;
    else if (phase === "pick") pill = iLocked ? `Round ${m.roundNo} · waiting for the other player` : `Round ${m.roundNo} · choose your move`;
    else if (phase === "shake") pill = `Round ${last?.n} · rock, paper, scissors…`;
    else if (phase === "show" && last) pill = last.w == null ? `Round ${last.n} · tie, replaying` : `Round ${last.n} · ${last.w === "A" ? m.A?.name : m.B?.name} wins the round`;
    else if (over) pill = win == null ? "Draw · stakes returned" : `${winnerP?.name ?? "Player"} wins the match`;
  }

  // What each hand shows: a fist until the reveal, then the real move.
  const face = (seat: Seat): Move | "fist" => ((phase === "show" || phase === "over") && last ? (seat === "A" ? last.a : last.b) : "fist");
  const handCls = (seat: Seat) => {
    if (phase === "shake") return "pump";
    if ((phase === "show" || phase === "over") && last) {
      if (last.w == null) return "show tie";
      return last.w === seat ? "show win" : "show lose";
    }
    return phase === "pick" || phase === "ready" ? `idle${lockedOf(seat) ? " locked" : ""}` : "idle";
  };
  const e = phase === "shake" ? elLast : phase === "show" || phase === "over" ? Math.max(0, elLast - SHAKE_MS) : 0;
  const ring = m && phase === "pick" ? Math.min(1, remain / m.pickMs) : 0;
  const urgent = phase === "pick" && remain <= 5000 && !iLocked;

  return (
    <div className="bj-modal" role="dialog" aria-modal="true" aria-label={`Rock Paper Scissors #${id}`} onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div className="bj-game cf-game rps-game panel">
        <header className="bj-gh">
          <span className="rps-logo" aria-hidden><RpsHand move="rock" size={26} /></span>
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
                {(["A", "B"] as const).map((seat) => (
                  <div key={seat} className={`rps-side ${seat}`}>
                    <div
                      key={`${seat}-${phase === "shake" ? "s" : phase === "show" || phase === "over" ? `r${last?.n}` : "i"}`}
                      className={`rps-hand ${handCls(seat)}`}
                      style={{ ["--e" as string]: e }}
                    >
                      <RpsHand move={m.status === "waiting" && seat === "B" ? "fist" : face(seat)} tone={seat} size={138} />
                    </div>
                    {(phase === "show" || phase === "over") && last && <b className={`rps-label ${last.w == null ? "tie" : last.w === seat ? "win" : "lose"}`}>{NAME[seat === "A" ? last.a : last.b]}</b>}
                  </div>
                ))}
                <div className={`rps-disc${urgent ? " urgent" : ""}`}>
                  <svg viewBox="0 0 64 64" aria-hidden>
                    <circle cx="32" cy="32" r="28" className="bg" />
                    <circle cx="32" cy="32" r="28" className="fg" style={{ strokeDasharray: 176, strokeDashoffset: 176 * (1 - ring) }} />
                  </svg>
                  <b>{phase === "pick" ? Math.ceil(remain / 1000) : phase === "ready" ? Math.max(1, Math.ceil(readyIn / 1000)) : "VS"}</b>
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
                      <RpsHand move={r.a} tone="A" size={20} /><em>vs</em><RpsHand move={r.b} tone="B" size={20} />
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
                <RpsHand move={mv} tone={mine} size={74} />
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
            <summary>Fairness</summary>
            <p className="bj-note">
              Every move is locked in with a hash, SHA-256 of the move and a random salt, before the round is revealed. Both moves open together, so neither player can see or change theirs.
              First to 2 rounds wins and takes the pot minus the {m.feeBps / 100}% house fee. Ties replay the round. Three ties in a row end the match: whoever leads wins, and a level match is refunded in full with no fee.
              Anyone who does not pick in {PICK_MS / 1000} seconds gets a random move.
            </p>
            {proofRounds.length > 0 ? (
              <dl>
                {proofRounds.map((r, i) => (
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

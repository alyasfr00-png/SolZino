"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { ResultCard } from "@/components/ResultCard";
import { burst } from "@/lib/fx";
import {
  LAND_MS, SPIN_MS, WIN_INDEX, buildSpin, formatChance, formatClock, formatSol, formatUsd, padRound, signedSol,
  sortedSeats, type Phase, type Seat,
} from "@/lib/game";
import { holdBalance, releaseBalance } from "@/lib/balanceHold";
import { useSession } from "@/lib/session";
import { useReel3D } from "@/lib/reel3d";
import { beginSpin, cancelSpin, CARD, clearSpinPose, offsetFor, pitchOf, setActiveCard, STEP } from "@/lib/reelAnim";
import { buzzer, chime, countdown, lose, placeSoft, reelLand, reelPass, settle, unlockAudio } from "@/lib/sound";
import type { ServerState, Spin } from "@/lib/types";

const L = 1e9;
const CHIPS = [0.1, 1];

function useCountUp(from: number, to: number, active: boolean) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const start = performance.now();
    const run = (now: number) => {
      const p = Math.min(1, (now - start) / 2200);
      setValue(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [from, to, active]);
  return active ? value : from;
}

export function JackpotStage({
  round, phase, remainMs, running, pot, yourWager, yourChance, seats, spotlight, spin, result, banner, onPlace,
}: {
  round: number;
  phase: Phase;
  remainMs: number;
  running: boolean;
  pot: number;
  yourWager: number;
  yourChance: number;
  seats: Seat[];
  spotlight: string | null;
  spin: Spin | null;
  result: ServerState["result"];
  banner: string | null;
  onPlace: (raw: string) => Promise<string | null>;
}) {
  const [stake, setStake] = useState("0.10");
  const { tipLamports, armedTip } = useSession();
  const tipSol = tipLamports / L;
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [card, setCard] = useState<{
    round: number; kind: "win" | "loss"; name: string; hue: number; pid: string;
    pfp?: string | null; wager: number; payout: number; pot: number; chance: number;
  } | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const activeRef = useRef(0);
  const targetRef = useRef(-1);
  const spinIds = useRef<{ round: number; ids: (string | null)[] } | null>(null);
  const [stage, setStage] = useState<"land" | "shown" | null>(null);
  const landTimer = useRef(0);
  const jpRef = useRef<HTMLElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const reelRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLSpanElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  useReel3D(reelRef, trackRef);
  const idlePx = useRef(0);
  const spinData = useRef<Spin | null>(spin);

  const ordered = sortedSeats(seats);
  const byId = new Map(seats.map((seat) => [seat.id, seat]));
  const closed = phase !== "betting";
  const me = seats.find((seat) => seat.you);

  // Calm pot-join sound whenever the live seat count goes up.
  const prevSeatCount = useRef(0);
  const seatsPrimed = useRef(false);
  useEffect(() => {
    const n = seats.length;
    if (!seatsPrimed.current) {
      seatsPrimed.current = true;
      prevSeatCount.current = n;
      return;
    }
    if (n > prevSeatCount.current) placeSoft();
    prevSeatCount.current = n;
  }, [seats.length]);

  const spinRound = spin ? round : null;
  const showResult = stage === "shown" || (phase === "reveal" && stage == null);

  const loopIds = (src: (string | null)[]) => [...src, ...src];
  let ids: (string | null)[];
  let copies = 2;
  let idle = false;
  if (phase === "drawing" && spin) {
    if (!spinIds.current || spinIds.current.round !== round) {
      spinIds.current = { round, ids: [...spin.seq, ...spin.seq, ...spin.seq] };
    }
    ids = spinIds.current.ids;
    copies = 3;
  } else if (spinIds.current?.round === round && (stage != null || phase === "reveal")) {
    ids = spinIds.current.ids;
    copies = 3;
  } else if (phase === "reveal" && spotlight && seats.length > 0) {
    ids = loopIds(buildSpin(seats, spotlight, round));
  } else if (ordered.length > 0) {
    const base = Array.from({ length: 20 }, (_, i) => ordered[i % ordered.length].id);
    ids = [...base, ...base, ...base];
    copies = 3;
    idle = true;
  } else {
    const base = Array.from({ length: 20 }, () => null);
    ids = [...base, ...base, ...base];
    copies = 3;
    idle = true;
  }

  const settledWinner = spotlight ? (byId.get(spotlight) ?? null) : null;
  const winner = showResult ? settledWinner : null;
  const winnerWager = winner?.wager ?? 0;
  const payout = (result?.payout ?? 0) / L;
  const shown = useCountUp(winnerWager, payout, winner != null);
  const mult = winnerWager > 0 ? shown / winnerWager : 0;
  const sec = Math.ceil(remainMs / 1000);
  const hot = phase === "betting" && running && remainMs <= 10000;
  const youIn = Boolean(me);
  const clock =
    phase === "hashed" || phase === "drawing" ? "Block hashed" :
    phase === "reveal" ? "Paid" :
    phase === "mining" ? "00:00" :
    !running ? "Waiting" :
    formatClock(remainMs);

  spinData.current = spin;

  // Slow continuous drift while waiting / betting. Position and the lit tile are written on the
  // same frame so the highlight cannot fall behind a React render.
  useEffect(() => {
    if (phase === "mining" || phase === "hashed" || phase === "drawing" || phase === "reveal" || stage != null) return;
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      track.style.transform = "translate3d(0,0,0)";
      activeRef.current = 0;
      setActiveCard(track, 0);
      return;
    }
    let raf = 0;
    let prev = performance.now();
    let px = idlePx.current;
    let period = 0;
    let counted = -1;
    track.style.animation = "none";
    track.style.transition = "none";
    for (const child of track.children) {
      const el = child as HTMLElement;
      el.style.transform = "";
      el.style.opacity = "";
      el.style.zIndex = "";
    }
    const loop = (now: number) => {
      const node = trackRef.current;
      if (!node || node.dataset.spinning === "1") return;
      const dt = Math.min(34, now - prev);
      prev = now;
      if (node.children.length !== counted) {
        counted = node.children.length;
        const chunk = Math.max(1, Math.floor(counted / Math.max(2, Number(node.dataset.copies || 2))));
        const first = node.children[0] as HTMLElement | undefined;
        const next = node.children[chunk] as HTMLElement | undefined;
        period = first && next && next.offsetLeft > first.offsetLeft ? next.offsetLeft - first.offsetLeft : chunk * STEP;
      }
      if (period > 1) px = (px + dt * 0.055) % period;
      idlePx.current = px;
      // Idle strip has 3 copies: sit one period in so cards fill both sides and the wrap is seamless.
      const off = node.dataset.idle === "1" && period > 1 ? period : 0;
      const pxo = px + off;
      node.style.transform = `translate3d(${-pxo}px,0,0)`;
      if (counted < 1) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const step = period > 1 ? period / Math.max(1, Math.floor(counted / Math.max(2, Number(node.dataset.copies || 2)))) : STEP;
      const idx = ((Math.round((pxo - CARD / 2) / step) % counted) + counted) % counted;
      if (idx !== activeRef.current) {
        activeRef.current = idx;
        setActiveCard(node, idx);
      }
      raf = requestAnimationFrame(loop);
    };
    loop(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [phase, stage]);

  // One spin per round. Repeating this effect must not rewind the wheel.
  useLayoutEffect(() => {
    const track = trackRef.current;
    const spinNow = spinData.current;
    if (phase !== "drawing" || spinRound == null || !spinNow || !track || stage != null) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    unlockAudio();
    beginSpin({
      round: spinRound,
      track,
      winIndex: WIN_INDEX,
      seqLen: spinNow.seq.length,
      copies: 3,
      ms: SPIN_MS,
      v0: 0.055,
      reduced,
      onTarget: (idx) => {
        targetRef.current = idx;
      },
      onIndex: (i, v = 0) => {
        activeRef.current = i;
        if (v > 0.02) reelPass(v);
      },
      onDone: () => {
        activeRef.current = targetRef.current;
        reelLand();
        setStage("land");
        window.clearTimeout(landTimer.current);
        landTimer.current = window.setTimeout(() => setStage("shown"), LAND_MS);
      },
    });
  }, [phase, spinRound, stage]);

  // A background tab pauses animation frames, so the spin can be skipped while the round still
  // settles by the clock. When the reveal arrives without the spin having landed, snap the reel to
  // the winner and move on so the result card still shows.
  const liveRound = useRef<number | null>(null);
  useEffect(() => {
    if (phase !== "reveal") {
      liveRound.current = round;
      return;
    }
    if (stage === "shown" || liveRound.current !== round) return;
    const track = trackRef.current;
    window.clearTimeout(landTimer.current);
    cancelSpin(track);
    if (track) {
      const target = targetRef.current >= 0 ? targetRef.current : WIN_INDEX;
      track.style.animation = "none";
      track.style.transition = "none";
      track.style.transform = `translate3d(${offsetFor(target, pitchOf(track))}px,0,0)`;
      clearSpinPose(track);
      setActiveCard(track, target);
    }
    setStage("shown");
  }, [phase, stage, round]);

  useEffect(() => {
    setStage(null);
    targetRef.current = -1;
    return () => window.clearTimeout(landTimer.current);
  }, [round]);

  useEffect(() => {
    if (phase === "hashed" || phase === "drawing") holdBalance();
  }, [phase]);

  useEffect(() => {
    if (stage === "shown" || (phase === "reveal" && stage == null)) releaseBalance();
  }, [stage, phase]);

  useEffect(() => {
    const jp = jpRef.current;
    if (!jp) return;
    jp.classList.toggle("charge", phase === "drawing");
    if (stage === "land" && settledWinner) {
      if (celebrated.current === round) return;
      celebrated.current = round;
      const youWonSpin = Boolean(settledWinner.you);
      if (youWonSpin) {
        const flash = flashRef.current;
        flash?.classList.remove("go");
        jp.classList.remove("shake");
        void jp.offsetWidth;
        flash?.classList.add("go");
        jp.classList.add("shake");
        burst(fxRef.current, reelRef.current);
        chime();
      } else if (youIn) {
        lose();
      } else {
        settle();
      }
    } else {
      jp.classList.remove("shake");
    }
  }, [phase, stage, settledWinner, youIn]);

  // One pop + one sound each time the displayed second drops in the final 10s.
  const celebrated = useRef<number | null>(null);
  const lastTickSec = useRef<number | null>(null);
  const [pop, setPop] = useState(false);
  useEffect(() => {
    if (!(phase === "betting" && running && sec > 0 && sec <= 10)) {
      lastTickSec.current = null;
      return;
    }
    if (lastTickSec.current === sec) return; // already handled this second
    lastTickSec.current = sec;
    countdown(sec);
    setPop(true);
    const clear = window.setTimeout(() => setPop(false), 280);
    if (sec === 1) window.setTimeout(() => buzzer(), 150);
    return () => window.clearTimeout(clear);
  }, [phase, running, sec]);

  const cardSnap = useRef(card);
  if (winner && me && result) {
    cardSnap.current = {
      round,
      kind: winner.you ? "win" : "loss",
      name: me.name,
      hue: me.hue,
      pid: me.id,
      pfp: me.pfp,
      wager: me.wager,
      payout: (result.payout ?? 0) / L,
      pot,
      chance: pot > 0 ? me.wager / pot : 0,
    };
  }
  useEffect(() => {
    if (stage !== "shown" || !settledWinner || !me || dismissed === round) return;
    const id = window.setTimeout(() => {
      const snap = cardSnap.current;
      if (!snap || snap.round !== round) return;
      setCard((current) => current ?? snap);
    }, 1700);
    return () => window.clearTimeout(id);
  }, [stage, round, dismissed]);

  useEffect(() => {
    if (!armedTip) return;
    setStakeValue((armedTip.lamports / L).toFixed(3));
  }, [armedTip]);

  function setStakeValue(value: string) {
    if (value === "" || /^\d*\.?\d{0,3}$/.test(value)) setStake(value);
  }

  const showCard = card != null && dismissed !== card.round;

  return (
    <>
      <section className="jp panel" ref={jpRef}>
        <canvas id="fx" ref={fxRef} aria-hidden />
        <div className="jh">
          <svg aria-hidden><use href="#cup" /></svg>
          <div>
            <h1>Jackpot</h1>
            <p>One pot, one winner. Your chance is your share.</p>
          </div>
          <button className={`how${hint ? " open" : ""}`} type="button" aria-expanded={hint} onClick={() => setHint((v) => !v)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.900" /><path d="M9.500 9.500a2.600 2.600 0 1 1 3.600 2.400c-.7.400-1.100.9-1.100 1.600M12 17h.01" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" /></svg>
            <span>How it works</span>
            <svg className="chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
        {hint && (
          <ol className="hint-steps">
            <li><b>1</b><span>Add SOL to the pot. A bigger add means a bigger chance.</span></li>
            <li><b>2</b><span>The round runs 50 seconds once two players are in.</span></li>
            <li><b>3</b><span>At the buzzer one player is drawn and gets the pot minus a 10% fee.</span></li>
          </ol>
        )}
        <div className="hero">
          <span className="tr-glow">{/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="tr" src="/trophy.webp" width={514} height={396} alt="" aria-hidden draggable={false} /></span>
          <div className="info">
            <p className="lbl">Current jackpot</p>
            <div className="big">
              <span className="ico"><svg className="sol" aria-hidden><use href="#sol" /></svg></span>
              <span id="sPot">{formatSol(pot)}</span>
            </div>
            <div className="stats">
              <div className="stat"><span className="sk">Players</span><b className="sv">{ordered.length}</b><i className="sb"><u style={{ width: `${Math.min(100, ordered.length * 20)}%` }} /></i></div>
              <div className={`stat${hot ? " hot" : ""}${pop ? " pop" : ""}`}><span className="sk">Time</span><b className="sv">{clock}</b><i className="sb"><u style={{ width: phase === "betting" && running ? `${Math.max(0, Math.min(100, (remainMs / 50000) * 100))}%` : "0%" }} /></i></div>
              <div className="stat"><span className="sk">Your wager</span><b className="sv"><svg className="sol" aria-hidden><use href="#sol" /></svg>{formatSol(yourWager)}</b><i className="sb"><u style={{ width: yourWager > 0 ? "100%" : "0%" }} /></i></div>
              <div className="stat"><span className="sk">Your chance</span><b className="sv">{formatChance(yourChance)}</b><i className="sb"><u style={{ width: `${Math.min(100, yourChance * 100)}%` }} /></i></div>
            </div>
            <form onSubmit={async (event) => {
              event.preventDefault();
              const err = await onPlace(stake);
              // join sound plays when seats update (any player)
              setError(err);
            }}>
              <div className="bet">
                <label className="bi">
                  <span>Amount</span>
                  <input inputMode="decimal" value={stake} disabled={closed} onChange={(event) => setStakeValue(event.target.value)} aria-label="SOL to add to the pot" />
                  <span>SOL</span>
                </label>
                {CHIPS.map((chip) => (
                  <button key={chip} type="button" className="chip" disabled={closed}
                    onClick={() => {
                      const base = Number(stake);
                      setStakeValue(String(Math.round(((Number.isFinite(base) ? base : 0) + chip) * 1000) / 1000));
                    }}>+{chip}</button>
                ))}
              </div>
              <button className="go" type="submit" disabled={closed}>
                Join jackpot
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="#fff" d="M12 4l-1.4 1.4L16.2 11H4v2h12.2l-5.6 5.6L12 20l8-8z" /></svg>
              </button>
            </form>
            {armedTip && (
              <p className="tip-note">Voucher ready for {formatSol(armedTip.lamports / L)}. Hit Join jackpot. Needs 1x playthrough. A win pays your wallet.</p>
            )}
            {!armedTip && tipSol > 0 && (
              <p className="tip-note">You have a tip voucher. Open notifications, tap it, then Join jackpot. Needs 1x playthrough.</p>
            )}
            {error && <p className="err">{error}</p>}
          </div>
        </div>
        <div className={stage != null || phase === "reveal" ? "reel landed" : "reel"} ref={reelRef} aria-live="polite">
          <span className="ptr" /><span className="ptr b" /><span className="beam" />
          <span className="flash" ref={flashRef} />
          {phase === "hashed" && <p className="hash-banner">Block hashed</p>}
          <div
            ref={trackRef}
            className={`track${phase === "drawing" && stage == null ? " spinning" : ""}${stage != null || phase === "reveal" ? " landed" : ""}${phase === "betting" ? " idle-drift" : ""}`}
            data-copies={copies}
            data-idle={idle ? "1" : "0"}
          >
            {ids.map((id, i) => {
              const seat = id ? byId.get(id) : undefined;
              const landedIndex = targetRef.current >= 0 ? targetRef.current : WIN_INDEX;
              const isLanded = (stage != null || phase === "reveal") && i === landedIndex && settledWinner != null && seat?.id === settledWinner.id;
              const lit = stage != null || phase === "reveal" ? i === landedIndex : i === activeRef.current;
              const value = showResult && isLanded ? shown : (seat?.wager ?? 0);
              return (
                <div
                  key={i}
                  className={`card${lit ? " on" : ""}${isLanded ? " win" : ""}${seat ? "" : " e"}`}
                >
                  {showResult && isLanded && <span className="crowntag">WINNER</span>}
                  {showResult && isLanded && <span className="mult">{mult.toFixed(2)}x</span>}
                  {seat ? (
                    <Mark name={seat.name} hue={seat.hue} size={64} pid={seat.id} src={seat.pfp} />
                  ) : (
                    <span className="mark e qmark" aria-hidden>?</span>
                  )}
                  <p className="nm">{seat ? (seat.you ? `${seat.name} (you)` : seat.name) : "Waiting"}</p>
                  {showResult && isLanded && pot > 0 && <p className="ch">{formatChance(winnerWager / pot)}</p>}
                  <p className="cv"><svg className="sol" aria-hidden><use href="#sol" /></svg> {formatSol(value)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="live panel">
        <div className="lh">
          <svg aria-hidden><use href="#bolt" /></svg>
          <h2>Live bets</h2>
          <span>Round {padRound(round)} · {ordered.length} {ordered.length === 1 ? "player" : "players"}</span>
        </div>
        <div className="th"><span>Player</span><span>Bet amount</span><span>Chance</span></div>
        {ordered.length === 0 ? (
          <p className="empty">No bets yet. Join the jackpot to open the pot.</p>
        ) : (
          ordered.map((seat) => {
            const chance = pot > 0 ? seat.wager / pot : 0;
            const won = winner?.id === seat.id;
            const net = won ? payout - seat.wager : -seat.wager;
            return (
              <div key={seat.id} className={`tr2${seat.you ? " you" : ""}${won ? " won" : ""}${winner && !won ? " out" : ""}`}>
                <div className="pn">
                  <Mark name={seat.name} hue={seat.hue} size={40} pid={seat.id} src={seat.pfp} />
                  <span>{seat.you ? `${seat.name} (you)` : seat.name}</span>
                </div>
                <div className="amt">
                  <svg className="sol" aria-hidden><use href="#sol" /></svg>
                  <span>{formatSol(seat.wager)}</span>
                  <small>{formatUsd(seat.wager)}</small>
                </div>
                <div>
                  <span className="cp">{formatChance(chance)}</span>
                  <div className="cb"><i style={{ width: `${Math.max(chance * 100, 2)}%` }} /></div>
                  {winner && <span className={`rowpnl ${net >= 0 ? "pos" : "neg"}`}>{signedSol(net)} SOL</span>}
                </div>
              </div>
            );
          })
        )}
        {banner && <p className="note">{banner}</p>}
        <p className="note">Every draw is provably fair. Open the panel below to check the last one yourself.</p>
      </section>

      {showCard && card && (
        <ResultCard
          kind={card.kind}
          round={card.round}
          name={card.name}
          hue={card.hue}
          pid={card.pid}
          pfp={card.pfp}
          wager={card.wager}
          payout={card.payout}
          pot={card.pot}
          chance={card.chance}
          winnerName={card.name}
          onClose={() => {
            setDismissed(card.round);
            setCard(null);
          }}
        />
      )}
    </>
  );
}

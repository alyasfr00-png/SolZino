"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newClientSeed } from "@/components/BlackjackLobby";
import { CoinChip } from "@/components/Coin";
import { CoinStage, HASH_MS, MINE_MS, SEQ_MS } from "@/components/CoinStage";
import { Mark } from "@/components/Mark";
import { api } from "@/lib/api-client";
import { payCoinflip } from "@/lib/cf-pay";
import { verifyCoinflip, type CoinSeat, type CoinflipProof, type Side } from "@/lib/coinflipFair";
import { getSession } from "@/lib/session";
import { blockHashed, bjLose, bjWin, minePulse, settle } from "@/lib/sound";

type PlayerView = { pid: string; name: string; hue: number; pfp: string | null; side: Side };
type MatchView = {
  id: number; status: "waiting" | "settled" | "cancelled"; stake: number; seedHash: string; feeBps: number;
  mySeat: CoinSeat | null; A: PlayerView | null; B: PlayerView | null; startedAt: number | null;
  result: Side | null; winner: CoinSeat | null; fee: number | null; payout: number | null;
  myPayout: { kind: string; status: string; lamports: number } | null; myTip: number;
  proof: (CoinflipProof & { fee: number | null }) | null; now: number;
};

const L = 1_000_000_000;
// The whole show (sequence + a short pause on the result) equals the server's REVEAL_MS (8500), when payouts are released.
const TOTAL_MS = SEQ_MS + 700;
const sol = (n: number) => (n / L).toFixed(n / L >= 1 ? 2 : 3).replace(/0+$/, "").replace(/\.$/, ".0");

function payNote(status: string, kind: string) {
  const what = kind === "win" ? "Winnings" : "Refund";
  if (status === "sent") return `${what} sent to your wallet.`;
  if (status === "ledger") return `${what} added to your balance.`;
  if (status === "submitted") return `${what} sent, confirming…`;
  return `${what} being paid out…`;
}

function Player({ p, fallback, stake, you, state }: { p: PlayerView | null; fallback: string; stake: number; you: boolean; state: "win" | "lose" | null }) {
  return (
    <div data-side={p?.side} className={`cf-player${state ? ` ${state}` : ""}${p ? "" : " empty"}`}>
      <div className="cf-ava">
        {p ? <Mark name={p.name} hue={p.hue} size={92} src={p.pfp} /> : <span className="bj-ghost cf-ghost" aria-hidden />}
        {p && <span className="cf-badge"><CoinChip side={p.side} size={38} /></span>}
      </div>
      <span className={`bj-tag${you ? " me" : ""}`}>{you ? "YOU" : p ? "PLAYER" : "OPEN SEAT"}</span>
      <b className="cf-name">{p?.name ?? fallback}</b>
      <span className="cf-stake"><svg className="sol" aria-hidden><use href="#sol" /></svg>{sol(stake)}</span>
    </div>
  );
}

export function CoinflipGame({ id, onClose }: { id: number; onClose: () => void }) {
  const [m, setM] = useState<MatchView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [t0, setT0] = useState<number | null>(null); // local time the flip sequence began; null = no animation
  const [clock, setClock] = useState(0);
  const [landed, setLanded] = useState(false);
  const [check, setCheck] = useState<{ commitMatches: boolean; digestMatches: boolean; resultMatches: boolean } | null>(null);
  const prevStatus = useRef<string | null>(null);
  const started = useRef(false);
  const timers = useRef<number[]>([]);

  const load = useCallback(async () => {
    try {
      const v = await api<MatchView>(`/api/coinflip/match?id=${id}`);
      const since = v.startedAt != null ? v.now - v.startedAt : Infinity;
      const justStarted = prevStatus.current === "waiting" && v.status === "settled";
      prevStatus.current = v.status;
      if (!started.current && v.status === "settled" && (justStarted || since < TOTAL_MS)) {
        started.current = true;
        const el = Math.max(0, Math.min(since, 6000));
        const start = Date.now() - el;
        setT0(start);
        // Mining pulses and the "block hashed" stamp, scheduled from the same start time as the coin.
        if (el < MINE_MS) {
          let beat = 0;
          const pulse = window.setInterval(() => minePulse(beat++), 330);
          const stamp = window.setTimeout(() => { window.clearInterval(pulse); blockHashed(); }, MINE_MS - el);
          timers.current.push(pulse, stamp);
        }
      }
      setM(v);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load the coinflip.");
    }
  }, [id]);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 900);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => () => timers.current.forEach((t) => { window.clearTimeout(t); window.clearInterval(t); }), []);
  useEffect(() => {
    const t = window.setInterval(() => setClock(Date.now()), 100);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.clearInterval(t); window.removeEventListener("keydown", esc); };
  }, [onClose]);

  const proof = m?.proof;
  useEffect(() => {
    if (!proof) return setCheck(null);
    let stop = false;
    void verifyCoinflip(proof).then((r) => { if (!stop) setCheck(r); });
    return () => { stop = true; };
  }, [proof]);

  async function join() {
    if (!getSession().pid) return void window.dispatchEvent(new Event("solzino:login"));
    if (!m) return;
    setBusy(true); setErr(null);
    try {
      await payCoinflip(m.stake / L, { action: "join", id, clientSeed: newClientSeed() });
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not join."); } finally { setBusy(false); }
  }
  async function cancel() {
    setBusy(true); setErr(null);
    try { await api("/api/coinflip", { method: "POST", body: { action: "cancel", id } }); onClose(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not cancel."); setBusy(false); }
  }

  const mine = m?.mySeat ?? null;
  const settled = m?.status === "settled";
  const el = t0 != null && clock ? clock - t0 : t0 != null ? 0 : null;
  const phase: "mining" | "hashed" | "toss" | "done" =
    el == null ? "done" : el < MINE_MS ? "mining" : el < HASH_MS ? "hashed" : el < SEQ_MS ? "toss" : "done";
  const animating = settled && t0 != null && !landed;
  const over = settled && (t0 == null || landed);

  // Sound for the outcome, a beat after the coin has stopped.
  const sounded = useRef<number | null>(null);
  const win = m?.winner ?? null;
  useEffect(() => {
    if (!over || !m || sounded.current === id || t0 == null) return;
    sounded.current = id;
    const outcome = !mine ? "done" : win === mine ? "win" : "lose";
    const h = window.setTimeout(() => { if (outcome === "win") bjWin(); else if (outcome === "lose") bjLose(); else settle(); }, 250);
    timers.current.push(h);
  }, [over, m, id, mine, win, t0]);

  const onDone = useCallback(() => setLanded(true), []);
  const winSeat = over ? win : null;
  const stateOf = (seat: CoinSeat): "win" | "lose" | null => (winSeat ? (winSeat === seat ? "win" : "lose") : null);
  const outcome = !over || !m ? null : !mine ? "done" : win === mine ? "win" : "lose";
  const winner = win === "A" ? m?.A : win === "B" ? m?.B : null;

  let pill = "Loading…";
  if (m) {
    if (m.status === "waiting") pill = "Waiting for opponent…";
    else if (m.status === "cancelled") pill = "Coinflip cancelled";
    else if (over) pill = `${m.result === "heads" ? "Heads" : "Tails"} · ${winner?.name ?? "Player"} wins`;
    else if (phase === "mining") pill = "Mining block…";
    else if (phase === "hashed") pill = "Block hashed";
    else pill = "Flipping…";
  }
  const rest: Side = over && m?.result ? m.result : "heads";
  const coinSize = 150;

  return (
    <div className="bj-modal" role="dialog" aria-modal="true" aria-label={`Coinflip #${id}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bj-game cf-game panel">
        <header className="bj-gh">
          <CoinChip side="heads" size={42} />
          <h2>Coinflip <span>#{id}</span></h2>
          <span className="bj-pot">Pot <svg className="sol" aria-hidden><use href="#sol" /></svg> {m ? sol(m.stake * 2) : "—"}</span>
          <button type="button" className="bj-x" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className={`bj-status-pill${over && outcome ? ` ${outcome}` : ""}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          {pill}
        </div>

        {m && (
          <div className="cf-table">
            <Player p={m.A} fallback="Creator" stake={m.stake} you={mine === "A"} state={stateOf("A")} />
            <div className="cf-center">
              {animating ? (
                <div className={`cf-banner ${phase}`} role="status" aria-live="polite">
                  <div className="bj-block" aria-hidden><i /><i /><i /><i /></div>
                  <div>
                    {phase === "mining" ? <><b>Mining block<span className="dots" /></b><small>Locking in the seeds for this flip</small></>
                      : phase === "hashed" ? <><b>Block hashed</b><small>Commit <code>{m.seedHash.slice(0, 20)}…</code></small></>
                      : <><b>Flipping…</b><small>Result locked in</small></>}
                  </div>
                </div>
              ) : <div className="cf-banner-gap" />}
              <CoinStage
                size={coinSize} rest={rest} result={m.result}
                startAt={animating && t0 != null ? t0 : null}
                onDone={onDone}
              />
              {over && m.result && (
                <div className={`cf-verdict${outcome ? ` ${outcome}` : ""}`}>
                  <b>{outcome === "win" ? "You" : outcome === "lose" ? (winner?.name ?? "Player") : (winner?.name ?? "Player")}</b>
                  <span>WON</span>
                  {mine && (
                    <small>
                      {outcome === "win" ? `+${sol(m.payout ?? 0)} SOL` : `You lost ${sol(m.stake)} SOL`}
                      {m.myPayout ? ` · ${payNote(m.myPayout.status, m.myPayout.kind)}` : ""}
                    </small>
                  )}
                </div>
              )}
            </div>
            <Player p={m.B} fallback="Waiting for opponent" stake={m.stake} you={mine === "B"} state={stateOf("B")} />
          </div>
        )}

        <div className="bj-actions">
          {m?.status === "waiting" && !mine && (
            <button type="button" className="bj-btn primary wide" disabled={busy} onClick={() => void join()}>
              {busy ? "Joining…" : `Join for ${sol(m.stake)} SOL as ${m.A?.side === "heads" ? "Tails" : "Heads"}`}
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
            <dl>
              <dt>Server seed hash (committed before anyone joined)</dt><dd><code>{m.seedHash}</code></dd>
              {proof && over ? (
                <>
                  <dt>Server seed (revealed)</dt><dd><code>{proof.serverSeed}</code></dd>
                  <dt>Creator client seed</dt><dd><code>{proof.creatorSeed}</code></dd>
                  <dt>Joiner client seed</dt><dd><code>{proof.joinerSeed}</code></dd>
                  <dt>Nonce (coinflip id)</dt><dd><code>{proof.matchId}</code></dd>
                  <dt>Digest</dt><dd><code>{proof.digest}</code></dd>
                </>
              ) : (
                <><dt>Server seed</dt><dd>Revealed when the flip ends.</dd></>
              )}
            </dl>
            {proof && over && (
              <p className="bj-checks">
                {check == null ? "Verifying in your browser…" : (
                  <>
                    <span className={check.commitMatches ? "ok" : "bad"}>{check.commitMatches ? "✓" : "✗"} SHA-256(server seed) equals the committed hash</span>
                    <span className={check.digestMatches ? "ok" : "bad"}>{check.digestMatches ? "✓" : "✗"} The digest comes from the seeds</span>
                    <span className={check.resultMatches ? "ok" : "bad"}>{check.resultMatches ? "✓" : "✗"} The coin landed on {proof.result} as the digest says</span>
                  </>
                )}
              </p>
            )}
            <p className="bj-note">
              digest = HMAC-SHA256(server seed, &quot;creatorSeed:joinerSeed:nonce&quot;). The first 32 bits as a number: even is heads (purple S), odd is tails (gold crown). Exactly 50/50. The creator picks a side, the joiner gets the other. The winner takes the pot minus the {m.feeBps / 100}% house fee.
            </p>
          </details>
        )}
      </div>
    </div>
  );
}

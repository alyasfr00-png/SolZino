import { randomBytes, createHash } from "node:crypto";
import { LEAD_MS, MAX_TIES, MOVES, PICK_MS, READY_MS, REVEAL_MS, WINS_NEEDED, roundWinner, validMove, type Move, type Seat } from "../rpsFair";
import { chain } from "./chain";
import { ApiError, DEV_CREDIT, FEE_BPS, LAMPORTS, MAX_BET, MIN_BET, assertEnabled } from "./config";
import { db, tx } from "./db";
import { credit, debit, ensureUser, isBanned, isMaintenance } from "./engine";

/**
 * Player vs player Rock Paper Scissors, best of 3. Both players pay the same stake. Each round both lock a move
 * (the server stores SHA-256(move:salt) at that moment) and the moves are revealed together. A tie replays the
 * round. First to 2 round wins takes the pot minus the house fee. Three ties in a row end the match: the leader
 * wins, or a level match is refunded in full with no fee. A player who doesn't pick in time gets a random move.
 * Payouts wait until the final reveal animation has finished.
 */

const LIST_LIMIT = 30;
const FINISHED_VISIBLE_MS = 30 * 60_000;
/** The last reveal plus a short pause on the result banner. */
export const END_MS = REVEAL_MS + 1500;

type Status = "waiting" | "playing" | "settled" | "cancelled";
type Round = { n: number; a: Move; b: Move; w: Seat | null; at: number; aSalt: string; bSalt: string; aHash: string; bHash: string; aAuto: boolean; bAuto: boolean };
type M = {
  id: number; status: Status; stake: number;
  a_did: string; a_pid: string; a_name: string; a_hue: number; a_payer: string | null;
  b_did: string | null; b_pid: string | null; b_name: string | null; b_hue: number | null; b_payer: string | null;
  round_no: number; round_start: number | null; a_score: number; b_score: number; ties: number; rounds: string;
  a_pick: string | null; a_salt: string | null; a_hash: string | null; b_pick: string | null; b_salt: string | null; b_hash: string | null;
  winner: Seat | null; fee: number | null; payout: number | null;
  a_tip: number | null; b_tip: number | null; a_notice: number | null; b_notice: number | null;
  created_at: number; started_at: number | null; settled_at: number | null;
};

const now = () => Date.now();
const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const run = (sql: string, ...args: unknown[]) => db().prepare(sql).run(...args);
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const roundsOf = (m: M): Round[] => { try { return JSON.parse(m.rounds) as Round[]; } catch { return []; } };

const g = globalThis as { __rpsReady?: boolean; __rpsTimer?: ReturnType<typeof setInterval>; __rpsPayBusy?: boolean; __rpsRetry?: Map<number, number> };
function ready() {
  if (g.__rpsReady) return;
  db().exec(`
    CREATE TABLE IF NOT EXISTS rps_matches(
      id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, stake INTEGER NOT NULL,
      a_did TEXT NOT NULL, a_pid TEXT NOT NULL, a_name TEXT NOT NULL, a_hue INTEGER NOT NULL, a_payer TEXT,
      b_did TEXT, b_pid TEXT, b_name TEXT, b_hue INTEGER, b_payer TEXT,
      round_no INTEGER NOT NULL DEFAULT 1, round_start INTEGER, a_score INTEGER NOT NULL DEFAULT 0, b_score INTEGER NOT NULL DEFAULT 0,
      ties INTEGER NOT NULL DEFAULT 0, rounds TEXT NOT NULL DEFAULT '[]',
      a_pick TEXT, a_salt TEXT, a_hash TEXT, b_pick TEXT, b_salt TEXT, b_hash TEXT,
      winner TEXT, fee INTEGER, payout INTEGER,
      a_tip INTEGER, b_tip INTEGER, a_notice INTEGER, b_notice INTEGER,
      created_at INTEGER NOT NULL, started_at INTEGER, settled_at INTEGER);
    CREATE TABLE IF NOT EXISTS rps_payouts(
      id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, seat TEXT NOT NULL, kind TEXT NOT NULL,
      did TEXT NOT NULL, lamports INTEGER NOT NULL, to_addr TEXT, status TEXT NOT NULL DEFAULT 'pending',
      sig TEXT, sent_at INTEGER, ready_at INTEGER NOT NULL DEFAULT 0, UNIQUE(match_id, seat, kind));
  `);
  g.__rpsReady = true;
  if (!g.__rpsTimer) {
    g.__rpsTimer = setInterval(() => { try { sweep(); } catch { /* next tick */ } void processPayouts().catch(() => {}); }, 2000);
    g.__rpsTimer.unref?.();
  }
}

const seatOf = (m: M, did: string | null): Seat | null => (!did ? null : m.a_did === did ? "A" : m.b_did === did ? "B" : null);

/* ---------- payments (same rules as coinflip) ---------- */

async function verifyStake(did: string, sig: string | null) {
  if (!sig) return null;
  if (sig.length <= 32) throw new ApiError("That payment signature is not valid.");
  const user = ensureUser(did);
  if (one("SELECT 1 FROM seen_sigs WHERE sig = ?", sig)) throw new ApiError("That payment was already used.");
  const paid = await chain.verifyIncomingTx(sig);
  if (!paid.memo || paid.memo.trim() !== user.deposit_code) throw new ApiError("That payment is not tagged for your account.");
  const signer = paid.feePayer || paid.from;
  if (!signer || !chain.isValidAddress(signer)) throw new ApiError("Could not read the wallet that signed that payment.");
  if (!user.wallet) run("UPDATE users SET wallet = ? WHERE did = ?", signer, did);
  return { lamports: paid.lamports, payer: signer };
}

type Paid = { lamports: number; payer: string } | null;
type Taken = { payer: string | null; parked: boolean; fromTip: number; noticeId: number | null };

function takeStake(did: string, stake: number, sig: string | null, paid: Paid, tag: string, noticeId: number | null): Taken {
  let fromTip = 0;
  if (noticeId != null) {
    const note = one<{ lamports: number; played: number }>(
      "SELECT lamports, COALESCE(played, 0) AS played FROM notices WHERE id = ? AND did = ? AND kind = 'tip'", noticeId, did);
    if (!note) throw new ApiError("That tip voucher is gone.");
    const row = one<{ tip_balance: number }>("SELECT tip_balance FROM users WHERE did = ?", did);
    fromTip = Math.min(Math.max(0, note.lamports - Number(note.played ?? 0)), Number(row?.tip_balance ?? 0), stake);
    if (fromTip <= 0) throw new ApiError("That voucher is already played.");
  }
  const fromWallet = stake - fromTip;
  const spendTip = () => {
    if (fromTip <= 0) return;
    const spent = run(
      "UPDATE users SET tip_balance = tip_balance - ?, playthrough = MAX(0, playthrough - ?) WHERE did = ? AND tip_balance >= ?",
      fromTip, fromTip, did, fromTip);
    if (Number(spent.changes) !== 1) throw new ApiError("Tip balance changed. Try again.");
    run("UPDATE notices SET played = played + ? WHERE id = ? AND did = ?", fromTip, noticeId, did);
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_wager", -fromTip, `rpstw-${randomBytes(4).toString("hex")}`, now());
  };
  if (paid && sig) {
    const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
    if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.");
    if (paid.lamports !== fromWallet) {
      run("UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?", paid.lamports, paid.lamports, did);
      run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_in", paid.lamports, sig, now());
      return { payer: null, parked: true, fromTip: 0, noticeId: null };
    }
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "rps_pay", -fromWallet, sig, now());
    spendTip();
    return { payer: paid.payer, parked: false, fromTip, noticeId };
  }
  if (fromWallet > 0) {
    if (!DEV_CREDIT) throw new ApiError("Send the stake from your Solana wallet to play.");
    debit(did, "rps_stake", fromWallet, `${tag}-${randomBytes(4).toString("hex")}`);
  }
  spendTip();
  return { payer: null, parked: false, fromTip, noticeId };
}
const PARKED_MSG = "That payment didn't match the stake, so it was added to your tip balance. It can't be withdrawn.";

function restoreTip(did: string, tip: number, noticeId: number | null, ref: string) {
  if (tip <= 0) return;
  run("UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?", tip, tip, did);
  if (noticeId != null) run("UPDATE notices SET played = MAX(0, played - ?) WHERE id = ? AND did = ?", tip, noticeId, did);
  run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "rps_tip_refund", tip, ref, now());
}

function payoutRow(m: M, seat: Seat, did: string, lamports: number, kind: string, payer: string | null, readyAt = 0) {
  if (lamports <= 0) return;
  run("INSERT OR IGNORE INTO rps_payouts(match_id, seat, kind, did, lamports, to_addr, ready_at) VALUES(?,?,?,?,?,?,?)", m.id, seat, kind, did, lamports, payer, readyAt);
}

function guard(did: string) {
  assertEnabled();
  if (isMaintenance()) throw new ApiError("The game is under maintenance.", 503);
  const u = ensureUser(did);
  if (isBanned(u.pid)) throw new ApiError("Your account is banned.", 403);
  return u;
}

/* ---------- state machine ---------- */

export async function createMatch(did: string, lamports: number, sig: string | null, noticeId: number | null = null) {
  ready();
  const user = guard(did);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_BET || lamports > MAX_BET) {
    throw new ApiError(`Stakes must be between ${MIN_BET / LAMPORTS} and ${MAX_BET / LAMPORTS} SOL.`);
  }
  const open = one<{ n: number }>("SELECT COUNT(*) AS n FROM rps_matches WHERE a_did = ? AND status = 'waiting'", did)?.n ?? 0;
  if (open >= 3) throw new ApiError("You already have 3 games waiting. Cancel one first.");
  const paid = await verifyStake(did, sig);
  const out = tx(() => {
    const { payer, parked, fromTip, noticeId: nid } = takeStake(did, lamports, sig, paid, "rps-new", noticeId);
    if (parked) return null;
    const res = run(
      `INSERT INTO rps_matches(status, stake, a_did, a_pid, a_name, a_hue, a_payer, a_tip, a_notice, created_at) VALUES('waiting',?,?,?,?,?,?,?,?,?)`,
      lamports, did, user.pid, user.name, user.hue, payer, fromTip, nid, now(),
    );
    return Number(res.lastInsertRowid);
  });
  if (out == null) throw new ApiError(PARKED_MSG);
  return { id: out };
}

export async function joinMatch(did: string, id: number, sig: string | null, noticeId: number | null = null) {
  ready();
  const user = guard(did);
  const pre = one<M>("SELECT * FROM rps_matches WHERE id = ?", id);
  if (!pre) throw new ApiError("Game not found.", 404);
  if (pre.status !== "waiting") throw new ApiError("That game already started.");
  if (pre.a_did === did) throw new ApiError("You can't join your own game.");
  const paid = await verifyStake(did, sig);
  let lost = false;
  let parkedNow = false;
  tx(() => {
    const m = one<M>("SELECT * FROM rps_matches WHERE id = ?", id)!;
    const { payer, parked, fromTip, noticeId: nid } = takeStake(did, m.stake, sig, paid, "rps-join", noticeId);
    if (parked) { parkedNow = true; return; }
    if (m.status !== "waiting" || m.a_did === did) {
      payoutRow(m, "B", did, m.stake - fromTip, "refund", payer);
      restoreTip(did, fromTip, nid, `rpsr${m.id}B${randomBytes(3).toString("hex")}`);
      lost = true;
      return;
    }
    const t = now();
    // Round 1 opens a moment after joining so both clients can show the countdown from the same instant.
    run(
      `UPDATE rps_matches SET status='playing', b_did=?, b_pid=?, b_name=?, b_hue=?, b_payer=?, b_tip=?, b_notice=?, started_at=?, round_start=?
       WHERE id=? AND status='waiting'`,
      did, user.pid, user.name, user.hue, payer, fromTip, nid, t, t + LEAD_MS + READY_MS, id,
    );
  });
  if (parkedNow) throw new ApiError(PARKED_MSG);
  void processPayouts();
  if (lost) throw new ApiError("Someone else just took that game. Your stake is being refunded.");
  return { id };
}

export async function cancelMatch(did: string, id: number) {
  ready();
  tx(() => {
    const m = one<M>("SELECT * FROM rps_matches WHERE id = ?", id);
    if (!m) throw new ApiError("Game not found.", 404);
    if (m.a_did !== did) throw new ApiError("Only the creator can cancel.", 403);
    const res = run("UPDATE rps_matches SET status='cancelled', settled_at=? WHERE id=? AND status='waiting'", now(), id);
    if (Number(res.changes) !== 1) throw new ApiError("That game already started.");
    const tip = Number(m.a_tip ?? 0);
    payoutRow(m, "A", did, m.stake - tip, "refund", m.a_payer);
    restoreTip(did, tip, m.a_notice ?? null, `rpsr${m.id}A`);
  });
  void processPayouts();
  return { ok: true as const };
}

/** Locks a move for this player. Resolves the round as soon as both are in. */
export function pick(did: string, id: number, move: unknown) {
  ready();
  guard(did);
  if (!validMove(move)) throw new ApiError("Pick rock, paper or scissors.");
  sweepOne(id);
  tx(() => {
    const m = one<M>("SELECT * FROM rps_matches WHERE id = ?", id);
    if (!m) throw new ApiError("Game not found.", 404);
    const seat = seatOf(m, did);
    if (!seat) throw new ApiError("You are not in this game.", 403);
    if (m.status !== "playing") throw new ApiError("This game is not running.");
    if (now() < (m.round_start ?? 0)) throw new ApiError("The round has not opened yet.");
    if ((seat === "A" ? m.a_hash : m.b_hash) != null) throw new ApiError("You already locked in a move this round.");
    lock(m, seat, move);
    const fresh = one<M>("SELECT * FROM rps_matches WHERE id = ?", id)!;
    if (fresh.a_hash && fresh.b_hash) resolve(fresh, now(), { a: false, b: false });
  });
  return { ok: true as const };
}

function lock(m: M, seat: Seat, move: Move) {
  const salt = randomBytes(12).toString("hex");
  const hash = sha(`${move}:${salt}`);
  if (seat === "A") run("UPDATE rps_matches SET a_pick=?, a_salt=?, a_hash=? WHERE id=?", move, salt, hash, m.id);
  else run("UPDATE rps_matches SET b_pick=?, b_salt=?, b_hash=? WHERE id=?", move, salt, hash, m.id);
}

/** Closes the current round, then either ends the match or schedules the next round after the reveal animation. */
function resolve(m: M, now0: number, auto: { a: boolean; b: boolean }) {
  // The reveal starts LEAD_MS from now: clients learn the result before the shake begins and all start it together.
  const t = now0 + LEAD_MS;
  const a = m.a_pick as Move, b = m.b_pick as Move;
  const w = roundWinner(a, b);
  const rounds = roundsOf(m);
  rounds.push({ n: m.round_no, a, b, w, at: t, aSalt: m.a_salt!, bSalt: m.b_salt!, aHash: m.a_hash!, bHash: m.b_hash!, aAuto: auto.a, bAuto: auto.b });
  const aScore = m.a_score + (w === "A" ? 1 : 0);
  const bScore = m.b_score + (w === "B" ? 1 : 0);
  const ties = w ? 0 : m.ties + 1;
  const reset = "a_pick=NULL, a_salt=NULL, a_hash=NULL, b_pick=NULL, b_salt=NULL, b_hash=NULL";
  const decided = aScore >= WINS_NEEDED || bScore >= WINS_NEEDED || ties >= MAX_TIES;
  if (!decided) {
    run(`UPDATE rps_matches SET rounds=?, a_score=?, b_score=?, ties=?, round_no=round_no+1, round_start=?, ${reset} WHERE id=?`,
      JSON.stringify(rounds), aScore, bScore, ties, t + REVEAL_MS, m.id);
    return;
  }
  const winner: Seat | null = aScore > bScore ? "A" : bScore > aScore ? "B" : null;
  const readyAt = t + END_MS;
  const pot = m.stake * 2;
  if (winner) {
    const fee = Math.floor((pot * FEE_BPS) / 10_000);
    const payout = pot - fee;
    run(`UPDATE rps_matches SET status='settled', rounds=?, a_score=?, b_score=?, ties=?, winner=?, fee=?, payout=?, settled_at=?, ${reset} WHERE id=?`,
      JSON.stringify(rounds), aScore, bScore, ties, winner, fee, payout, t, m.id);
    const row = one<M>("SELECT * FROM rps_matches WHERE id = ?", m.id)!;
    payoutRow(row, winner, winner === "A" ? row.a_did : row.b_did!, payout, "win", winner === "A" ? row.a_payer : row.b_payer, readyAt);
    run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", "HOUSE", "house_fee", fee, `rps${m.id}`, t);
  } else {
    // Level after three ties in a row: a draw, everyone gets the full stake back and no fee is taken.
    run(`UPDATE rps_matches SET status='settled', rounds=?, a_score=?, b_score=?, ties=?, winner=NULL, fee=0, payout=0, settled_at=?, ${reset} WHERE id=?`,
      JSON.stringify(rounds), aScore, bScore, ties, t, m.id);
    const row = one<M>("SELECT * FROM rps_matches WHERE id = ?", m.id)!;
    const aTip = Number(row.a_tip ?? 0), bTip = Number(row.b_tip ?? 0);
    payoutRow(row, "A", row.a_did, row.stake - aTip, "refund", row.a_payer, readyAt);
    payoutRow(row, "B", row.b_did!, row.stake - bTip, "refund", row.b_payer, readyAt);
    restoreTip(row.a_did, aTip, row.a_notice ?? null, `rpsr${row.id}A`);
    restoreTip(row.b_did!, bTip, row.b_notice ?? null, `rpsr${row.id}B`);
  }
}

/** A round whose timer ran out gets a random move for whoever didn't pick, then resolves. */
function sweepOne(id: number) {
  const m = one<M>("SELECT * FROM rps_matches WHERE id = ?", id);
  if (!m || m.status !== "playing" || m.round_start == null) return;
  const t = now();
  if (t < m.round_start + PICK_MS) return;
  tx(() => {
    const cur = one<M>("SELECT * FROM rps_matches WHERE id = ? AND status = 'playing'", id);
    if (!cur) return;
    const auto = { a: !cur.a_hash, b: !cur.b_hash };
    if (auto.a) lock(cur, "A", MOVES[randomBytes(1)[0] % 3]);
    if (auto.b) lock(cur, "B", MOVES[randomBytes(1)[0] % 3]);
    resolve(one<M>("SELECT * FROM rps_matches WHERE id = ?", id)!, t, auto);
  });
}

export function sweep() {
  ready();
  for (const r of all<{ id: number }>("SELECT id FROM rps_matches WHERE status = 'playing'")) sweepOne(r.id);
}

/* ---------- payouts ---------- */

export function failedPayouts() {
  ready();
  return all<{ id: number; match_id: number; kind: string; lamports: number; status: string; did: string }>(
    "SELECT id, match_id, kind, lamports, status, did FROM rps_payouts WHERE status = 'failed' ORDER BY id DESC LIMIT 30",
  ).map((p) => ({
    game: "rps" as const, label: "Rock Paper Scissors #" + p.match_id, ref: p.match_id, kind: p.kind, lamports: p.lamports, status: p.status,
    player: one<{ name: string }>("SELECT name FROM users WHERE did = ?", p.did)?.name ?? "unknown",
  }));
}

type P = { id: number; match_id: number; seat: Seat; kind: string; did: string; lamports: number; to_addr: string | null; status: string; sig: string | null; sent_at: number | null };

function destination(p: P): string | null {
  if (p.to_addr && chain.isValidAddress(p.to_addr)) return p.to_addr;
  const u = one<{ wallet: string | null }>("SELECT wallet FROM users WHERE did = ?", p.did);
  return u?.wallet && chain.isValidAddress(u.wallet) ? u.wallet : null;
}

export async function processPayouts() {
  ready();
  if (g.__rpsPayBusy) return;
  g.__rpsPayBusy = true;
  const retry = (g.__rpsRetry ??= new Map());
  try {
    for (const p of all<P>("SELECT * FROM rps_payouts WHERE status IN ('pending','submitted','failed') AND ready_at <= ? ORDER BY id LIMIT 20", now())) {
      if (now() < (retry.get(p.id) ?? 0)) continue;
      try {
        if (p.sig) {
          const st = await chain.txStatus(p.sig);
          if (st === "confirmed") {
            run("UPDATE rps_payouts SET status='sent' WHERE id=?", p.id);
            run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", p.did, "rps_payout", p.lamports, `rpsp${p.id}`, now());
            continue;
          }
          if (st === "pending" && now() - (p.sent_at ?? 0) < 45_000) continue;
          run("UPDATE rps_payouts SET sig=NULL, status='failed' WHERE id=?", p.id);
        }
        const to = destination(p);
        if (!to || !chain.houseAddress()) {
          tx(() => {
            const r = run("UPDATE rps_payouts SET status='ledger' WHERE id=? AND status != 'ledger' AND status != 'sent'", p.id);
            if (Number(r.changes) === 1) credit(p.did, "rps_credit", p.lamports, `rpsp${p.id}`);
          });
          continue;
        }
        const sig = await chain.sendSol(to, p.lamports);
        run("UPDATE rps_payouts SET status='submitted', sig=?, to_addr=?, sent_at=? WHERE id=?", sig, to, now(), p.id);
      } catch (err) {
        console.error("[solzino] rps payout failed, will retry:", err);
        retry.set(p.id, now() + 30_000);
      }
    }
  } finally {
    g.__rpsPayBusy = false;
  }
}

/* ---------- views ---------- */

const pfpFor = (pid: string | null) => (pid ? one<{ pfp: string | null }>("SELECT pfp FROM users WHERE pid = ?", pid)?.pfp ?? null : null);
/** The match is over and the last reveal animation has finished. */
const revealed = (m: M) => m.status === "settled" && (m.settled_at ?? 0) + END_MS <= now();

export async function listMatches(did: string | null) {
  ready();
  sweep();
  void processPayouts();
  const rows = all<M>(
    `SELECT * FROM rps_matches WHERE status IN ('waiting','playing') OR (status = 'settled' AND settled_at > ?) ORDER BY id DESC LIMIT ?`,
    now() - FINISHED_VISIBLE_MS, LIST_LIMIT,
  );
  return {
    minBet: MIN_BET, maxBet: MAX_BET, feeBps: FEE_BPS,
    matches: rows.map((m) => ({
      id: m.id, stake: m.stake, players: m.b_did ? 2 : 1,
      status: (m.status === "waiting" ? "waiting" : revealed(m) ? "settled" : "playing") as "waiting" | "playing" | "settled",
      mine: seatOf(m, did) != null, seat: seatOf(m, did), creator: m.a_name, opponent: m.b_name,
      creatorPid: m.a_pid, creatorHue: m.a_hue, creatorPfp: pfpFor(m.a_pid),
      opponentPid: m.b_pid, opponentHue: m.b_hue, opponentPfp: pfpFor(m.b_pid),
      winner: revealed(m) ? m.winner : null,
    })),
  };
}

export async function view(did: string | null, id: number) {
  ready();
  sweepOne(id);
  void processPayouts();
  const m = one<M>("SELECT * FROM rps_matches WHERE id = ?", id);
  if (!m) throw new ApiError("Game not found.", 404);
  const mine = seatOf(m, did);
  const over = m.status === "settled";
  const mk = (seat: Seat) => {
    const pid = seat === "A" ? m.a_pid : m.b_pid;
    if (!pid) return null;
    return { pid, name: (seat === "A" ? m.a_name : m.b_name)!, hue: (seat === "A" ? m.a_hue : m.b_hue)!, pfp: pfpFor(pid) };
  };
  const mineP = did && over
    ? one<{ kind: string; status: string; lamports: number }>("SELECT kind, status, lamports FROM rps_payouts WHERE match_id = ? AND did = ? ORDER BY id LIMIT 1", m.id, did)
    : undefined;
  const myPick = mine === "A" ? m.a_pick : mine === "B" ? m.b_pick : null;
  return {
    id: m.id, status: m.status, stake: m.stake, feeBps: FEE_BPS,
    mySeat: mine, A: mk("A"), B: mk("B"),
    roundNo: m.round_no, roundStart: m.round_start, pickMs: PICK_MS, revealMs: REVEAL_MS, endMs: END_MS,
    // Only the player's own move is shown mid-round; the other side shows as locked in with its hash.
    aLocked: m.a_hash != null, bLocked: m.b_hash != null, aHash: m.a_hash, bHash: m.b_hash,
    myPick: myPick as Move | null,
    scoreA: m.a_score, scoreB: m.b_score, ties: m.ties, rounds: roundsOf(m),
    winner: m.winner, fee: m.fee, payout: m.payout, startedAt: m.started_at, settledAt: m.settled_at,
    myPayout: mineP ? { kind: mineP.kind, status: mineP.status, lamports: mineP.lamports } : null,
    myTip: mine === "A" ? Number(m.a_tip ?? 0) : mine === "B" ? Number(m.b_tip ?? 0) : 0,
    balance: did ? ensureUser(did).balance : null, now: now(),
  };
}

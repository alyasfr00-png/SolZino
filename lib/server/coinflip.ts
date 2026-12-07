import { randomBytes } from "node:crypto";
import { flipCoin, otherSide, type CoinSeat, type CoinflipProof, type Side } from "../coinflipFair";
import { sha256Hex } from "../fair";
import { chain } from "./chain";
import { ApiError, DEV_CREDIT, FEE_BPS, LAMPORTS, MAX_BET, MIN_BET, assertEnabled } from "./config";
import { db, tx } from "./db";
import { credit, debit, ensureUser, isBanned, isMaintenance } from "./engine";

/**
 * Player vs player coinflip, 50/50. The creator picks heads or tails and the joiner gets the other side.
 * The server commits to a seed hash when the match is created; the result comes from that seed plus both
 * players' client seeds, so neither side can steer it, and anyone can recompute it afterwards.
 *
 * Money works like blackjack: each player pays the stake with the same wallet flow, the winner gets the pot
 * minus the house fee, cancelling a waiting match refunds the creator. Payouts wait until the coin animation
 * has finished before they are sent.
 */

/** Mining beat + block hashed beat + the coin toss, then a short pause on the result. Must match the client. */
export const REVEAL_MS = 2600 + 1700 + 3500 + 700;
const LIST_LIMIT = 30;
const FINISHED_VISIBLE_MS = 30 * 60_000;

type Status = "waiting" | "settled" | "cancelled";
type M = {
  id: number; status: Status; stake: number; server_seed: string; seed_hash: string; a_side: Side;
  a_did: string; a_pid: string; a_name: string; a_hue: number; a_payer: string | null; a_seed: string;
  b_did: string | null; b_pid: string | null; b_name: string | null; b_hue: number | null; b_payer: string | null; b_seed: string | null;
  digest: string | null; result: Side | null; winner: CoinSeat | null; fee: number | null; payout: number | null;
  a_tip: number | null; b_tip: number | null; a_notice: number | null; b_notice: number | null;
  created_at: number; started_at: number | null; settled_at: number | null;
};

const now = () => Date.now();
const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const run = (sql: string, ...args: unknown[]) => db().prepare(sql).run(...args);

const g = globalThis as { __cfReady?: boolean; __cfTimer?: ReturnType<typeof setInterval>; __cfPayBusy?: boolean; __cfRetry?: Map<number, number> };
function ready() {
  if (g.__cfReady) return;
  db().exec(`
    CREATE TABLE IF NOT EXISTS cf_matches(
      id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, stake INTEGER NOT NULL,
      server_seed TEXT NOT NULL, seed_hash TEXT NOT NULL, a_side TEXT NOT NULL,
      a_did TEXT NOT NULL, a_pid TEXT NOT NULL, a_name TEXT NOT NULL, a_hue INTEGER NOT NULL, a_payer TEXT, a_seed TEXT NOT NULL,
      b_did TEXT, b_pid TEXT, b_name TEXT, b_hue INTEGER, b_payer TEXT, b_seed TEXT,
      digest TEXT, result TEXT, winner TEXT, fee INTEGER, payout INTEGER,
      a_tip INTEGER, b_tip INTEGER, a_notice INTEGER, b_notice INTEGER,
      created_at INTEGER NOT NULL, started_at INTEGER, settled_at INTEGER);
    CREATE TABLE IF NOT EXISTS cf_payouts(
      id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, seat TEXT NOT NULL, kind TEXT NOT NULL,
      did TEXT NOT NULL, lamports INTEGER NOT NULL, to_addr TEXT, status TEXT NOT NULL DEFAULT 'pending',
      sig TEXT, sent_at INTEGER, ready_at INTEGER NOT NULL DEFAULT 0, UNIQUE(match_id, seat, kind));
  `);
  g.__cfReady = true;
  if (!g.__cfTimer) {
    g.__cfTimer = setInterval(() => { void processPayouts().catch(() => {}); }, 15_000);
    g.__cfTimer.unref?.();
  }
}

const seatOf = (m: M, did: string | null): CoinSeat | null => (!did ? null : m.a_did === did ? "A" : m.b_did === did ? "B" : null);
const validSeed = (s: unknown): s is string => typeof s === "string" && /^[0-9a-zA-Z_-]{8,64}$/.test(s);
const validSide = (s: unknown): s is Side => s === "heads" || s === "tails";
const sideOf = (m: M, seat: CoinSeat): Side => (seat === "A" ? m.a_side : otherSide(m.a_side));

/* ---------- payments (same rules as blackjack) ---------- */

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
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_wager", -fromTip, `cftw-${randomBytes(4).toString("hex")}`, now());
  };
  if (paid && sig) {
    const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
    if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.");
    if (paid.lamports !== fromWallet) {
      run("UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?", paid.lamports, paid.lamports, did);
      run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_in", paid.lamports, sig, now());
      return { payer: null, parked: true, fromTip: 0, noticeId: null };
    }
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "cf_pay", -fromWallet, sig, now());
    spendTip();
    return { payer: paid.payer, parked: false, fromTip, noticeId };
  }
  if (fromWallet > 0) {
    if (!DEV_CREDIT) throw new ApiError("Send the stake from your Solana wallet to play.");
    debit(did, "cf_stake", fromWallet, `${tag}-${randomBytes(4).toString("hex")}`);
  }
  spendTip();
  return { payer: null, parked: false, fromTip, noticeId };
}
const PARKED_MSG = "That payment didn't match the stake, so it was added to your tip balance. It can't be withdrawn.";

function restoreTip(did: string, tip: number, noticeId: number | null, ref: string) {
  if (tip <= 0) return;
  run("UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?", tip, tip, did);
  if (noticeId != null) run("UPDATE notices SET played = MAX(0, played - ?) WHERE id = ? AND did = ?", tip, noticeId, did);
  run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "cf_tip_refund", tip, ref, now());
}

function refundIn(m: M, seat: CoinSeat, did: string, lamports: number, kind: string, payer: string | null, readyAt = 0) {
  if (lamports <= 0) return;
  run("INSERT OR IGNORE INTO cf_payouts(match_id, seat, kind, did, lamports, to_addr, ready_at) VALUES(?,?,?,?,?,?,?)", m.id, seat, kind, did, lamports, payer, readyAt);
}

/* ---------- state machine ---------- */

function guard(did: string) {
  assertEnabled();
  if (isMaintenance()) throw new ApiError("The game is under maintenance.", 503);
  const u = ensureUser(did);
  if (isBanned(u.pid)) throw new ApiError("Your account is banned.", 403);
  return u;
}

export async function createMatch(did: string, lamports: number, side: unknown, clientSeed: unknown, sig: string | null, noticeId: number | null = null) {
  ready();
  const user = guard(did);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_BET || lamports > MAX_BET) {
    throw new ApiError(`Stakes must be between ${MIN_BET / LAMPORTS} and ${MAX_BET / LAMPORTS} SOL.`);
  }
  if (!validSide(side)) throw new ApiError("Pick heads or tails.");
  if (!validSeed(clientSeed)) throw new ApiError("Missing client seed.");
  const open = one<{ n: number }>("SELECT COUNT(*) AS n FROM cf_matches WHERE a_did = ? AND status = 'waiting'", did)?.n ?? 0;
  if (open >= 3) throw new ApiError("You already have 3 coinflips waiting. Cancel one first.");
  const paid = await verifyStake(did, sig);
  const serverSeed = randomBytes(32).toString("hex");
  const seedHash = await sha256Hex(serverSeed);
  const out = tx(() => {
    const { payer, parked, fromTip, noticeId: nid } = takeStake(did, lamports, sig, paid, "cf-new", noticeId);
    if (parked) return null;
    const res = run(
      `INSERT INTO cf_matches(status, stake, server_seed, seed_hash, a_side, a_did, a_pid, a_name, a_hue, a_payer, a_seed, a_tip, a_notice, created_at)
       VALUES('waiting',?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      lamports, serverSeed, seedHash, side, did, user.pid, user.name, user.hue, payer, clientSeed, fromTip, nid, now(),
    );
    return Number(res.lastInsertRowid);
  });
  if (out == null) throw new ApiError(PARKED_MSG);
  return { id: out };
}

export async function joinMatch(did: string, id: number, clientSeed: unknown, sig: string | null, noticeId: number | null = null) {
  ready();
  const user = guard(did);
  if (!validSeed(clientSeed)) throw new ApiError("Missing client seed.");
  const pre = one<M>("SELECT * FROM cf_matches WHERE id = ?", id);
  if (!pre) throw new ApiError("Coinflip not found.", 404);
  if (pre.status !== "waiting") throw new ApiError("That coinflip already started.");
  if (pre.a_did === did) throw new ApiError("You can't join your own coinflip.");
  const paid = await verifyStake(did, sig);
  const flip = await flipCoin(pre.server_seed, pre.a_seed, clientSeed, pre.id);
  let lost = false;
  let parkedNow = false;
  tx(() => {
    const m = one<M>("SELECT * FROM cf_matches WHERE id = ?", id)!;
    const { payer, parked, fromTip, noticeId: nid } = takeStake(did, m.stake, sig, paid, "cf-join", noticeId);
    if (parked) { parkedNow = true; return; }
    if (m.status !== "waiting" || m.a_did === did) {
      refundIn(m, "B", did, m.stake - fromTip, "refund", payer);
      restoreTip(did, fromTip, nid, `cfr${m.id}B${randomBytes(3).toString("hex")}`);
      lost = true;
      return;
    }
    const t = now();
    const winner: CoinSeat = flip.result === m.a_side ? "A" : "B";
    const pot = m.stake * 2;
    const fee = Math.floor((pot * FEE_BPS) / 10_000);
    const payout = pot - fee;
    const res = run(
      `UPDATE cf_matches SET status='settled', b_did=?, b_pid=?, b_name=?, b_hue=?, b_payer=?, b_seed=?, digest=?, result=?, winner=?,
       fee=?, payout=?, b_tip=?, b_notice=?, started_at=?, settled_at=? WHERE id=? AND status='waiting'`,
      did, user.pid, user.name, user.hue, payer, clientSeed, flip.digest, flip.result, winner, fee, payout, fromTip, nid, t, t, id,
    );
    if (Number(res.changes) !== 1) return;
    const row = one<M>("SELECT * FROM cf_matches WHERE id = ?", id)!;
    refundIn(row, winner, winner === "A" ? row.a_did : did, payout, "win", winner === "A" ? row.a_payer : payer, t + REVEAL_MS);
    run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", "HOUSE", "house_fee", fee, `cf${id}`, t);
  });
  if (parkedNow) throw new ApiError(PARKED_MSG);
  void processPayouts();
  if (lost) throw new ApiError("Someone else just took that coinflip. Your stake is being refunded.");
  return { id };
}

export async function cancelMatch(did: string, id: number) {
  ready();
  tx(() => {
    const m = one<M>("SELECT * FROM cf_matches WHERE id = ?", id);
    if (!m) throw new ApiError("Coinflip not found.", 404);
    if (m.a_did !== did) throw new ApiError("Only the creator can cancel.", 403);
    const res = run("UPDATE cf_matches SET status='cancelled', settled_at=? WHERE id=? AND status='waiting'", now(), id);
    if (Number(res.changes) !== 1) throw new ApiError("That coinflip already started.");
    const tip = Number(m.a_tip ?? 0);
    refundIn(m, "A", did, m.stake - tip, "refund", m.a_payer);
    restoreTip(did, tip, m.a_notice ?? null, `cfr${m.id}A`);
  });
  void processPayouts();
  return { ok: true as const };
}

/* ---------- payouts ---------- */

/** Payouts that are failing or stuck, for the owner and admin pages. */
export function failedPayouts() {
  ready();
  return all<{ id: number; match_id: number; kind: string; lamports: number; status: string; did: string }>(
    "SELECT id, match_id, kind, lamports, status, did FROM cf_payouts WHERE status = 'failed' ORDER BY id DESC LIMIT 30",
  ).map((p) => ({
    game: "coinflip" as const, label: "Coinflip #" + p.match_id, ref: p.match_id, kind: p.kind, lamports: p.lamports, status: p.status,
    player: one<{ name: string }>("SELECT name FROM users WHERE did = ?", p.did)?.name ?? "unknown",
  }));
}

type P = { id: number; match_id: number; seat: CoinSeat; kind: string; did: string; lamports: number; to_addr: string | null; status: string; sig: string | null; sent_at: number | null };

function destination(p: P): string | null {
  if (p.to_addr && chain.isValidAddress(p.to_addr)) return p.to_addr;
  const u = one<{ wallet: string | null }>("SELECT wallet FROM users WHERE did = ?", p.did);
  return u?.wallet && chain.isValidAddress(u.wallet) ? u.wallet : null;
}

export async function processPayouts() {
  ready();
  if (g.__cfPayBusy) return;
  g.__cfPayBusy = true;
  const retry = (g.__cfRetry ??= new Map());
  try {
    for (const p of all<P>("SELECT * FROM cf_payouts WHERE status IN ('pending','submitted','failed') AND ready_at <= ? ORDER BY id LIMIT 20", now())) {
      if (now() < (retry.get(p.id) ?? 0)) continue;
      try {
        if (p.sig) {
          const st = await chain.txStatus(p.sig);
          if (st === "confirmed") {
            run("UPDATE cf_payouts SET status='sent' WHERE id=?", p.id);
            run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", p.did, "cf_payout", p.lamports, `cfp${p.id}`, now());
            continue;
          }
          if (st === "pending" && now() - (p.sent_at ?? 0) < 45_000) continue;
          run("UPDATE cf_payouts SET sig=NULL, status='failed' WHERE id=?", p.id);
        }
        const to = destination(p);
        if (!to || !chain.houseAddress()) {
          tx(() => {
            const r = run("UPDATE cf_payouts SET status='ledger' WHERE id=? AND status != 'ledger' AND status != 'sent'", p.id);
            if (Number(r.changes) === 1) credit(p.did, "cf_credit", p.lamports, `cfp${p.id}`);
          });
          continue;
        }
        const sig = await chain.sendSol(to, p.lamports);
        run("UPDATE cf_payouts SET status='submitted', sig=?, to_addr=?, sent_at=? WHERE id=?", sig, to, now(), p.id);
      } catch (err) {
        console.error("[solzino] coinflip payout failed, will retry:", err);
        retry.set(p.id, now() + 30_000);
      }
    }
  } finally {
    g.__cfPayBusy = false;
  }
}

/* ---------- views ---------- */

const pfpFor = (pid: string | null) => (pid ? one<{ pfp: string | null }>("SELECT pfp FROM users WHERE pid = ?", pid)?.pfp ?? null : null);
const revealed = (m: M) => m.status === "settled" && (m.started_at ?? 0) + REVEAL_MS <= now();

export async function listMatches(did: string | null) {
  ready();
  void processPayouts();
  const rows = all<M>(
    `SELECT * FROM cf_matches WHERE status = 'waiting' OR (status = 'settled' AND settled_at > ?) ORDER BY id DESC LIMIT ?`,
    now() - FINISHED_VISIBLE_MS, LIST_LIMIT,
  );
  return {
    minBet: MIN_BET, maxBet: MAX_BET, feeBps: FEE_BPS,
    matches: rows.map((m) => ({
      id: m.id, stake: m.stake, players: m.b_did ? 2 : 1,
      // A flip that is still animating shows as in game, and nobody learns the winner from the list early.
      status: (m.status === "waiting" ? "waiting" : revealed(m) ? "settled" : "playing") as "waiting" | "playing" | "settled",
      mine: seatOf(m, did) != null, seat: seatOf(m, did), creator: m.a_name, opponent: m.b_name,
      creatorSide: m.a_side, creatorPid: m.a_pid, creatorHue: m.a_hue, creatorPfp: pfpFor(m.a_pid),
      opponentPid: m.b_pid, opponentHue: m.b_hue, opponentPfp: pfpFor(m.b_pid),
      winner: revealed(m) ? m.winner : null,
    })),
  };
}

export async function view(did: string | null, id: number) {
  ready();
  void processPayouts();
  const m = one<M>("SELECT * FROM cf_matches WHERE id = ?", id);
  if (!m) throw new ApiError("Coinflip not found.", 404);
  const mine = seatOf(m, did);
  const over = m.status === "settled";
  const mk = (seat: CoinSeat) => {
    const pid = seat === "A" ? m.a_pid : m.b_pid;
    if (!pid) return null;
    return {
      pid, name: (seat === "A" ? m.a_name : m.b_name)!, hue: (seat === "A" ? m.a_hue : m.b_hue)!, pfp: pfpFor(pid), side: sideOf(m, seat),
    };
  };
  const proof: (CoinflipProof & { fee: number | null }) | null = over && m.b_seed && m.digest && m.result
    ? {
      matchId: m.id, serverSeed: m.server_seed, seedHash: m.seed_hash, creatorSeed: m.a_seed, joinerSeed: m.b_seed,
      creatorSide: m.a_side, digest: m.digest, result: m.result, fee: m.fee,
    }
    : null;
  const mineP = did && over
    ? one<{ kind: string; status: string; lamports: number }>("SELECT kind, status, lamports FROM cf_payouts WHERE match_id = ? AND did = ? ORDER BY id LIMIT 1", m.id, did)
    : undefined;
  return {
    id: m.id, status: m.status, stake: m.stake, seedHash: m.seed_hash, feeBps: FEE_BPS,
    mySeat: mine, A: mk("A"), B: mk("B"), startedAt: m.started_at,
    result: m.result, winner: m.winner, fee: m.fee, payout: m.payout, revealMs: REVEAL_MS,
    myPayout: mineP ? { kind: mineP.kind, status: mineP.status, lamports: mineP.lamports } : null,
    myTip: mine === "A" ? Number(m.a_tip ?? 0) : mine === "B" ? Number(m.b_tip ?? 0) : 0,
    proof, balance: did ? ensureUser(did).balance : null, now: now(),
  };
}

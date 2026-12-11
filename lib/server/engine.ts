import { handValue } from "../blackjackFair";
import { levelsFor } from "./growth";
import { createHash, randomBytes } from "node:crypto";
import { computeOutcome, sha256Hex, type Proof } from "../fair";
import { HASH_BEAT_MS, LAND_MS, SPIN_MS } from "../game";
import type { ChatLine, ChatPin, Notice, ProfileStats, PublicBet, ServerState, WinInfo } from "../types";
import { chain } from "./chain";
import {
  ApiError, DEMO_BOTS, DEV_CREDIT, IS_MAINNET, FEE_BPS, LAMPORTS, MAX_BET, MAX_WITHDRAW, MIN_BET, MIN_WITHDRAW,
  HASH_LEAD, NETWORK, ROUND_MS, SHOW_MS, assertEnabled,
} from "./config";
import { db, tx } from "./db";

type RoundRow = {
  id: number; status: ServerState["round"]["status"]; seed: string; seed_hash: string; created_at: number;
  ends_at: number | null; target_slot: number | null; lock_at: number | null; draw_slot: number | null;
  blockhash: string | null; digest: string | null; ticket: number | null; total: number | null;
  fee: number | null; payout: number | null; winner_pid: string | null; winner_name: string | null;
  winner_hue: number | null; winner_lamports: number | null; settled_at: number | null;
  payout_sig: string | null; payout_status: string | null;
};
type BetRow = { id: number; round_id: number; pid: string; name: string; hue: number; did: string | null; lamports: number; at: number; payer: string | null };
type UserRow = {
  did: string; pid: string; name: string; hue: number; deposit_code: string; balance: number;
  wallet: string | null; username_set: number | null; pfp: string | null;
  tip_balance?: number; playthrough?: number;
};

const now = () => Date.now();
const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const run = (sql: string, ...args: unknown[]) => db().prepare(sql).run(...args);

/* ---------- users and balances ---------- */

export function ensureUser(did: string): UserRow {
  const existing = one<UserRow>("SELECT * FROM users WHERE did = ?", did);
  if (existing) return existing;
  const h = createHash("sha256").update(did).digest("hex");
  run(
    "INSERT OR IGNORE INTO users(did, pid, name, hue, deposit_code, balance, created_at) VALUES(?,?,?,?,?,0,?)",
    did, h.slice(0, 12), `player_${h.slice(0, 4)}`, parseInt(h.slice(4, 8), 16) % 360, `sz-${randomBytes(6).toString("hex")}`, now(),
  );
  return one<UserRow>("SELECT * FROM users WHERE did = ?", did)!;
}

const ledgerHas = (kind: string, ref: string) => !!one("SELECT 1 FROM ledger WHERE kind = ? AND ref = ?", kind, ref);

export function credit(did: string, kind: string, lamports: number, ref: string) {
  run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, kind, lamports, ref, now());
  run("UPDATE users SET balance = balance + ? WHERE did = ?", lamports, did);
}

export function debit(did: string, kind: string, lamports: number, ref: string) {
  const res = run("UPDATE users SET balance = balance - ? WHERE did = ? AND balance >= ?", lamports, did, lamports);
  if (Number(res.changes) !== 1) throw new ApiError("Not enough game balance. Add funds first.");
  run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, kind, -lamports, ref, now());
}

export const getBalance = (did: string) => ensureUser(did).balance;

/* ---------- rounds ---------- */

const currentRound = () => one<RoundRow>("SELECT * FROM rounds ORDER BY id DESC LIMIT 1");
const roundBets = (id: number) => all<BetRow>("SELECT * FROM bets WHERE round_id = ? ORDER BY id", id);

async function createRound() {
  const seed = randomBytes(32).toString("hex");
  run("INSERT INTO rounds(status, seed, seed_hash, created_at) VALUES('open', ?, ?, ?)", seed, await sha256Hex(seed), now());
}

let running: Promise<void> | null = null;
let lastBlockTry = 0;

/** Moves the current round forward. Safe to call from every request. */
export function tick() {
  if (!running) running = doTick().catch((err) => console.error("[solzino] tick failed:", err)).finally(() => { running = null; });
  return running;
}

async function retryOpenPayouts() {
  const due = all<{ id: number; payout: number; winner_pid: string; settled_at: number | null }>(
    `SELECT id, payout, winner_pid, settled_at FROM rounds
     WHERE status='settled' AND payout > 0 AND winner_pid IS NOT NULL
       AND payout_status IN ('pending','failed','submitted')
     ORDER BY id ASC LIMIT 3`,
  );
  const t = now();
  for (const row of due) {
    if (t < (row.settled_at ?? 0) + HASH_BEAT_MS + SPIN_MS + LAND_MS + 1_200) continue;
    const winner = one<{ did: string }>(
      "SELECT did FROM bets WHERE round_id = ? AND pid = ? AND did IS NOT NULL LIMIT 1",
      row.id, row.winner_pid,
    );
    if (winner?.did) await tryOnChainPayout(row.id, winner.did, row.payout, row.winner_pid);
  }
}

async function doTick() {
  await retryOpenPayouts();
  const r = currentRound();
  if (!r) return void (await createRound());
  const t = now();

  if (r.status === "open") {
    const players = one<{ c: number }>("SELECT COUNT(DISTINCT pid) AS c FROM bets WHERE round_id = ?", r.id)!.c;
    if (players >= 2) {
      run("UPDATE rounds SET status='countdown', ends_at=? WHERE id=? AND status='open'", t + ROUND_MS, r.id);
    }
    return;
  }
  if (r.status === "countdown") {
    // Stay open for the full 50s. The result block is picked only after the timer hits 0.
    if (t < (r.ends_at ?? 0)) return;
    const slot = await chain.getSlot();
    run(
      "UPDATE rounds SET status='locked', lock_at=?, target_slot=? WHERE id=? AND status='countdown'",
      t, slot + HASH_LEAD, r.id,
    );
    return;
  }
  if (r.status === "locked") {
    // Rounds locked by the old early-slot rule can still be aimed well into the future. Mine the next block instead.
    const slot = await chain.getSlot();
    if ((r.target_slot ?? 0) > slot + 15) {
      run("UPDATE rounds SET target_slot=? WHERE id=? AND status='locked'", slot + HASH_LEAD, r.id);
      return;
    }
    if (t - lastBlockTry < 1500) return;
    lastBlockTry = t;
    const res = await chain.blockhashFor(r.target_slot ?? 0);
    if (res && "blockhash" in res) return void (await settle(r, res));
    if ((res && "skipped" in res) || t - (r.lock_at ?? t) > 5 * 60_000) voidRound(r.id);
    return;
  }
  if (r.status === "settled") {
    // Next round opens about two seconds after the reel lands. Unpaid pots keep retrying after that.
    if (t >= (r.settled_at ?? 0) + HASH_BEAT_MS + SPIN_MS + LAND_MS + 2_800) await createRound();
  }
}

/**
 * Finalize a locked round.
 *
 * Money model (house wallet):
 * - Pot = sum of all bets this round (outcome.total). That full amount is what we split.
 * - House keeps fee = pot * FEE_BPS / 10000 (10% by default) — stays in the site wallet.
 * - Winner gets payout = pot - fee (90%) — credited to their game balance, then
 *   sent on-chain to their linked wallet when possible (not 90% of the whole house balance).
 */
async function settle(r: RoundRow, res: { slot: number; blockhash: string }) {
  const bets = roundBets(r.id);
  if (bets.length === 0) {
    voidRound(r.id);
    return;
  }

  const outcome = await computeOutcome(
    r.seed,
    res.blockhash,
    r.id,
    bets.map((b) => ({ pid: b.pid, lamports: b.lamports })),
  );

  // Admin-picked winner for the next round.
if (forcedWinner && bets.some((b) => b.pid === forcedWinner)) {
  outcome.winnerPid = forcedWinner;
  forcedWinner = null;
}

  // Full pot at the end of the round — never use house wallet balance for this.
  const potTotal = outcome.total;
  const fee = Math.floor((potTotal * FEE_BPS) / 10_000);
  const payout = potTotal - fee;

  const winnerBets = bets.filter((b) => b.pid === outcome.winnerPid);
  const first = winnerBets[0];
  if (!first) {
    voidRound(r.id);
    return;
  }
  const winnerLamports = winnerBets.reduce((s, b) => s + b.lamports, 0);

  // 1) Lock settlement numbers. No separate "game balance" — winners are paid to their Privy wallet.
  const settled = tx(() => {
    const upd = run(
      `UPDATE rounds SET status='settled', draw_slot=?, blockhash=?, digest=?, ticket=?, total=?, fee=?, payout=?,
       winner_pid=?, winner_name=?, winner_hue=?, winner_lamports=?, settled_at=?, payout_status='pending'
       WHERE id=? AND status='locked'`,
      res.slot, res.blockhash, outcome.digest, outcome.ticket, potTotal, fee, payout,
      outcome.winnerPid, first.name, first.hue, winnerLamports, now(), r.id,
    );
    if (Number(upd.changes) !== 1) return false;
    if (!ledgerHas("house_fee", `r${r.id}`)) {
      run(
        "INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)",
        "HOUSE", "house_fee", fee, `r${r.id}`, now(),
      );
    }
    return true;
  });
  if (!settled) return;

  if (!first.did) {
    // Bot win — nothing to send on-chain.
    run("UPDATE rounds SET payout_status='ledger' WHERE id=?", r.id);
  }
}

/** Pay the wallet that signed this round's bet. A later wallet change cannot redirect it. */
function payoutAddressFor(did: string, roundId: number, winnerPid: string): string | null {
  const payer = one<{ payer: string | null }>(
    "SELECT payer FROM bets WHERE round_id = ? AND pid = ? AND payer IS NOT NULL LIMIT 1",
    roundId, winnerPid,
  );
  if (payer?.payer && chain.isValidAddress(payer.payer)) return payer.payer;
  const user = one<UserRow>("SELECT * FROM users WHERE did = ?", did);
  if (user?.wallet && chain.isValidAddress(user.wallet)) return user.wallet;
  const last = one<{ to_addr: string }>(
    "SELECT to_addr FROM withdrawals WHERE did = ? AND status = 'sent' ORDER BY id DESC LIMIT 1",
    did,
  );
  if (last?.to_addr && chain.isValidAddress(last.to_addr)) return last.to_addr;
  return null;
}

const payoutRetryAt = new Map<number, number>();
const payoutSentAt = new Map<number, number>();
const payoutLastError = new Map<number, string>();

function markPayoutSent(roundId: number, did: string, amount: number, sig: string) {
  if (!ledgerHas("payout_sent", `r${roundId}`)) {
    run(
      "INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)",
      did, "payout_sent", amount, `r${roundId}`, now(),
    );
  }
  run("UPDATE withdrawals SET status='sent' WHERE sig=?", sig);
  run("UPDATE rounds SET payout_status='sent', payout_sig=? WHERE id=?", sig, roundId);
  payoutLastError.delete(roundId);
}

/**
 * Send exactly `amount` lamports (the 90% pot share) to the winner's wallet.
 * Does NOT send a percentage of the house wallet balance.
 */
async function tryOnChainPayout(roundId: number, did: string, amount: number, winnerPid: string) {
  if (ledgerHas("payout_sent", `r${roundId}`)) {
    run("UPDATE rounds SET payout_status='sent' WHERE id=?", roundId);
    return;
  }
  if (ledgerHas("payout_credit", `r${roundId}`)) {
    run("UPDATE rounds SET payout_status='ledger' WHERE id=? AND payout_status != 'sent'", roundId);
    return;
  }
  if (now() < (payoutRetryAt.get(roundId) ?? 0)) return;

  const row = one<{ payout_sig: string | null; payout_status: string | null }>(
    "SELECT payout_sig, payout_status FROM rounds WHERE id = ?",
    roundId,
  );
  if (row?.payout_sig) {
    let st: "confirmed" | "failed" | "pending" = "pending";
    try {
      st = await chain.txStatus(row.payout_sig);
    } catch (err) {
      console.error("[solzino] payout status check failed, will retry:", err);
      payoutRetryAt.set(roundId, now() + 8_000);
      return;
    }
    if (st === "confirmed") {
      payoutSentAt.delete(roundId);
      markPayoutSent(roundId, did, amount, row.payout_sig);
      return;
    }
    if (st === "pending") {
      const since = payoutSentAt.get(roundId) ?? now();
      payoutSentAt.set(roundId, since);
      // A signature that never lands (dropped or expired blockhash) is sent again.
      if (now() - since < 45_000) return;
    }
    payoutSentAt.delete(roundId);
    run("UPDATE rounds SET payout_sig=NULL, payout_status='failed' WHERE id=? AND payout_status!='sent'", roundId);
  }

  const to = payoutAddressFor(did, roundId, winnerPid);
  if (!to || !chain.houseAddress()) {
    creditPotShare(roundId, did, amount);
    return;
  }

  let sig: string;
  try {
    sig = await chain.sendSol(to, amount);
  } catch (err) {
    console.error("[solzino] on-chain pot payout failed, will retry:", err);
    payoutLastError.set(roundId, err instanceof Error ? err.message.slice(0, 180) : "Payout failed");
    run("UPDATE rounds SET payout_status='failed' WHERE id=? AND payout_status!='sent'", roundId);
    // A short house wallet fails before anything is broadcast. Don't open a new withdrawal row every retry.
    payoutRetryAt.set(roundId, now() + 30_000);
    return;
  }

  run(
    "INSERT INTO withdrawals(did, to_addr, lamports, status, sig, at) VALUES(?,?,?,'pending',?,?)",
    did, to, amount, sig, now(),
  );
  // Save the signature before we know it confirmed, so a retry confirms this send instead of paying again.
  run("UPDATE rounds SET payout_status='submitted', payout_sig=? WHERE id=?", sig, roundId);
  payoutSentAt.set(roundId, now());
}

/** Credit the 90% pot share once when it cannot be sent on-chain. */
function creditPotShare(roundId: number, did: string, amount: number) {
  if (ledgerHas("payout_sent", `r${roundId}`) || ledgerHas("payout_credit", `r${roundId}`)) {
    run("UPDATE rounds SET payout_status='ledger' WHERE id=? AND payout_status != 'sent'", roundId);
    return;
  }
  tx(() => {
    if (ledgerHas("payout_sent", `r${roundId}`) || ledgerHas("payout_credit", `r${roundId}`)) return;
    credit(did, "payout_credit", amount, `r${roundId}`);
    run("UPDATE rounds SET payout_status='ledger' WHERE id=?", roundId);
  });
}

const MAX_PFP = 48_000;

/** Save a small profile photo so every player can see it, not just this browser. */
export function setPfp(did: string, raw: string) {
  const pfp = raw.trim();
  if (!/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=\s]+$/i.test(pfp) || pfp.length > MAX_PFP) {
    throw new ApiError("That photo could not be saved. Use a smaller image.");
  }
  ensureUser(did);
  run("UPDATE users SET pfp = ? WHERE did = ?", pfp, did);
  return pfp;
}

function pfpFor(pid: string | null | undefined) {
  if (!pid) return null;
  return one<{ pfp: string | null }>("SELECT pfp FROM users WHERE pid = ?", pid)?.pfp ?? null;
}

/** Set or change the display username. */
const RESERVED_NAMES = /^(owner|admin|administrator|staff|mod|moderator|support|solzino)$/i;

export function setUsername(did: string, raw: string) {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 20) throw new ApiError("Username must be 2–20 characters.");
  if (!/^[a-zA-Z0-9_ ]+$/.test(name)) throw new ApiError("Username can only use letters, numbers, spaces, and underscores.");
  const user = ensureUser(did);
  if (RESERVED_NAMES.test(name) && user.name.toLowerCase() !== name.toLowerCase()) throw new ApiError("That username is reserved.");
  const taken = one<{ did: string }>("SELECT did FROM users WHERE lower(name) = lower(?) AND did != ?", name, did);
  if (taken) throw new ApiError("Username is already taken.");
  run("UPDATE users SET name = ?, username_set = 1 WHERE did = ?", name, did);
  return name;
}

/** Save preferred payout wallet (used for auto 90% pot sends). */
export function setPayoutWallet(did: string, address: string) {
  assertEnabled();
  const to = address.trim();
  if (!chain.isValidAddress(to)) throw new ApiError("That is not a valid Solana address.");
  ensureUser(did);
  run("UPDATE users SET wallet = ? WHERE did = ?", to, did);
  return to;
}

function voidRound(id: number) {
  tx(() => {
    const upd = run("UPDATE rounds SET status='void', settled_at=? WHERE id=? AND status IN ('locked','countdown','open')", now(), id);
    if (Number(upd.changes) !== 1) return;
    const owed = all<{ did: string; sum: number }>("SELECT did, SUM(lamports) AS sum FROM bets WHERE round_id=? AND did IS NOT NULL GROUP BY did", id);
    for (const o of owed) credit(o.did, "refund", o.sum, `r${id}:${o.did}`);
  });
}


/* ---------- admin ---------- */

export function isMaintenance(): boolean {
  const row = one<{ value: string }>("SELECT value FROM settings WHERE key = 'maintenance'");
  return row?.value === "1";
}

export function setMaintenance(on: boolean) {
  run("INSERT INTO settings(key, value) VALUES('maintenance', ?) ON CONFLICT(key) DO UPDATE SET value = ?", on ? "1" : "0", on ? "1" : "0");
}

export function isBanned(pid: string): boolean {
  return !!one("SELECT 1 FROM bans WHERE pid = ?", pid);
}

export function banUser(pid: string, reason = "") {
  run("INSERT OR REPLACE INTO bans(pid, reason, at) VALUES(?,?,?)", pid, reason, now());
}

export function unbanUser(pid: string) {
  run("DELETE FROM bans WHERE pid = ?", pid);
}

export function listBans() {
  return all<{ pid: string; reason: string; at: number }>("SELECT pid, reason, at FROM bans ORDER BY at DESC");
}

export type PayoutIssue = {
  id: number;
  payout: number;
  status: string;
  sig: string | null;
  winner: string | null;
  winnerPid: string | null;
  settledAt: number | null;
  error: string | null;
};

/** Settled rounds whose SOL has not reached the winner yet. */
export function payoutIssues(): PayoutIssue[] {
  const rows = all<{
    id: number; payout: number; payout_status: string | null; payout_sig: string | null;
    winner_name: string | null; winner_pid: string | null; settled_at: number | null;
  }>(
    `SELECT id, payout, payout_status, payout_sig, winner_name, winner_pid, settled_at
     FROM rounds
     WHERE status = 'settled' AND COALESCE(payout, 0) > 0
       AND COALESCE(payout_status, 'pending') NOT IN ('sent', 'ledger')
     ORDER BY id DESC LIMIT 30`,
  );
  return rows.map((row) => ({
    id: row.id,
    payout: row.payout,
    status: row.payout_status ?? "pending",
    sig: row.payout_sig,
    winner: row.winner_name,
    winnerPid: row.winner_pid,
    settledAt: row.settled_at,
    error: payoutLastError.get(row.id) ?? null,
  }));
}

/** Skip the wait and try the on-chain payout again. Does not change who won. */
export async function retryPayout(roundId: number) {
  const row = one<{ id: number; payout: number | null; winner_pid: string | null; payout_status: string | null }>(
    "SELECT id, payout, winner_pid, payout_status FROM rounds WHERE id = ? AND status = 'settled'",
    roundId,
  );
  if (!row?.payout || !row.winner_pid) throw new ApiError("That round has no payout to send.");
  if (row.payout_status === "sent") throw new ApiError("That payout already went out.");
  const winner = one<{ did: string }>(
    "SELECT did FROM bets WHERE round_id = ? AND pid = ? AND did IS NOT NULL LIMIT 1",
    row.id, row.winner_pid,
  );
  if (!winner?.did) throw new ApiError("No account is tied to that winner.");
  payoutRetryAt.delete(row.id);
  await tryOnChainPayout(row.id, winner.did, row.payout, row.winner_pid);
}

/** Admin force-win: pick who wins the next jackpot round they are in. The fairness proof will not verify for a forced round. */
let forcedWinner: string | null = null;
export function setForcedWinner(pid: string | null) {
  forcedWinner = pid || null;
  return forcedWinner;
}
export function forceWinState() {
  const r = currentRound();
  const bettors = r ? [...new Map(roundBets(r.id).map((b) => [b.pid, b.name])).entries()].map(([pid, name]) => ({ pid, name })) : [];
  return { enabled: true, pid: forcedWinner, bettors };
}

export function adminStats() {
  const fees = one<{ s: number }>("SELECT COALESCE(SUM(lamports),0) AS s FROM ledger WHERE kind = 'house_fee'")?.s ?? 0;
  const rounds = one<{ c: number }>("SELECT COUNT(*) AS c FROM rounds WHERE status = 'settled'")?.c ?? 0;
  const volume = one<{ s: number }>("SELECT COALESCE(SUM(total),0) AS s FROM rounds WHERE status = 'settled'")?.s ?? 0;
  return { fees, rounds, volume, maintenance: isMaintenance() };
}

/* ---------- play-money bots (test networks only) ---------- */

const BOTS: [string, number][] = [["Mara", 16], ["Kite", 158], ["Nox", 222], ["Vela", 336], ["Jun", 46], ["Orin", 198]];
const BOT_BETS = [0.05, 0.1, 0.25, 0.5, 1];

function addBots(roundId: number) {
  const picks = [...BOTS].sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 2));
  for (const [name, hue] of picks) {
    const lamports = Math.round(BOT_BETS[Math.floor(Math.random() * BOT_BETS.length)] * LAMPORTS);
    run("INSERT INTO bets(round_id, pid, name, hue, did, lamports, at) VALUES(?,?,?,?,NULL,?,?)", roundId, `bot_${name.toLowerCase()}`, name, hue, lamports, now());
  }
}

/* ---------- player actions ---------- */

/**
 * Join the pot. Real play: `sig` is a Solana tx that sent `lamports` from the player's
 * Privy wallet to the house wallet. There is no separate "game balance" — the Privy
 * wallet is the player's balance.
 *
 * Demo/dev only: without `sig`, falls back to internal ledger if DEV_CREDIT is on.
 */
export async function placeBet(did: string, lamports: number, sig?: string | null, noticeId?: number | null) {
  assertEnabled();
  if (isMaintenance()) throw new ApiError("The game is under maintenance. Betting is paused.", 503);
  const user = ensureUser(did);
  if (isBanned(user.pid)) throw new ApiError("Your account is banned.", 403);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_BET || lamports > MAX_BET) {
    throw new ApiError(`Bets must be between ${MIN_BET / LAMPORTS} and ${MAX_BET / LAMPORTS} SOL.`);
  }
  await tick();

  const hasSig = typeof sig === "string" && sig.length > 32;
  let paidLamports = 0;
  let payer = user.wallet;
  let parked = false;

  // Wallet covers only what the tip balance does not. Tip SOL is already at the house.
  if (hasSig) {
    if (one("SELECT 1 FROM seen_sigs WHERE sig = ?", sig)) {
      throw new ApiError("That payment was already used.", 400);
    }
    const paid = await chain.verifyIncomingTx(sig!);
    if (!paid.memo || paid.memo.trim() !== user.deposit_code) {
      throw new ApiError("That payment is not tagged for your account.", 400);
    }
    const signer = paid.feePayer || paid.from;
    if (!signer || !chain.isValidAddress(signer)) {
      throw new ApiError("Could not read the wallet that signed that payment.", 400);
    }
    // First payment links the wallet. A later payment never retargets it — the round pays bets.payer.
    if (!user.wallet) run("UPDATE users SET wallet = ? WHERE did = ?", signer, did);
    payer = signer;
    paidLamports = paid.lamports;
  }

  tx(() => {
    const r = currentRound();
    const open = r && (r.status === "open" || (r.status === "countdown" && now() < (r.ends_at ?? 0)));
    if (!r || !open) throw new ApiError("Betting is closed for this round. The next one opens in a few seconds.");
    const row = one<UserRow>("SELECT * FROM users WHERE did = ?", did);
    // A tip is spent only when the player taps that voucher and then joins.
    let fromTip = 0;
    if (noticeId != null) {
      const note = one<{ lamports: number; played: number }>(
        "SELECT lamports, COALESCE(played, 0) AS played FROM notices WHERE id = ? AND did = ? AND kind = 'tip'",
        noticeId, did,
      );
      if (!note) throw new ApiError("That tip voucher is gone.", 400);
      const leftOnVoucher = Math.max(0, note.lamports - Number(note.played ?? 0));
      fromTip = Math.min(leftOnVoucher, Number(row?.tip_balance ?? 0), lamports);
      if (fromTip <= 0) throw new ApiError("That voucher is already played.", 400);
    }
    const fromWallet = lamports - fromTip;

    if (hasSig && paidLamports !== fromWallet) {
      // Keep the SOL at the house as tip balance. Leaving the sig unseen would let the
      // deposit scanner turn it into cash-out balance.
      const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
      if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.", 400);
      run(
        "UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?",
        paidLamports, paidLamports, did,
      );
      run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_in", paidLamports, sig, now());
      parked = true;
      return;
    }
    if (fromWallet > 0 && hasSig) {
      const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
      if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.", 400);
      run(
        "INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)",
        did, "bet_pay", -fromWallet, sig, now(),
      );
    } else if (fromWallet > 0) {
      if (!DEV_CREDIT) throw new ApiError("Send the rest of the bet from your Solana wallet to join the pot.", 400);
      debit(did, "bet", fromWallet, `bet-${r.id}-${randomBytes(4).toString("hex")}`);
    }

    if (fromTip > 0) {
      const spent = run(
        "UPDATE users SET tip_balance = tip_balance - ?, playthrough = MAX(0, playthrough - ?) WHERE did = ? AND tip_balance >= ?",
        fromTip, fromTip, did, fromTip,
      );
      if (Number(spent.changes) !== 1) throw new ApiError("Tip balance changed. Try again.");
      if (noticeId != null) {
        run("UPDATE notices SET played = played + ? WHERE id = ? AND did = ?", fromTip, noticeId, did);
      }
      run(
        "INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)",
        did, "tip_wager", -fromTip, `tw-${r.id}-${randomBytes(4).toString("hex")}`, now(),
      );
    }

    run(
      "INSERT INTO bets(round_id, pid, name, hue, did, lamports, at, payer, sig) VALUES(?,?,?,?,?,?,?,?,?)",
      r.id, user.pid, user.name, user.hue, did, lamports, now(), payer, hasSig ? sig : null,
    );
    if (DEMO_BOTS && r.status === "open" && !one("SELECT 1 FROM bets WHERE round_id=? AND did IS NULL", r.id)) addBots(r.id);
  });
  if (parked) {
    throw new ApiError("That payment didn't match the bet, so it was added to your tip balance. Play it in the jackpot. It can't be withdrawn.", 400);
  }
  await tick();
  return { ok: true as const };
}

/** SOL sent to the house for another player. It lands in their tip balance, never their cash-out balance. */
export async function sendTip(fromDid: string, toPid: string, lamports: number, sig: string) {
  assertEnabled();
  if (isMaintenance()) throw new ApiError("The game is under maintenance.", 503);
  const from = ensureUser(fromDid);
  if (isBanned(from.pid)) throw new ApiError("Your account is banned.", 403);
  if (!/^[a-z0-9_]{3,40}$/.test(toPid)) throw new ApiError("That player can't be tipped.");
  if (from.pid === toPid) throw new ApiError("You can't tip yourself.");
  if (toPid.startsWith("bot_")) throw new ApiError("Bots can't be tipped.");
  const to = one<UserRow>("SELECT * FROM users WHERE pid = ?", toPid);
  if (!to) throw new ApiError("That player isn't signed up yet.", 404);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_BET || lamports > MAX_BET) {
    throw new ApiError(`Tips must be between ${MIN_BET / LAMPORTS} and ${MAX_BET / LAMPORTS} SOL.`);
  }
  if (!sig || sig.length < 32) throw new ApiError("Send the tip from your Solana wallet.");
  if (one("SELECT 1 FROM seen_sigs WHERE sig = ?", sig)) throw new ApiError("That payment was already used.", 400);

  const paid = await chain.verifyIncomingTx(sig);
  if (paid.memo?.trim() !== `tip:${to.pid}`) throw new ApiError("That payment is not tagged as this tip.", 400);
  if (paid.lamports !== lamports) throw new ApiError("Payment amount does not match the tip.", 400);
  const signer = paid.feePayer || paid.from;
  if (!signer || !chain.isValidAddress(signer)) throw new ApiError("Could not read the wallet that signed that tip.", 400);
  if (from.wallet && signer !== from.wallet) throw new ApiError("Pay the tip from your own wallet.", 400);

  tx(() => {
    const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
    if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.", 400);
    if (!from.wallet) run("UPDATE users SET wallet = ? WHERE did = ? AND wallet IS NULL", signer, from.did);
    run(
      "UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?",
      lamports, lamports, to.did,
    );
    run(
      "INSERT INTO notices(did, kind, from_name, lamports, at, seen) VALUES(?,?,?,?,?,0)",
      to.did, "tip", from.name, lamports, now(),
    );
    run(
      "INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)",
      to.did, "tip_in", lamports, sig, now(),
    );
  });
  return { ok: true as const };
}

export function markNoticesSeen(did: string) {
  ensureUser(did);
  run("UPDATE notices SET seen = 1 WHERE did = ? AND seen = 0", did);
  return { ok: true as const };
}

function noticesFor(did: string): Notice[] {
  const rows = all<{ id: number; from_name: string | null; lamports: number; played: number; at: number; seen: number }>(
    "SELECT id, from_name, lamports, COALESCE(played, 0) AS played, at, seen FROM notices WHERE did = ? ORDER BY id DESC LIMIT 20",
    did,
  );
  return rows.map((n) => ({
    id: n.id,
    kind: "tip" as const,
    fromName: n.from_name || "Someone",
    lamports: n.lamports,
    played: Number(n.played ?? 0),
    at: n.at,
    seen: n.seen === 1,
  }));
}

let lastScan = 0;
export async function scanDeposits(did: string) {
  assertEnabled();
  if (now() - lastScan >= 2000) {
    lastScan = now();
    const found = await chain.recentDeposits((sig) => !!one("SELECT 1 FROM seen_sigs WHERE sig = ?", sig));
    for (const f of found) {
      tx(() => {
        run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", f.sig);
        if (!f.memo || f.lamports <= 0) return;
        const owner = one<{ did: string }>("SELECT did FROM users WHERE deposit_code = ?", f.memo.trim());
        if (owner && !ledgerHas("deposit", f.sig)) credit(owner.did, "deposit", f.lamports, f.sig);
      });
    }
  }
  return getBalance(did);
}

export async function withdraw(did: string, to: string, lamports: number) {
  assertEnabled();
  if (!chain.isValidAddress(to)) throw new ApiError("That is not a valid Solana address.");
  // Remember for automatic pot payouts next time they win.
  run("UPDATE users SET wallet = ? WHERE did = ?", to, did);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_WITHDRAW || lamports > MAX_WITHDRAW) {
    throw new ApiError(`Cash-outs must be between ${MIN_WITHDRAW / LAMPORTS} and ${MAX_WITHDRAW / LAMPORTS} SOL.`);
  }
  const holder = ensureUser(did);
  if (holder.balance < lamports && Number(holder.tip_balance ?? 0) > 0) {
    throw new ApiError("Tip balance has to be played in the jackpot. It can't be withdrawn.");
  }
  const id = tx(() => {
    debit(did, "withdraw", lamports, `w-${randomBytes(6).toString("hex")}`);
    return Number(run("INSERT INTO withdrawals(did, to_addr, lamports, status, at) VALUES(?,?,?,'pending',?)", did, to, lamports, now()).lastInsertRowid);
  });
  try {
    const sig = await chain.sendSol(to, lamports);
    run("UPDATE withdrawals SET status='sent', sig=? WHERE id=?", sig, id);
  } catch (err) {
    tx(() => {
      credit(did, "withdraw_refund", lamports, `wr-${id}`);
      run("UPDATE withdrawals SET status='failed' WHERE id=?", id);
    });
    throw err instanceof ApiError ? err : new ApiError("The cash-out failed, so your balance was restored.", 502);
  }
  return getBalance(did);
}

/** Test networks only: 1 free play-money SOL per user per clock hour. */
export function devCredit(did: string) {
  if (!DEV_CREDIT) throw new ApiError("Test credit is not available here.", 403);
  ensureUser(did);
  const ref = `dc-${did}-${Math.floor(now() / 3_600_000)}`;
  if (ledgerHas("dev_credit", ref)) throw new ApiError("You already claimed test credit this hour. Try again next hour.");
  tx(() => credit(did, "dev_credit", LAMPORTS, ref));
  return getBalance(did);
}

/* ---------- read side ---------- */

export function profile(pid: string, viewerDid: string | null): ProfileStats {
  if (!/^[a-z0-9_]{3,40}$/.test(pid)) throw new ApiError("Player not found.", 404);
  const user = one<UserRow>("SELECT * FROM users WHERE pid = ?", pid);
  const seen = one<BetRow>("SELECT * FROM bets WHERE pid = ? ORDER BY id DESC LIMIT 1", pid);
  if (!user && !seen) throw new ApiError("Player not found.", 404);
  const played = one<{ wagered: number; rounds: number }>(
    `SELECT COALESCE(SUM(b.lamports), 0) AS wagered, COUNT(DISTINCT b.round_id) AS rounds
     FROM bets b JOIN rounds r ON r.id = b.round_id WHERE b.pid = ? AND r.status = 'settled'`, pid)!;
  const wins = one<{ won: number; wins: number }>(
    "SELECT COALESCE(SUM(payout), 0) AS won, COUNT(*) AS wins FROM rounds WHERE status = 'settled' AND winner_pid = ?", pid)!;
  const self = !!user && !!viewerDid && user.did === viewerDid;

  // Per-round net result (lamports) with settle time, oldest -> newest. Sums to pnl.
  const hist = all<{ lamports: number; winner_pid: string | null; payout: number | null; at: number | null }>(
    `SELECT SUM(b.lamports) AS lamports, r.winner_pid, r.payout, r.settled_at AS at
     FROM bets b JOIN rounds r ON r.id = b.round_id
     WHERE b.pid = ? AND r.status = 'settled'
     GROUP BY r.id
     ORDER BY r.settled_at ASC, r.id ASC`,
    pid,
  );
  const history = hist.map((row) => ({
    at: row.at ?? 0,
    d: row.winner_pid === pid ? (row.payout ?? 0) - row.lamports : -row.lamports,
  }));

  // Blackjack: net result of each settled match for this player.
  let bjHistory: { at: number; d: number }[] = [];
  try {
    bjHistory = all<{ a_pid: string; stake: number; winner: string | null; payout: number | null; at: number | null }>(
      `SELECT a_pid, stake, winner, payout, settled_at AS at FROM bj_matches
       WHERE status = 'settled' AND (a_pid = ? OR b_pid = ?) ORDER BY settled_at ASC, id ASC`, pid, pid,
    ).map((m) => {
      const seat = m.a_pid === pid ? "A" : "B";
      const d = m.winner === "push" || m.winner == null ? 0 : m.winner === seat ? (m.payout ?? 0) - m.stake : -m.stake;
      return { at: m.at ?? 0, d };
    });
  } catch { /* the blackjack table does not exist until the first match */ }

  // Coinflip: net result of each settled flip for this player.
  let cfHistory: { at: number; d: number }[] = [];
  try {
    cfHistory = all<{ a_pid: string; stake: number; winner: string | null; payout: number | null; at: number | null }>(
      `SELECT a_pid, stake, winner, payout, settled_at AS at FROM cf_matches
       WHERE status = 'settled' AND (a_pid = ? OR b_pid = ?) ORDER BY settled_at ASC, id ASC`, pid, pid,
    ).map((m) => {
      const seat = m.a_pid === pid ? "A" : "B";
      return { at: m.at ?? 0, d: m.winner === seat ? (m.payout ?? 0) - m.stake : -m.stake };
    });
  } catch { /* the coinflip table does not exist until the first flip */ }

  // Rock Paper Scissors: a drawn match returns both stakes, so it counts as zero.
  let rpsHistory: { at: number; d: number }[] = [];
  try {
    rpsHistory = all<{ a_pid: string; stake: number; winner: string | null; payout: number | null; at: number | null }>(
      `SELECT a_pid, stake, winner, payout, settled_at AS at FROM rps_matches
       WHERE status = 'settled' AND (a_pid = ? OR b_pid = ?) ORDER BY settled_at ASC, id ASC`, pid, pid,
    ).map((m) => {
      const seat = m.a_pid === pid ? "A" : "B";
      return { at: m.at ?? 0, d: m.winner == null ? 0 : m.winner === seat ? (m.payout ?? 0) - m.stake : -m.stake };
    });
  } catch { /* the table does not exist until the first game */ }

  return {
    pid, name: user?.name ?? seen!.name, hue: user?.hue ?? seen!.hue, bot: pid.startsWith("bot_"), self,
    wagered: played.wagered, won: wins.won, pnl: wins.won - played.wagered, rounds: played.rounds, wins: wins.wins,
    balance: self ? user!.balance : null,
    tipBalance: self ? Number(user!.tip_balance ?? 0) : null,
    playthrough: self ? Number(user!.playthrough ?? 0) : null,
    pfp: user?.pfp ?? pfpFor(pid),
    history,
    bjHistory,
    cfHistory,
    rpsHistory,
  };
}

const winInfo = (r: RoundRow): WinInfo => ({
  pid: r.winner_pid ?? "", name: r.winner_name ?? "", hue: r.winner_hue ?? 0, payout: r.payout ?? 0, fee: r.fee ?? 0,
  pot: r.total ?? 0, chance: r.total ? (r.winner_lamports ?? 0) / r.total : 0, round: r.id, at: r.settled_at ?? 0,
  pfp: pfpFor(r.winner_pid),
});

export function proofFor(r: RoundRow): Proof | null {
  if (r.status !== "settled" || !r.blockhash || !r.digest || r.ticket == null || r.total == null || !r.winner_pid) return null;
  return {
    roundId: r.id, seed: r.seed, seedHash: r.seed_hash, blockhash: r.blockhash, drawSlot: r.draw_slot ?? 0,
    bets: roundBets(r.id).map((b) => ({ pid: b.pid, lamports: b.lamports })),
    winnerPid: r.winner_pid, ticket: r.ticket, digest: r.digest, total: r.total,
  };
}

export function recentProofs(limit = 20) {
  return all<RoundRow>("SELECT * FROM rounds WHERE status='settled' ORDER BY id DESC LIMIT ?", Math.min(limit, 50))
    .map(proofFor).filter((p): p is Proof => p !== null);
}

/* ---------- live chat ---------- */

const CHAT_LIMIT = 80;
const CHAT_MAX_LEN = 180;
const CHAT_COOLDOWN_MS = 1200;

type ChatRow = {
  id: number; pid: string; name: string; hue: number; text: string; at: number;
  reply_to: number | null; reply_name: string | null; reply_text: string | null;
};

export function recentChat(limit = CHAT_LIMIT): ChatLine[] {
  const rows = all<ChatRow>(
    "SELECT id, pid, name, hue, text, at, reply_to, reply_name, reply_text FROM chat ORDER BY id DESC LIMIT ?",
    Math.min(limit, 120),
  );
  const owner = ownerPid();
  const lv = levelsFor(rows.map((r) => r.pid));
  return rows.reverse().map((r) => ({
    level: lv.get(r.pid)?.n, levelName: lv.get(r.pid)?.name,
    id: r.id, pid: r.pid, name: r.name, hue: r.hue, text: r.text, at: r.at,
    replyTo: r.reply_to, replyName: r.reply_name, replyText: r.reply_text,
    pfp: pfpFor(r.pid), role: r.pid === owner ? ("owner" as const) : null,
  }));
}

/* ---------- owner and chat moderation ---------- */

/** The owner is the one account that holds the reserved username "Owner". Nobody else can pick that name. */
export function ownerPid(): string | null {
  return one<{ pid: string }>("SELECT pid FROM users WHERE lower(name) = 'owner' AND username_set = 1")?.pid ?? null;
}

export function isOwner(did: string | null | undefined): boolean {
  if (!did) return false;
  const u = one<{ pid: string }>("SELECT pid FROM users WHERE did = ?", did);
  return !!u && u.pid === ownerPid();
}

export function requireOwner(did: string | null | undefined) {
  if (!isOwner(did)) throw new ApiError("Only the owner can do that.", 403);
}

export type ChatMute = { pid: string; name: string; until: number; minsLeft: number; reason: string; at: number };
export type ChatBan = { pid: string; name: string; reason: string; at: number };

const nameOfPid = (pid: string) => one<{ name: string }>("SELECT name FROM users WHERE pid = ?", pid)?.name ?? pid;

export function listChatMutes(): ChatMute[] {
  run("DELETE FROM chat_mutes WHERE until <= ?", now());
  return all<{ pid: string; until: number; reason: string | null; at: number }>("SELECT pid, until, reason, at FROM chat_mutes ORDER BY at DESC")
    .map((m) => ({ pid: m.pid, name: nameOfPid(m.pid), until: m.until, minsLeft: Math.max(1, Math.ceil((m.until - now()) / 60_000)), reason: m.reason ?? "", at: m.at }));
}

export function listChatBans(): ChatBan[] {
  return all<{ pid: string; reason: string | null; at: number }>("SELECT pid, reason, at FROM chat_bans ORDER BY at DESC")
    .map((b) => ({ pid: b.pid, name: nameOfPid(b.pid), reason: b.reason ?? "", at: b.at }));
}

function modTarget(pid: string) {
  const p = String(pid ?? "").trim();
  if (!p || !one("SELECT 1 FROM users WHERE pid = ?", p)) throw new ApiError("That player does not exist.");
  if (p === ownerPid()) throw new ApiError("You cannot moderate the owner.");
  return p;
}

export function muteChat(pid: string, minutes: number, reason = "") {
  const p = modTarget(pid);
  const mins = Math.min(60 * 24 * 30, Math.max(1, Math.floor(Number(minutes) || 10)));
  run("INSERT OR REPLACE INTO chat_mutes(pid, until, reason, at) VALUES(?,?,?,?)", p, now() + mins * 60_000, reason.slice(0, 120), now());
}
export const unmuteChat = (pid: string) => void run("DELETE FROM chat_mutes WHERE pid = ?", String(pid ?? "").trim());
export function banChat(pid: string, reason = "") {
  const p = modTarget(pid);
  run("INSERT OR REPLACE INTO chat_bans(pid, reason, at) VALUES(?,?,?)", p, reason.slice(0, 120), now());
}
export const unbanChat = (pid: string) => void run("DELETE FROM chat_bans WHERE pid = ?", String(pid ?? "").trim());

/** Remove one chat message. If it was the pinned one, the pin goes too. */
export function deleteChat(id: number) {
  if (!Number.isSafeInteger(id)) throw new ApiError("Pick a message.");
  const pin = one<{ value: string }>("SELECT value FROM settings WHERE key = 'chat_pin'");
  run("DELETE FROM chat WHERE id = ?", id);
  if (pin) {
    try { if ((JSON.parse(pin.value) as { id?: number }).id === id) unpinChat(); } catch { /* ignore */ }
  }
}

export function getChatPin(): ChatPin | null {
  const row = one<{ value: string }>("SELECT value FROM settings WHERE key = 'chat_pin'");
  if (!row) return null;
  try {
    const p = JSON.parse(row.value) as ChatPin;
    return { ...p, role: p.pid === ownerPid() ? "owner" : null };
  } catch { return null; }
}

export function pinChat(id: number) {
  const m = one<{ id: number; pid: string; name: string; text: string; at: number }>("SELECT id, pid, name, text, at FROM chat WHERE id = ?", Math.floor(Number(id)));
  if (!m) throw new ApiError("That message is gone.");
  run("INSERT INTO settings(key, value) VALUES('chat_pin', ?) ON CONFLICT(key) DO UPDATE SET value = ?", JSON.stringify(m), JSON.stringify(m));
}
export const unpinChat = () => void run("DELETE FROM settings WHERE key = 'chat_pin'");

/** Post a chat message. Optional replyTo is a prior chat row id. */
export function postChat(did: string, raw: string, replyTo?: number | null): ChatLine {
  const text = raw.replace(/\s+/g, " ").trim().slice(0, CHAT_MAX_LEN);
  if (!text) throw new ApiError("Message is empty.", 400);
  if (text.length > CHAT_MAX_LEN) throw new ApiError("Message is too long.", 400);

  const user = ensureUser(did);
  if (one("SELECT 1 FROM chat_bans WHERE pid = ?", user.pid)) throw new ApiError("You have been banned from chat.", 403);
  const mute = one<{ until: number }>("SELECT until FROM chat_mutes WHERE pid = ?", user.pid);
  if (mute && mute.until > now()) {
    const mins = Math.max(1, Math.ceil((mute.until - now()) / 60_000));
    throw new ApiError(`You are muted for ${mins} more minute${mins === 1 ? "" : "s"}.`, 403);
  }
  const last = one<{ at: number }>("SELECT at FROM chat WHERE pid = ? ORDER BY id DESC LIMIT 1", user.pid);
  if (last && now() - last.at < CHAT_COOLDOWN_MS) {
    throw new ApiError("Slow down a little.", 429);
  }

  let reply_to: number | null = null;
  let reply_name: string | null = null;
  let reply_text: string | null = null;
  if (replyTo != null && Number.isFinite(replyTo) && replyTo > 0) {
    const parent = one<ChatRow>("SELECT id, name, text FROM chat WHERE id = ?", Math.floor(replyTo));
    if (parent) {
      reply_to = parent.id;
      reply_name = parent.name;
      reply_text = parent.text.slice(0, 120);
    }
  }

  const at = now();
  const result = run(
    "INSERT INTO chat(pid, name, hue, text, at, reply_to, reply_name, reply_text) VALUES(?,?,?,?,?,?,?,?)",
    user.pid, user.name, user.hue, text, at, reply_to, reply_name, reply_text,
  );
  const id = Number(result.lastInsertRowid);

  run("DELETE FROM chat WHERE id < (SELECT id FROM chat ORDER BY id DESC LIMIT 1 OFFSET ?)", 300);

  return {
    id, pid: user.pid, name: user.name, hue: user.hue, text, at,
    replyTo: reply_to, replyName: reply_name, replyText: reply_text,
    pfp: user.pfp, role: user.pid === ownerPid() ? ("owner" as const) : null,
  };
}

export async function snapshot(did: string | null): Promise<ServerState> {
  await tick();
  const r = currentRound()!;
  const bets: PublicBet[] = roundBets(r.id).map((b) => ({ pid: b.pid, name: b.name, hue: b.hue, lamports: b.lamports, at: b.at, pfp: pfpFor(b.pid) }));
  const settled = r.status === "settled";
  const lastRow = one<RoundRow>("SELECT * FROM rounds WHERE status='settled' ORDER BY id DESC LIMIT 1");
  const luckyRow = one<RoundRow>(
    "SELECT * FROM rounds WHERE status='settled' AND settled_at > ? ORDER BY (winner_lamports * 1.0 / total) ASC, id DESC LIMIT 1",
    now() - 24 * 3_600_000,
  );
  const me = did ? ensureUser(did) : null;
  return {
    now: now(),
    config: {
      network: NETWORK, minBet: MIN_BET, maxBet: MAX_BET, maxWithdraw: MAX_WITHDRAW, feeBps: FEE_BPS, roundMs: ROUND_MS,
      showMs: SHOW_MS, house: chain.houseAddress(), demoBots: DEMO_BOTS, devCredit: DEV_CREDIT,
    },
    round: {
      id: r.id, status: r.status, seedHash: r.seed_hash, endsAt: r.ends_at, targetSlot: r.target_slot, settledAt: r.settled_at,
      total: bets.reduce((s, b) => s + b.lamports, 0), bets,
    },
    result: settled
      ? {
          winnerPid: r.winner_pid!,
          winnerName: r.winner_name!,
          winnerHue: r.winner_hue!,
          total: r.total!,           // full pot
          fee: r.fee!,               // 10% house
          payout: r.payout!,         // 90% to winner
          winnerLamports: r.winner_lamports!,
          payoutStatus: (r.payout_status as "ledger" | "sent" | "failed" | "pending" | "submitted" | null) ?? "pending",
          payoutSig: r.payout_sig ?? null,
        }
      : null,
    proof: lastRow ? proofFor(lastRow) : null,
    maintenance: isMaintenance(),
    chatPin: getChatPin(),
    lastWin: lastRow ? winInfo(lastRow) : null,
    luckiest: luckyRow ? winInfo(luckyRow) : null,
    me: me ? {
      pid: me.pid, name: me.name, hue: me.hue, balance: me.balance,
      tipBalance: Number(me.tip_balance ?? 0), playthrough: Number(me.playthrough ?? 0),
      depositCode: me.deposit_code, wallet: me.wallet ?? null, needsUsername: !me.username_set, pfp: me.pfp ?? null, isOwner: me.pid === ownerPid(),
      notices: noticesFor(me.did),
    } : null,
    chat: recentChat(),
  };
}

export type TxItem = {
  id: string;
  kind: "bet" | "win" | "refund" | "deposit" | "cashout" | "tip_in" | "credit";
  /** Which game the movement belongs to; null for deposits, cash-outs and tips. */
  game: "jackpot" | "blackjack" | "coinflip" | "rps" | null;
  label: string;
  lamports: number; // signed: negative = money out of the player
  at: number;
  status: "done" | "pending" | "failed";
  sig: string | null;
  round: number | null;
  /** Everything the PnL card needs, for rounds that have settled. */
  card: TxCard | null;
  /** The outcome of a settled coinflip or blackjack match, when it can be matched to this row. */
  detail?: TxDetail | null;
};

export type TxDetail =
  | { type: "cf"; match: number; side: "heads" | "tails"; result: "heads" | "tails"; won: boolean; opponent: string | null }
  | { type: "rps"; match: number; rounds: { me: string; them: string; won: boolean | null }[]; won: boolean | null; opponent: string | null }
  | { type: "bj"; match: number; mine: { r: string; s: string }[]; theirs: { r: string; s: string }[]; myTotal: number; theirTotal: number; outcome: "win" | "loss" | "push"; opponent: string | null };

export type TxCard = {
  kind: "win" | "loss"; round: number; name: string; hue: number; pid: string; pfp: string | null;
  wager: number; payout: number; pot: number; chance: number;
};

/** Settled coinflip result for this player. Only after the coin animation has had time to finish. */
function cfDetail(did: string, matchId: number): TxDetail | null {
  try {
    const m = one<{ id: number; a_did: string; b_did: string | null; a_side: string; a_name: string; b_name: string | null; result: string | null; winner: string | null; status: string; settled_at: number | null }>(
      "SELECT id, a_did, b_did, a_side, a_name, b_name, result, winner, status, settled_at FROM cf_matches WHERE id = ?", matchId);
    if (!m || m.status !== "settled" || !m.result || !m.winner || (m.settled_at ?? 0) + 9000 > now()) return null;
    const seat = m.a_did === did ? "A" : m.b_did === did ? "B" : null;
    if (!seat) return null;
    const flip = (x: string) => (x === "heads" ? "tails" : "heads");
    const side = (seat === "A" ? m.a_side : flip(m.a_side)) as "heads" | "tails";
    return { type: "cf", match: m.id, side, result: m.result as "heads" | "tails", won: m.winner === seat, opponent: seat === "A" ? m.b_name : m.a_name };
  } catch { return null; }
}

/** Settled blackjack hands for this player and the opponent. */
function bjDetail(did: string, matchId: number): TxDetail | null {
  try {
    const m = one<{ id: number; a_did: string; b_did: string | null; a_name: string; b_name: string | null; a_cards: string | null; b_cards: string | null; winner: string | null; status: string }>(
      "SELECT id, a_did, b_did, a_name, b_name, a_cards, b_cards, winner, status FROM bj_matches WHERE id = ?", matchId);
    if (!m || m.status !== "settled" || !m.winner) return null;
    const seat = m.a_did === did ? "A" : m.b_did === did ? "B" : null;
    if (!seat) return null;
    const mine = JSON.parse((seat === "A" ? m.a_cards : m.b_cards) ?? "[]") as { r: string; s: "S" | "H" | "D" | "C" }[];
    const theirs = JSON.parse((seat === "A" ? m.b_cards : m.a_cards) ?? "[]") as { r: string; s: "S" | "H" | "D" | "C" }[];
    return {
      type: "bj", match: m.id, mine, theirs, myTotal: handValue(mine).total, theirTotal: handValue(theirs).total,
      outcome: m.winner === "push" ? "push" : m.winner === seat ? "win" : "loss", opponent: seat === "A" ? m.b_name : m.a_name,
    };
  } catch { return null; }
}

/** Settled Rock Paper Scissors result for this player, once the last reveal has finished. */
function rpsDetail(did: string, matchId: number): TxDetail | null {
  try {
    const m = one<{ a_did: string; b_did: string | null; a_name: string; b_name: string | null; rounds: string; winner: string | null; status: string; settled_at: number | null }>(
      "SELECT a_did, b_did, a_name, b_name, rounds, winner, status, settled_at FROM rps_matches WHERE id = ?", matchId);
    if (!m || m.status !== "settled" || Date.now() < (m.settled_at ?? 0) + 6000) return null;
    const seat = m.a_did === did ? "A" : m.b_did === did ? "B" : null;
    if (!seat) return null;
    const rounds = (JSON.parse(m.rounds) as { a: string; b: string; w: string | null }[]).map((r) => ({
      me: seat === "A" ? r.a : r.b, them: seat === "A" ? r.b : r.a, won: r.w == null ? null : r.w === seat,
    }));
    return { type: "rps", match: matchId, rounds, won: m.winner == null ? null : m.winner === seat, opponent: (seat === "A" ? m.b_name : m.a_name) ?? null };
  } catch { return null; }
}

/** Stake rows carry no match id, so find the player's match that was created or joined right then. */
function matchNear(table: "cf_matches" | "bj_matches" | "rps_matches", did: string, at: number): number | null {
  try {
    const r = one<{ id: number }>(
      `SELECT id FROM ${table}
       WHERE (a_did = ? AND ABS(created_at - ?) < 60000) OR (b_did = ? AND ABS(COALESCE(started_at, 0) - ?) < 60000)
       ORDER BY MIN(ABS(created_at - ?), ABS(COALESCE(started_at, 0) - ?)) LIMIT 1`, did, at, did, at, at, at);
    return r?.id ?? null;
  } catch { return null; }
}

/** The player's own money movements, newest first, built from the records that moved the money. */
export function listTransactions(did: string, limit = 100): TxItem[] {
  const user = ensureUser(did);
  const items: TxItem[] = [];
  const cap = Math.min(300, Math.max(1, limit));
  const cards = new Map<number, TxCard | null>();
  const cardFor = (roundId: number | null): TxCard | null => {
    if (roundId == null) return null;
    if (cards.has(roundId)) return cards.get(roundId)!;
    const r = one<{ status: string; total: number | null; payout: number | null; winner_pid: string | null }>(
      "SELECT status, total, payout, winner_pid FROM rounds WHERE id = ?", roundId);
    const staked = one<{ s: number }>("SELECT COALESCE(SUM(lamports),0) AS s FROM bets WHERE round_id = ? AND did = ?", roundId, did)?.s ?? 0;
    let card: TxCard | null = null;
    if (r && r.status === "settled" && staked > 0) {
      const won = r.winner_pid === user.pid;
      const pot = r.total ?? 0;
      card = {
        kind: won ? "win" : "loss", round: roundId, name: user.name, hue: user.hue, pid: user.pid, pfp: user.pfp ?? null,
        wager: staked / LAMPORTS, payout: won ? (r.payout ?? 0) / LAMPORTS : 0, pot: pot / LAMPORTS, chance: pot > 0 ? staked / pot : 0,
      };
    }
    cards.set(roundId, card);
    return card;
  };

  for (const b of all<{ id: number; round_id: number; lamports: number; at: number; sig: string | null }>(
    "SELECT id, round_id, lamports, at, sig FROM bets WHERE did = ? ORDER BY id DESC LIMIT ?", did, cap,
  )) {
    items.push({ id: `b${b.id}`, game: "jackpot", kind: "bet", label: `Joined round ${b.round_id}`, lamports: -b.lamports, at: b.at, status: "done", sig: b.sig ?? null, round: b.round_id, card: cardFor(b.round_id) });
  }

  for (const l of all<{ id: number; kind: string; lamports: number; ref: string; at: number }>(
    `SELECT id, kind, lamports, ref, at FROM ledger
     WHERE did = ? AND kind IN ('payout_sent','payout_credit','refund','deposit','tip_in','withdraw_refund','dev_credit','rakeback','affiliate')
     ORDER BY id DESC LIMIT ?`, did, cap,
  )) {
    const round = /^r(\d+)/.exec(l.ref);
    const roundId = round ? Number(round[1]) : null;
    if (l.kind === "payout_sent" || l.kind === "payout_credit") {
      const sig = roundId != null ? one<{ payout_sig: string | null }>("SELECT payout_sig FROM rounds WHERE id = ?", roundId)?.payout_sig ?? null : null;
      items.push({ id: `l${l.id}`, game: "jackpot", kind: "win", label: `Won round ${roundId ?? ""}`.trim(), lamports: l.lamports, at: l.at, status: "done", sig, round: roundId, card: cardFor(roundId) });
    } else if (l.kind === "refund") {
      items.push({ id: `l${l.id}`, game: "jackpot", kind: "refund", label: `Refund, round ${roundId ?? ""}`.trim(), lamports: l.lamports, at: l.at, status: "done", sig: null, round: roundId, card: null });
    } else if (l.kind === "deposit") {
      items.push({ id: `l${l.id}`, game: null, kind: "deposit", label: "Deposit", lamports: l.lamports, at: l.at, status: "done", sig: l.ref, round: null, card: null });
    } else if (l.kind === "tip_in") {
      items.push({ id: `l${l.id}`, game: null, kind: "tip_in", label: "Tip received", lamports: l.lamports, at: l.at, status: "done", sig: l.ref.length > 32 ? l.ref : null, round: null, card: null });
    } else if (l.kind === "withdraw_refund") {
      items.push({ id: `l${l.id}`, game: null, kind: "refund", label: "Cash-out failed, refunded", lamports: l.lamports, at: l.at, status: "done", sig: null, round: null, card: null });
    } else if (l.kind === "rakeback" || l.kind === "affiliate") {
      items.push({ id: `l${l.id}`, game: null, kind: "credit", label: l.kind === "rakeback" ? "Rakeback claimed" : "Affiliate earnings claimed", lamports: l.lamports, at: l.at, status: "done", sig: null, round: null, card: null });
    } else {
      items.push({ id: `l${l.id}`, game: null, kind: "credit", label: "Test credit", lamports: l.lamports, at: l.at, status: "done", sig: null, round: null, card: null });
    }
  }

  // Blackjack: stake paid, winnings or refund received, voucher stake returned.
  for (const l of all<{ id: number; kind: string; lamports: number; ref: string; at: number }>(
    `SELECT id, kind, lamports, ref, at FROM ledger
     WHERE did = ? AND kind IN ('bj_pay','bj_stake','bj_payout','bj_credit','bj_tip_refund','tip_wager')
     ORDER BY id DESC LIMIT ?`, did, cap,
  )) {
    let matchId: number | null = null;
    let label = "";
    let kind: TxItem["kind"] = "bet";
    let sig: string | null = null;
    if (l.kind === "bj_pay") { label = "Blackjack stake"; sig = l.ref.length > 32 ? l.ref : null; }
    else if (l.kind === "bj_stake") { label = "Blackjack stake"; }
    else if (l.kind === "tip_wager") {
      if (!l.ref.startsWith("bjtw-")) continue;
      label = "Blackjack stake (voucher)";
    } else if (l.kind === "bj_tip_refund") {
      const m = /^bjr(\d+)/.exec(l.ref);
      matchId = m ? Number(m[1]) : null;
      label = "Blackjack stake returned to vouchers"; kind = "refund";
    } else {
      const pid = /^bjp(\d+)/.exec(l.ref);
      const pay = pid ? one<{ match_id: number; kind: string; sig: string | null }>("SELECT match_id, kind, sig FROM bj_payouts WHERE id = ?", Number(pid[1])) : undefined;
      matchId = pay?.match_id ?? null;
      sig = l.kind === "bj_payout" ? pay?.sig ?? null : null;
      kind = pay?.kind === "refund" ? "refund" : "win";
      label = kind === "refund" ? "Blackjack refund" : "Blackjack win";
    }
    const bjMatch = matchId ?? (l.kind === "bj_pay" || l.kind === "bj_stake" || l.kind === "tip_wager" ? matchNear("bj_matches", did, l.at) : null);
    if (matchId != null) label += ` #${matchId}`;
    items.push({ id: `l${l.id}`, game: "blackjack", kind, label, lamports: l.lamports, at: l.at, status: "done", sig, round: null, card: null, detail: bjMatch != null ? bjDetail(did, bjMatch) : null });
  }

  // Coinflip: stake paid, winnings or refund received, voucher stake returned.
  try {
    for (const l of all<{ id: number; kind: string; lamports: number; ref: string; at: number }>(
      `SELECT id, kind, lamports, ref, at FROM ledger
       WHERE did = ? AND kind IN ('cf_pay','cf_stake','cf_payout','cf_credit','cf_tip_refund','tip_wager')
       ORDER BY id DESC LIMIT ?`, did, cap,
    )) {
      let matchId: number | null = null;
      let label = "";
      let kind: TxItem["kind"] = "bet";
      let sig: string | null = null;
      if (l.kind === "cf_pay") { label = "Coinflip stake"; sig = l.ref.length > 32 ? l.ref : null; }
      else if (l.kind === "cf_stake") { label = "Coinflip stake"; }
      else if (l.kind === "tip_wager") {
        if (!l.ref.startsWith("cftw-")) continue;
        label = "Coinflip stake (voucher)";
      } else if (l.kind === "cf_tip_refund") {
        const m = /^cfr(\d+)/.exec(l.ref);
        matchId = m ? Number(m[1]) : null;
        label = "Coinflip stake returned to vouchers"; kind = "refund";
      } else {
        const pid = /^cfp(\d+)/.exec(l.ref);
        const pay = pid ? one<{ match_id: number; kind: string; sig: string | null }>("SELECT match_id, kind, sig FROM cf_payouts WHERE id = ?", Number(pid[1])) : undefined;
        matchId = pay?.match_id ?? null;
        sig = l.kind === "cf_payout" ? pay?.sig ?? null : null;
        kind = pay?.kind === "refund" ? "refund" : "win";
        label = kind === "refund" ? "Coinflip refund" : "Coinflip win";
      }
      const cfMatch = matchId ?? (l.kind === "cf_pay" || l.kind === "cf_stake" || l.kind === "tip_wager" ? matchNear("cf_matches", did, l.at) : null);
      if (matchId != null) label += ` #${matchId}`;
      items.push({ id: `l${l.id}`, game: "coinflip", kind, label, lamports: l.lamports, at: l.at, status: "done", sig, round: null, card: null, detail: cfMatch != null ? cfDetail(did, cfMatch) : null });
    }
  } catch { /* the ledger is always there; nothing special to do */ }

  // Rock Paper Scissors: stake paid, winnings or refund received, voucher stake returned.
  try {
    for (const l of all<{ id: number; kind: string; lamports: number; ref: string; at: number }>(
      `SELECT id, kind, lamports, ref, at FROM ledger
       WHERE did = ? AND kind IN ('rps_pay','rps_stake','rps_payout','rps_credit','rps_tip_refund','tip_wager')
       ORDER BY id DESC LIMIT ?`, did, cap,
    )) {
      let matchId: number | null = null;
      let label = "";
      let kind: TxItem["kind"] = "bet";
      let sig: string | null = null;
      if (l.kind === "rps_pay") { label = "Rock Paper Scissors stake"; sig = l.ref.length > 32 ? l.ref : null; }
      else if (l.kind === "rps_stake") { label = "Rock Paper Scissors stake"; }
      else if (l.kind === "tip_wager") {
        if (!l.ref.startsWith("rpstw-")) continue;
        label = "Rock Paper Scissors stake (voucher)";
      } else if (l.kind === "rps_tip_refund") {
        const m = /^rpsr(\d+)/.exec(l.ref);
        matchId = m ? Number(m[1]) : null;
        label = "Rock Paper Scissors stake returned to vouchers"; kind = "refund";
      } else {
        const pid = /^rpsp(\d+)/.exec(l.ref);
        const pay = pid ? one<{ match_id: number; kind: string; sig: string | null }>("SELECT match_id, kind, sig FROM rps_payouts WHERE id = ?", Number(pid[1])) : undefined;
        matchId = pay?.match_id ?? null;
        sig = l.kind === "rps_payout" ? pay?.sig ?? null : null;
        kind = pay?.kind === "refund" ? "refund" : "win";
        label = kind === "refund" ? "Rock Paper Scissors refund" : "Rock Paper Scissors win";
      }
      const rpsMatch = matchId ?? (l.kind === "rps_pay" || l.kind === "rps_stake" || l.kind === "tip_wager" ? matchNear("rps_matches", did, l.at) : null);
      if (matchId != null) label += ` #${matchId}`;
      items.push({ id: `l${l.id}`, game: "rps", kind, label, lamports: l.lamports, at: l.at, status: "done", sig, round: null, card: null, detail: rpsMatch != null ? rpsDetail(did, rpsMatch) : null });
    }
  } catch { /* nothing special to do */ }

  for (const w of all<{ id: number; lamports: number; status: string; sig: string | null; at: number }>(
    "SELECT id, lamports, status, sig, at FROM withdrawals WHERE did = ? ORDER BY id DESC LIMIT ?", did, cap,
  )) {
    items.push({
      id: `w${w.id}`, game: null, kind: "cashout", label: "Cash-out", lamports: -w.lamports, at: w.at,
      status: w.status === "sent" ? "done" : w.status === "failed" ? "failed" : "pending", sig: w.sig, round: null, card: null,
    });
  }

  return items.sort((a, b) => b.at - a.at).slice(0, cap);
}

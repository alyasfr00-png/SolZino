import { randomBytes } from "node:crypto";
import {
  combinedClientSeed, dealFromDeck, handScore, handValue, isNatural, shuffleDeck,
  type BlackjackProof, type Card, type Seat,
} from "../blackjackFair";
import { sha256Hex } from "../fair";
import { chain } from "./chain";
import { ApiError, DEV_CREDIT, FEE_BPS, LAMPORTS, MAX_BET, MIN_BET, assertEnabled } from "./config";
import { db, tx } from "./db";
import { credit, debit, ensureUser, isBanned, isMaintenance } from "./engine";

/**
 * Player vs player blackjack. The server holds the deck and every rule; the browser only sends
 * "hit" or "stand". Opponent cards are never sent until the match is settled.
 *
 * Money: each player pays the stake (same wallet payment flow as the jackpot). Winner gets the pot
 * minus the house fee. A tie refunds both stakes in full with no fee. Cancelling a waiting match
 * refunds the creator.
 */

export const TURN_MS = 45_000; // a player who does nothing for this long is stood automatically
const LIST_LIMIT = 30;
const FINISHED_VISIBLE_MS = 30 * 60_000;

type Status = "waiting" | "playing" | "settled" | "cancelled";
type SeatState = "play" | "stand" | "bust";
type M = {
  id: number; status: Status; stake: number; server_seed: string; seed_hash: string;
  a_did: string; a_pid: string; a_name: string; a_hue: number; a_payer: string | null; a_seed: string;
  b_did: string | null; b_pid: string | null; b_name: string | null; b_hue: number | null; b_payer: string | null; b_seed: string | null;
  deck: string | null; a_cards: string | null; b_cards: string | null; hits: string | null;
  a_state: SeatState | null; b_state: SeatState | null; a_at: number | null; b_at: number | null;
  winner: "A" | "B" | "push" | null; reason: string | null; fee: number | null; payout: number | null;
  created_at: number; started_at: number | null; settled_at: number | null;
};

const now = () => Date.now();
const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const run = (sql: string, ...args: unknown[]) => db().prepare(sql).run(...args);

const g = globalThis as { __bjReady?: boolean; __bjPayBusy?: boolean; __bjRetry?: Map<number, number> };
function ready() {
  if (g.__bjReady) return;
  db().exec(`
    CREATE TABLE IF NOT EXISTS bj_matches(
      id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, stake INTEGER NOT NULL,
      server_seed TEXT NOT NULL, seed_hash TEXT NOT NULL,
      a_did TEXT NOT NULL, a_pid TEXT NOT NULL, a_name TEXT NOT NULL, a_hue INTEGER NOT NULL, a_payer TEXT, a_seed TEXT NOT NULL,
      b_did TEXT, b_pid TEXT, b_name TEXT, b_hue INTEGER, b_payer TEXT, b_seed TEXT,
      deck TEXT, a_cards TEXT, b_cards TEXT, hits TEXT, a_state TEXT, b_state TEXT, a_at INTEGER, b_at INTEGER,
      winner TEXT, reason TEXT, fee INTEGER, payout INTEGER,
      created_at INTEGER NOT NULL, started_at INTEGER, settled_at INTEGER);
    CREATE TABLE IF NOT EXISTS bj_payouts(
      id INTEGER PRIMARY KEY AUTOINCREMENT, match_id INTEGER NOT NULL, seat TEXT NOT NULL, kind TEXT NOT NULL,
      did TEXT NOT NULL, lamports INTEGER NOT NULL, to_addr TEXT, status TEXT NOT NULL DEFAULT 'pending',
      sig TEXT, sent_at INTEGER, UNIQUE(match_id, seat, kind));
  `);
  g.__bjReady = true;
}

const parse = <T>(s: string | null, fallback: T): T => (s ? (JSON.parse(s) as T) : fallback);
const seatOf = (m: M, did: string | null): Seat | null => (!did ? null : m.a_did === did ? "A" : m.b_did === did ? "B" : null);
const validSeed = (s: unknown): s is string => typeof s === "string" && /^[0-9a-zA-Z_-]{8,64}$/.test(s);

/* ---------- payments ---------- */

/** Checks the on-chain stake payment before the match is touched. Dev credit is handled inside the transaction. */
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

/** Inside a transaction: record the stake as paid. Returns the payer wallet (null for dev credit). */
function takeStake(did: string, stake: number, sig: string | null, paid: Paid, tag: string): { payer: string | null; parked: boolean } {
  if (paid && sig) {
    const seen = run("INSERT OR IGNORE INTO seen_sigs(sig) VALUES(?)", sig);
    if (Number(seen.changes) !== 1) throw new ApiError("That payment was already used.");
    if (paid.lamports !== stake) {
      // Wrong amount: keep it as play-only tip balance like the jackpot does, never as withdrawable cash.
      run("UPDATE users SET tip_balance = tip_balance + ?, playthrough = playthrough + ? WHERE did = ?", paid.lamports, paid.lamports, did);
      run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "tip_in", paid.lamports, sig, now());
      return { payer: null, parked: true };
    }
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, "bj_pay", -stake, sig, now());
    return { payer: paid.payer, parked: false };
  }
  if (!DEV_CREDIT) throw new ApiError("Send the stake from your Solana wallet to play.");
  debit(did, "bj_stake", stake, `${tag}-${randomBytes(4).toString("hex")}`);
  return { payer: null, parked: false };
}
const PARKED_MSG = "That payment didn't match the stake, so it was added to your tip balance. It can't be withdrawn.";

function refundIn(m: M, seat: Seat, did: string, lamports: number, kind: string, payer: string | null) {
  run("INSERT OR IGNORE INTO bj_payouts(match_id, seat, kind, did, lamports, to_addr) VALUES(?,?,?,?,?,?)", m.id, seat, kind, did, lamports, payer);
}

/* ---------- state machine ---------- */

function guard(did: string) {
  assertEnabled();
  if (isMaintenance()) throw new ApiError("The game is under maintenance.", 503);
  const u = ensureUser(did);
  if (isBanned(u.pid)) throw new ApiError("Your account is banned.", 403);
  return u;
}

export async function createMatch(did: string, lamports: number, clientSeed: unknown, sig: string | null) {
  ready();
  const user = guard(did);
  if (!Number.isSafeInteger(lamports) || lamports < MIN_BET || lamports > MAX_BET) {
    throw new ApiError(`Stakes must be between ${MIN_BET / LAMPORTS} and ${MAX_BET / LAMPORTS} SOL.`);
  }
  if (!validSeed(clientSeed)) throw new ApiError("Missing client seed.");
  const open = one<{ n: number }>("SELECT COUNT(*) AS n FROM bj_matches WHERE a_did = ? AND status = 'waiting'", did)?.n ?? 0;
  if (open >= 3) throw new ApiError("You already have 3 matches waiting. Cancel one first.");
  const paid = await verifyStake(did, sig);
  const serverSeed = randomBytes(32).toString("hex");
  const seedHash = await sha256Hex(serverSeed);
  const out = tx(() => {
      const { payer, parked } = takeStake(did, lamports, sig, paid, "bj-new");
      if (parked) return null;
      const res = run(
        `INSERT INTO bj_matches(status, stake, server_seed, seed_hash, a_did, a_pid, a_name, a_hue, a_payer, a_seed, created_at)
         VALUES('waiting',?,?,?,?,?,?,?,?,?,?)`,
        lamports, serverSeed, seedHash, did, user.pid, user.name, user.hue, payer, clientSeed, now(),
      );
      return Number(res.lastInsertRowid);
  });
  if (out == null) throw new ApiError(PARKED_MSG);
  return { id: out };
}

export async function joinMatch(did: string, id: number, clientSeed: unknown, sig: string | null) {
  ready();
  const user = guard(did);
  if (!validSeed(clientSeed)) throw new ApiError("Missing client seed.");
  const pre = one<M>("SELECT * FROM bj_matches WHERE id = ?", id);
  if (!pre) throw new ApiError("Match not found.", 404);
  if (pre.status !== "waiting") throw new ApiError("That match already started.");
  if (pre.a_did === did) throw new ApiError("You can't join your own match.");
  const paid = await verifyStake(did, sig);
  const deck = await shuffleDeck(pre.server_seed, combinedClientSeed(pre.a_seed, clientSeed), pre.id);
  let lost = false;
  let parkedNow = false;
    tx(() => {
      const m = one<M>("SELECT * FROM bj_matches WHERE id = ?", id)!;
      const { payer, parked } = takeStake(did, m.stake, sig, paid, "bj-join");
      if (parked) { parkedNow = true; return; }
      if (m.status !== "waiting" || m.a_did === did) {
        // Someone else took the seat first: the payment goes straight back.
        refundIn(m, "B", did, m.stake, "refund", payer);
        lost = true;
        return;
      }
      const { a, b } = dealFromDeck(deck, []);
      const t = now();
      run(
        `UPDATE bj_matches SET status='playing', b_did=?, b_pid=?, b_name=?, b_hue=?, b_payer=?, b_seed=?, deck=?,
         a_cards=?, b_cards=?, hits='[]', a_state='play', b_state='play', a_at=?, b_at=?, started_at=? WHERE id=? AND status='waiting'`,
        did, user.pid, user.name, user.hue, payer, clientSeed, JSON.stringify(deck), JSON.stringify(a), JSON.stringify(b), t, t, t, id,
      );
      const started = one<M>("SELECT * FROM bj_matches WHERE id = ?", id)!;
      resolve(started);
    });
  if (parkedNow) throw new ApiError(PARKED_MSG);
  void processPayouts();
  if (lost) throw new ApiError("Someone else just took that seat. Your stake is being refunded.");
  return { id };
}

export async function cancelMatch(did: string, id: number) {
  ready();
  tx(() => {
    const m = one<M>("SELECT * FROM bj_matches WHERE id = ?", id);
    if (!m) throw new ApiError("Match not found.", 404);
    if (m.a_did !== did) throw new ApiError("Only the creator can cancel.", 403);
    const res = run("UPDATE bj_matches SET status='cancelled', settled_at=? WHERE id=? AND status='waiting'", now(), id);
    if (Number(res.changes) !== 1) throw new ApiError("That match already started.");
    refundIn(m, "A", did, m.stake, "refund", m.a_payer);
  });
  void processPayouts();
  return { ok: true as const };
}

export async function act(did: string, id: number, move: "hit" | "stand") {
  ready();
  guard(did);
  await sweep();
  tx(() => {
    const m = one<M>("SELECT * FROM bj_matches WHERE id = ?", id);
    if (!m) throw new ApiError("Match not found.", 404);
    const seat = seatOf(m, did);
    if (!seat) throw new ApiError("You are not in this match.", 403);
    if (m.status !== "playing") throw new ApiError("This match is over.");
    const st = seat === "A" ? m.a_state : m.b_state;
    if (st !== "play") throw new ApiError("You already finished your hand.");
    applyMove(m, seat, move);
  });
  void processPayouts();
  return view(did, id);
}

/** Mutates the row for one seat's move, then checks whether the match is decided. Must run inside tx. */
function applyMove(m: M, seat: Seat, move: "hit" | "stand") {
  const k = seat === "A" ? "a" : "b";
  const cards = parse<Card[]>(seat === "A" ? m.a_cards : m.b_cards, []);
  let state: SeatState = "stand";
  if (move === "hit") {
    const deck = parse<Card[]>(m.deck, []);
    const hits = parse<Seat[]>(m.hits, []);
    if (4 + hits.length >= deck.length) throw new ApiError("The deck is empty.");
    cards.push(deck[4 + hits.length]);
    hits.push(seat);
    const v = handValue(cards);
    state = v.bust ? "bust" : v.total === 21 ? "stand" : "play";
    m.hits = JSON.stringify(hits);
  }
  const t = now();
  run(
    `UPDATE bj_matches SET ${k}_cards = ?, ${k}_state = ?, ${k}_at = ?, hits = ? WHERE id = ?`,
    JSON.stringify(cards), state, t, m.hits ?? "[]", m.id,
  );
  resolve(one<M>("SELECT * FROM bj_matches WHERE id = ?", m.id)!);
}

/** Decide the match if it is decided. Must run inside tx. */
function resolve(m: M) {
  if (m.status !== "playing") return;
  const a = parse<Card[]>(m.a_cards, []);
  const b = parse<Card[]>(m.b_cards, []);
  const as = m.a_state, bs = m.b_state;
  if (isNatural(a) || isNatural(b)) {
    const an = isNatural(a), bn = isNatural(b);
    return settle(m, an && bn ? "push" : an ? "A" : "B", an && bn ? "Both players dealt blackjack" : "Blackjack");
  }
  if (as === "bust") return settle(m, "B", "Opponent busted");
  if (bs === "bust") return settle(m, "A", "Opponent busted");
  if (as === "play" || bs === "play") return;
  const sa = handScore(a), sb = handScore(b);
  if (sa === sb) return settle(m, "push", "Same total");
  return settle(m, sa > sb ? "A" : "B", "Higher hand");
}

function settle(m: M, winner: "A" | "B" | "push", reason: string) {
  const pot = m.stake * 2;
  const fee = winner === "push" ? 0 : Math.floor((pot * FEE_BPS) / 10_000);
  const payout = winner === "push" ? m.stake : pot - fee;
  const res = run(
    "UPDATE bj_matches SET status='settled', winner=?, reason=?, fee=?, payout=?, settled_at=? WHERE id=? AND status='playing'",
    winner, reason, fee, payout, now(), m.id,
  );
  if (Number(res.changes) !== 1) return;
  if (winner === "push") {
    refundIn(m, "A", m.a_did, m.stake, "refund", m.a_payer);
    refundIn(m, "B", m.b_did!, m.stake, "refund", m.b_payer);
  } else {
    refundIn(m, winner, winner === "A" ? m.a_did : m.b_did!, payout, "win", winner === "A" ? m.a_payer : m.b_payer);
    run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", "HOUSE", "house_fee", fee, `bj${m.id}`, now());
  }
}

/** Stands any player who has been idle past the turn limit. Runs before every read and move. */
async function sweep() {
  ready();
  const cutoff = now() - TURN_MS;
  const stale = all<M>(
    "SELECT * FROM bj_matches WHERE status='playing' AND ((a_state='play' AND a_at < ?) OR (b_state='play' AND b_at < ?))",
    cutoff, cutoff,
  );
  for (const row of stale) {
    tx(() => {
      let m = one<M>("SELECT * FROM bj_matches WHERE id = ?", row.id)!;
      if (m.status !== "playing") return;
      if (m.a_state === "play" && (m.a_at ?? 0) < cutoff) { applyMove(m, "A", "stand"); m = one<M>("SELECT * FROM bj_matches WHERE id = ?", row.id)!; }
      if (m.status === "playing" && m.b_state === "play" && (m.b_at ?? 0) < cutoff) applyMove(m, "B", "stand");
    });
  }
  void processPayouts();
}

/* ---------- payouts ---------- */

type P = { id: number; match_id: number; seat: Seat; kind: string; did: string; lamports: number; to_addr: string | null; status: string; sig: string | null; sent_at: number | null };

function destination(p: P): string | null {
  if (p.to_addr && chain.isValidAddress(p.to_addr)) return p.to_addr;
  const u = one<{ wallet: string | null }>("SELECT wallet FROM users WHERE did = ?", p.did);
  return u?.wallet && chain.isValidAddress(u.wallet) ? u.wallet : null;
}

export async function processPayouts() {
  ready();
  if (g.__bjPayBusy) return;
  g.__bjPayBusy = true;
  const retry = (g.__bjRetry ??= new Map());
  try {
    for (const p of all<P>("SELECT * FROM bj_payouts WHERE status IN ('pending','submitted','failed') ORDER BY id LIMIT 20")) {
      if (now() < (retry.get(p.id) ?? 0)) continue;
      try {
        if (p.sig) {
          const st = await chain.txStatus(p.sig);
          if (st === "confirmed") {
            run("UPDATE bj_payouts SET status='sent' WHERE id=?", p.id);
            run("INSERT OR IGNORE INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", p.did, "bj_payout", p.lamports, `bjp${p.id}`, now());
            continue;
          }
          if (st === "pending" && now() - (p.sent_at ?? 0) < 45_000) continue;
          run("UPDATE bj_payouts SET sig=NULL, status='failed' WHERE id=?", p.id);
        }
        const to = destination(p);
        if (!to || !chain.houseAddress()) {
          // Nowhere to send it on-chain: put it on the player's game balance exactly once.
          tx(() => {
            const r = run("UPDATE bj_payouts SET status='ledger' WHERE id=? AND status != 'ledger' AND status != 'sent'", p.id);
            if (Number(r.changes) === 1) credit(p.did, "bj_credit", p.lamports, `bjp${p.id}`);
          });
          continue;
        }
        const sig = await chain.sendSol(to, p.lamports);
        run("UPDATE bj_payouts SET status='submitted', sig=?, to_addr=?, sent_at=? WHERE id=?", sig, to, now(), p.id);
      } catch (err) {
        console.error("[solzino] blackjack payout failed, will retry:", err);
        retry.set(p.id, now() + 30_000);
      }
    }
  } finally {
    g.__bjPayBusy = false;
  }
}

/* ---------- views ---------- */

const pfpFor = (pid: string | null) => (pid ? one<{ pfp: string | null }>("SELECT pfp FROM users WHERE pid = ?", pid)?.pfp ?? null : null);

export async function listMatches(did: string | null) {
  await sweep();
  const rows = all<M>(
    `SELECT * FROM bj_matches WHERE status IN ('waiting','playing') OR (status = 'settled' AND settled_at > ?)
     ORDER BY id DESC LIMIT ?`,
    now() - FINISHED_VISIBLE_MS, LIST_LIMIT,
  );
  return {
    minBet: MIN_BET, maxBet: MAX_BET, feeBps: FEE_BPS,
    matches: rows.map((m) => ({
      id: m.id, stake: m.stake, players: m.b_did ? 2 : 1, status: m.status as "waiting" | "playing" | "settled",
      mine: seatOf(m, did) != null, seat: seatOf(m, did), creator: m.a_name, opponent: m.b_name,
    })),
  };
}

type SeatView = {
  pid: string; name: string; hue: number; pfp: string | null; state: SeatState | null; cardCount: number;
  cards: Card[] | null; total: number | null; soft: boolean; natural: boolean; deadline: number | null;
};

export async function view(did: string | null, id: number) {
  await sweep();
  const m = one<M>("SELECT * FROM bj_matches WHERE id = ?", id);
  if (!m) throw new ApiError("Match not found.", 404);
  const mine = seatOf(m, did);
  const over = m.status === "settled";
  const mk = (seat: Seat): SeatView | null => {
    const pid = seat === "A" ? m.a_pid : m.b_pid;
    if (!pid) return null;
    const cards = parse<Card[]>(seat === "A" ? m.a_cards : m.b_cards, []);
    const show = over || mine === seat;
    const v = handValue(cards);
    const state = seat === "A" ? m.a_state : m.b_state;
    const at = seat === "A" ? m.a_at : m.b_at;
    return {
      pid, name: (seat === "A" ? m.a_name : m.b_name)!, hue: (seat === "A" ? m.a_hue : m.b_hue)!, pfp: pfpFor(pid),
      // The opponent's cards, total and stand/bust status stay hidden until the match ends.
      state: show ? state : null, cardCount: cards.length, cards: show ? cards : null,
      total: show && cards.length ? v.total : null, soft: show && v.soft, natural: show && isNatural(cards),
      deadline: show && m.status === "playing" && state === "play" && at ? at + TURN_MS : null,
    };
  };
  let proof: (BlackjackProof & { reason: string | null }) | null = null;
  if (over && m.b_seed) {
    proof = {
      matchId: m.id, serverSeed: m.server_seed, seedHash: m.seed_hash, creatorSeed: m.a_seed, joinerSeed: m.b_seed,
      hits: parse<Seat[]>(m.hits, []), handA: parse<Card[]>(m.a_cards, []), handB: parse<Card[]>(m.b_cards, []), reason: m.reason,
    };
  }
  const balance = did ? ensureUser(did).balance : null;
  return {
    id: m.id, status: m.status, stake: m.stake, seedHash: m.seed_hash, feeBps: FEE_BPS,
    mySeat: mine, A: mk("A"), B: mk("B"),
    startedAt: m.started_at, cardsDealt: m.status === "playing" || over ? 4 + parse<Seat[]>(m.hits, []).length : 0,
    winner: m.winner, reason: m.reason, fee: m.fee, payout: m.payout, turnMs: TURN_MS,
    creatorSeedCommitted: true, // creator's seed is stored when the match is created
    proof, balance, now: now(),
  };
}

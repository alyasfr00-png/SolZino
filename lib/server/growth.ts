import { randomBytes } from "node:crypto";
import { ApiError } from "./config";
import { db, tx } from "./db";

/**
 * Levels, rakeback and affiliate.
 *
 * Level comes from lifetime wager (jackpot, blackjack, coinflip). Rakeback pays a share of the house fee a player has
 * contributed, at the rate of their current level. Affiliate pays a share of the house fee contributed by players that
 * signed up through a referral link. Both accrue from settled games and are claimed into the game balance; what was
 * already claimed is read back from the ledger, so a claim can never pay the same fee twice.
 */
export type Level = { name: string; minSol: number; rakebackBps: number };
export type GrowthSettings = {
  levels: Level[];
  rakebackEnabled: boolean;
  affiliateEnabled: boolean;
  /** Share of the house fee from a referred player that goes to the referrer, in basis points of the fee. 100 = 1%. */
  affiliateBps: number;
};

const KEY = "growth";
const L = 1e9;
const MIN_CLAIM = 10_000; // 0.00001 SOL

export const DEFAULT_LEVELS: Level[] = [
  { name: "Bronze", minSol: 0, rakebackBps: 500 },
  { name: "Silver", minSol: 1, rakebackBps: 800 },
  { name: "Gold", minSol: 5, rakebackBps: 1000 },
  { name: "Platinum", minSol: 25, rakebackBps: 1300 },
  { name: "Diamond", minSol: 100, rakebackBps: 1600 },
  { name: "Master", minSol: 500, rakebackBps: 2000 },
];

const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const run = (sql: string, ...args: unknown[]) => db().prepare(sql).run(...args);

let migrated = false;
function ready() {
  if (migrated) return;
  try { db().exec("ALTER TABLE users ADD COLUMN ref_by TEXT"); } catch { /* already there */ }
  try { db().exec("CREATE INDEX IF NOT EXISTS users_ref_by ON users(ref_by)"); } catch { /* ignore */ }
  migrated = true;
}

function cleanLevels(input: unknown): Level[] {
  if (!Array.isArray(input) || input.length < 1 || input.length > 12) throw new ApiError("Give between 1 and 12 levels.");
  const out = input.map((raw) => {
    const r = raw as Partial<Level>;
    const name = String(r.name ?? "").trim().slice(0, 18);
    const minSol = Number(r.minSol);
    const rakebackBps = Math.round(Number(r.rakebackBps));
    if (!name) throw new ApiError("Every level needs a name.");
    if (!Number.isFinite(minSol) || minSol < 0) throw new ApiError(`Bad wager for ${name}.`);
    if (!Number.isFinite(rakebackBps) || rakebackBps < 0 || rakebackBps > 10_000) throw new ApiError(`Rakeback for ${name} must be 0 to 100%.`);
    return { name, minSol, rakebackBps };
  }).sort((a, b) => a.minSol - b.minSol);
  if (out[0].minSol !== 0) throw new ApiError("The first level must start at 0 SOL.");
  return out;
}

export function getGrowthSettings(): GrowthSettings {
  const row = one<{ value: string }>("SELECT value FROM settings WHERE key = ?", KEY);
  const base: GrowthSettings = { levels: DEFAULT_LEVELS, rakebackEnabled: true, affiliateEnabled: true, affiliateBps: 100 };
  if (!row) return base;
  try {
    const v = JSON.parse(row.value) as Partial<GrowthSettings>;
    return {
      levels: v.levels ? cleanLevels(v.levels) : base.levels,
      rakebackEnabled: v.rakebackEnabled ?? true,
      affiliateEnabled: v.affiliateEnabled ?? true,
      affiliateBps: Number.isFinite(v.affiliateBps) ? Number(v.affiliateBps) : base.affiliateBps,
    };
  } catch {
    return base;
  }
}

export function setGrowthSettings(input: Partial<Record<keyof GrowthSettings, unknown>>) {
  const next = { ...getGrowthSettings() };
  if (input.levels !== undefined) next.levels = cleanLevels(input.levels);
  if (input.rakebackEnabled !== undefined) next.rakebackEnabled = Boolean(input.rakebackEnabled);
  if (input.affiliateEnabled !== undefined) next.affiliateEnabled = Boolean(input.affiliateEnabled);
  if (input.affiliateBps !== undefined) {
    const bps = Math.round(Number(input.affiliateBps));
    if (!Number.isFinite(bps) || bps < 0 || bps > 10_000) throw new ApiError("Affiliate share must be 0 to 100% of the house fee.");
    next.affiliateBps = bps;
  }
  const json = JSON.stringify(next);
  run("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = ?", KEY, json, json);
  return next;
}

/* ---------- levels ---------- */

export function levelIndex(wageredLamports: number, s: GrowthSettings) {
  const sol = wageredLamports / L;
  let idx = 0;
  s.levels.forEach((lv, i) => { if (sol >= lv.minSol) idx = i; });
  return idx;
}

/* ---------- levels given by hand ---------- */

const GRANTS = "level_grants";

/** pid -> level number (1-based) the owner gave that player. A player keeps whichever is higher, given or earned. */
export function getGrants(): Record<string, number> {
  const row = one<{ value: string }>("SELECT value FROM settings WHERE key = ?", GRANTS);
  if (!row) return {};
  try { return JSON.parse(row.value) as Record<string, number>; } catch { return {}; }
}

function effIndex(pid: string, wagered: number, s: GrowthSettings, grants = getGrants()) {
  const earned = levelIndex(wagered, s);
  const given = Math.min(s.levels.length, Math.max(0, Math.floor(Number(grants[pid] ?? 0)))) - 1;
  return Math.max(earned, given);
}

/** level 0 clears the grant. */
export function setLevelGrant(pid: string, level: unknown) {
  ready();
  const p = pid.trim();
  const user = one<{ pid: string }>("SELECT pid FROM users WHERE pid = ?", p);
  if (!user) throw new ApiError("No player with that username.");
  const n = Math.floor(Number(level));
  const s = getGrowthSettings();
  if (!Number.isFinite(n) || n < 0 || n > s.levels.length) throw new ApiError(`Level must be 0 (clear) to ${s.levels.length}.`);
  const g = getGrants();
  if (n === 0) delete g[p]; else g[p] = n;
  const json = JSON.stringify(g);
  run("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = ?", GRANTS, json, json);
}

export function listGrants() {
  ready();
  const s = getGrowthSettings();
  const g = getGrants();
  return Object.entries(g).map(([pid, n]) => {
    const u = one<{ name: string }>("SELECT name FROM users WHERE pid = ?", pid);
    return { pid, name: u?.name ?? pid, level: n, levelName: s.levels[Math.min(n, s.levels.length) - 1]?.name ?? "" };
  });
}

const tableExists = (name: string) => !!one("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name);

/** One row per player per wager: jackpot bets plus both sides of every started coinflip and blackjack match. */
function wagerUnion() {
  const parts = ["SELECT pid, lamports AS amt FROM bets"];
  for (const t of ["cf_matches", "bj_matches", "rps_matches"]) {
    if (!tableExists(t)) continue;
    parts.push(`SELECT a_pid AS pid, stake AS amt FROM ${t} WHERE b_pid IS NOT NULL`);
    parts.push(`SELECT b_pid AS pid, stake AS amt FROM ${t} WHERE b_pid IS NOT NULL`);
  }
  return parts.join(" UNION ALL ");
}

/** One row per player per settled game: the part of the house fee that player contributed. */
function feeUnion() {
  const parts = [
    `SELECT b.pid AS pid, COALESCE(r.fee, 0) * 1.0 * b.lamports / r.total AS fee
     FROM bets b JOIN rounds r ON r.id = b.round_id WHERE r.status = 'settled' AND COALESCE(r.total, 0) > 0`,
  ];
  for (const t of ["cf_matches", "bj_matches", "rps_matches"]) {
    if (!tableExists(t)) continue;
    parts.push(`SELECT a_pid AS pid, COALESCE(fee, 0) / 2.0 AS fee FROM ${t} WHERE status = 'settled' AND b_pid IS NOT NULL`);
    parts.push(`SELECT b_pid AS pid, COALESCE(fee, 0) / 2.0 AS fee FROM ${t} WHERE status = 'settled' AND b_pid IS NOT NULL`);
  }
  return parts.join(" UNION ALL ");
}

export function wageredFor(pids: string[]): Map<string, number> {
  const map = new Map<string, number>();
  const list = [...new Set(pids)].filter(Boolean);
  if (!list.length) return map;
  ready();
  const rows = all<{ pid: string; w: number }>(
    `SELECT pid, SUM(amt) AS w FROM (${wagerUnion()}) WHERE pid IN (${list.map(() => "?").join(",")}) GROUP BY pid`, ...list);
  for (const r of rows) map.set(r.pid, Number(r.w));
  return map;
}

/** Level shown next to chat names. */
export function levelsFor(pids: string[]): Map<string, { n: number; name: string }> {
  const s = getGrowthSettings();
  const w = wageredFor(pids);
  const grants = getGrants();
  const out = new Map<string, { n: number; name: string }>();
  for (const pid of new Set(pids)) {
    const i = effIndex(pid, w.get(pid) ?? 0, s, grants);
    out.set(pid, { n: i + 1, name: s.levels[i].name });
  }
  return out;
}

export const levelOf = (pid: string) => levelsFor([pid]).get(pid)!;

/* ---------- earnings ---------- */

const feeOf = (pid: string) =>
  Number(one<{ f: number | null }>(`SELECT SUM(fee) AS f FROM (${feeUnion()}) WHERE pid = ?`, pid)?.f ?? 0);
const refFeeOf = (pid: string) =>
  Number(one<{ f: number | null }>(
    `SELECT SUM(f.fee) AS f FROM (${feeUnion()}) f JOIN users u ON u.pid = f.pid WHERE u.ref_by = ?`, pid)?.f ?? 0);
const claimedOf = (did: string, kind: string) =>
  Number(one<{ s: number | null }>("SELECT SUM(lamports) AS s FROM ledger WHERE did = ? AND kind = ?", did, kind)?.s ?? 0);

function money(did: string, pid: string, s: GrowthSettings, wagered: number) {
  const lv = s.levels[effIndex(pid, wagered, s)];
  const rbEarned = s.rakebackEnabled ? Math.floor((feeOf(pid) * lv.rakebackBps) / 10_000) : 0;
  const rbClaimed = claimedOf(did, "rakeback");
  const afEarned = s.affiliateEnabled ? Math.floor((refFeeOf(pid) * s.affiliateBps) / 10_000) : 0;
  const afClaimed = claimedOf(did, "affiliate");
  return {
    rate: lv.rakebackBps,
    rakeback: { earned: rbEarned, claimed: rbClaimed, claimable: Math.max(0, rbEarned - rbClaimed) },
    affiliate: { earned: afEarned, claimed: afClaimed, claimable: Math.max(0, afEarned - afClaimed) },
  };
}

export function growthView(did: string) {
  ready();
  const user = one<{ pid: string; ref_by: string | null }>("SELECT pid, ref_by FROM users WHERE did = ?", did);
  if (!user) throw new ApiError("Unknown player.", 404);
  const s = getGrowthSettings();
  const wagered = wageredFor([user.pid]).get(user.pid) ?? 0;
  const i = effIndex(user.pid, wagered, s);
  const next = s.levels[i + 1] ?? null;
  const cur = s.levels[i];
  const m = money(did, user.pid, s, wagered);
  const refs = all<{ pid: string; name: string; hue: number; pfp: string | null }>(
    "SELECT pid, name, hue, pfp FROM users WHERE ref_by = ? ORDER BY created_at DESC LIMIT 50", user.pid);
  const refW = wageredFor(refs.map((r) => r.pid));
  const referredCount = Number(one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE ref_by = ?", user.pid)?.n ?? 0);
  const referrer = user.ref_by ? one<{ name: string }>("SELECT name FROM users WHERE pid = ?", user.ref_by)?.name ?? null : null;
  return {
    wagered,
    level: { n: i + 1, name: cur.name, minSol: cur.minSol },
    next: next ? { n: i + 2, name: next.name, minSol: next.minSol, remaining: Math.max(0, Math.round(next.minSol * L - wagered)) } : null,
    progress: next ? Math.min(1, Math.max(0, (wagered / L - cur.minSol) / (next.minSol - cur.minSol))) : 1,
    levels: s.levels,
    rakeback: { enabled: s.rakebackEnabled, rateBps: m.rate, ...m.rakeback },
    affiliate: {
      enabled: s.affiliateEnabled, bps: s.affiliateBps, code: user.pid, referrer, referred: referredCount, ...m.affiliate,
      referrals: refs.map((r) => ({ ...r, wagered: refW.get(r.pid) ?? 0 })),
    },
    minClaim: MIN_CLAIM,
  };
}

export function claim(did: string, kind: unknown) {
  ready();
  if (kind !== "rakeback" && kind !== "affiliate") throw new ApiError("Unknown reward.");
  const s = getGrowthSettings();
  return tx(() => {
    const user = one<{ pid: string }>("SELECT pid FROM users WHERE did = ?", did);
    if (!user) throw new ApiError("Unknown player.", 404);
    const wagered = wageredFor([user.pid]).get(user.pid) ?? 0;
    const m = money(did, user.pid, s, wagered)[kind];
    if (m.claimable < MIN_CLAIM) throw new ApiError("Nothing to claim yet.");
    run("INSERT INTO ledger(did, kind, lamports, ref, at) VALUES(?,?,?,?,?)", did, kind, m.claimable, `${kind}-${Date.now()}-${randomBytes(4).toString("hex")}`, Date.now());
    run("UPDATE users SET balance = balance + ? WHERE did = ?", m.claimable, did);
    return { ok: true, claimed: m.claimable };
  });
}

/** Tie a new player to the referrer whose link they used. Only players with no wagers yet, never themselves. */
export function attachReferrer(did: string, code: unknown) {
  ready();
  const s = getGrowthSettings();
  if (!s.affiliateEnabled) return { ok: false };
  const pid = String(code ?? "").trim();
  const user = one<{ pid: string; ref_by: string | null }>("SELECT pid, ref_by FROM users WHERE did = ?", did);
  if (!user || user.ref_by || !pid || pid === user.pid) return { ok: false };
  if (!one("SELECT 1 FROM users WHERE pid = ?", pid)) return { ok: false };
  if ((wageredFor([user.pid]).get(user.pid) ?? 0) > 0) return { ok: false };
  // No loops: the referrer cannot already be referred by this player.
  if (one("SELECT 1 FROM users WHERE pid = ? AND ref_by = ?", pid, user.pid)) return { ok: false };
  run("UPDATE users SET ref_by = ? WHERE did = ? AND ref_by IS NULL", pid, did);
  return { ok: true };
}

/** Admin: set or clear who referred a player. */
export function setReferrer(pid: string, ref: string) {
  ready();
  const p = pid.trim();
  const r = ref.trim();
  if (!one("SELECT 1 FROM users WHERE pid = ?", p)) throw new ApiError("Unknown player.");
  if (r) {
    if (r === p) throw new ApiError("A player cannot refer themselves.");
    if (!one("SELECT 1 FROM users WHERE pid = ?", r)) throw new ApiError("Unknown referrer.");
  }
  run("UPDATE users SET ref_by = ? WHERE pid = ?", r || null, p);
}

export function growthAdmin() {
  ready();
  const paid = (kind: string) => Number(one<{ s: number | null }>("SELECT SUM(lamports) AS s FROM ledger WHERE kind = ?", kind)?.s ?? 0);
  const top = all<{ pid: string; name: string; n: number }>(
    `SELECT r.pid AS pid, r.name AS name, COUNT(u.pid) AS n FROM users u JOIN users r ON r.pid = u.ref_by
     GROUP BY r.pid ORDER BY n DESC LIMIT 10`);
  return {
    settings: getGrowthSettings(),
    grants: listGrants(),
    rakebackPaid: paid("rakeback"),
    affiliatePaid: paid("affiliate"),
    referred: Number(one<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE ref_by IS NOT NULL")?.n ?? 0),
    topReferrers: top.map((t) => ({ ...t, earned: Math.floor((refFeeOf(t.pid) * getGrowthSettings().affiliateBps) / 10_000) })),
  };
}

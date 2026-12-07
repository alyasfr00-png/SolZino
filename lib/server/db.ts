import fs from "node:fs";
import path from "node:path";

type Row = Record<string, unknown>;
type Stmt = {
  get(...args: unknown[]): Row | undefined;
  all(...args: unknown[]): Row[];
  run(...args: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
};
export type DB = { exec(sql: string): void; prepare(sql: string): Stmt };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(
  did TEXT PRIMARY KEY, pid TEXT UNIQUE NOT NULL, name TEXT NOT NULL, hue INTEGER NOT NULL,
  deposit_code TEXT UNIQUE NOT NULL, balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0), created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rounds(
  id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, seed TEXT NOT NULL, seed_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL, ends_at INTEGER, target_slot INTEGER, lock_at INTEGER, draw_slot INTEGER,
  blockhash TEXT, digest TEXT, ticket INTEGER, total INTEGER, fee INTEGER, payout INTEGER,
  winner_pid TEXT, winner_name TEXT, winner_hue INTEGER, winner_lamports INTEGER, settled_at INTEGER);
CREATE TABLE IF NOT EXISTS bets(
  id INTEGER PRIMARY KEY AUTOINCREMENT, round_id INTEGER NOT NULL REFERENCES rounds(id), pid TEXT NOT NULL,
  name TEXT NOT NULL, hue INTEGER NOT NULL, did TEXT, lamports INTEGER NOT NULL CHECK(lamports > 0), at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ledger(
  id INTEGER PRIMARY KEY AUTOINCREMENT, did TEXT NOT NULL, kind TEXT NOT NULL, lamports INTEGER NOT NULL,
  ref TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE(kind, ref));
CREATE TABLE IF NOT EXISTS withdrawals(
  id INTEGER PRIMARY KEY AUTOINCREMENT, did TEXT NOT NULL, to_addr TEXT NOT NULL, lamports INTEGER NOT NULL,
  status TEXT NOT NULL, sig TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS seen_sigs(sig TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS chat(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pid TEXT NOT NULL,
  name TEXT NOT NULL,
  hue INTEGER NOT NULL,
  text TEXT NOT NULL,
  at INTEGER NOT NULL,
  reply_to INTEGER,
  reply_name TEXT,
  reply_text TEXT);
CREATE INDEX IF NOT EXISTS chat_at ON chat(at DESC);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bans(pid TEXT PRIMARY KEY, reason TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chat_mutes(pid TEXT PRIMARY KEY, until INTEGER NOT NULL, reason TEXT, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS chat_bans(pid TEXT PRIMARY KEY, reason TEXT, at INTEGER NOT NULL);
`;

const g = globalThis as { __solzinoDb?: DB };

export function db(): DB {
  if (g.__solzinoDb) return g.__solzinoDb;
  const sqlite = process.getBuiltinModule("node:sqlite") as unknown as {
    DatabaseSync: new (file: string) => DB;
  };
  const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  const file = process.env.SOLZINO_DB
    || (volume ? path.join(volume, "solzino.db") : path.join(process.cwd(), "data", "solzino.db"));
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const d = new sqlite.DatabaseSync(file);
  d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  d.exec(SCHEMA);
  // Migrate older chat tables that predate reply columns.
  try { d.exec("ALTER TABLE chat ADD COLUMN reply_to INTEGER"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE chat ADD COLUMN reply_name TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE chat ADD COLUMN reply_text TEXT"); } catch { /* already exists */ }
  // Preferred payout wallet on users.
  try { d.exec("ALTER TABLE users ADD COLUMN wallet TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE users ADD COLUMN username_set INTEGER DEFAULT 0"); } catch { /* already exists */ }
  try { d.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_name_ci ON users(lower(name)) WHERE username_set = 1"); } catch { /* existing duplicates */ }
  try { d.exec("ALTER TABLE users ADD COLUMN pfp TEXT"); } catch { /* already exists */ }
  // On-chain payout tracking for settled rounds (90% of pot).
  try { d.exec("ALTER TABLE rounds ADD COLUMN payout_sig TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE rounds ADD COLUMN payout_status TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE bets ADD COLUMN payer TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE bets ADD COLUMN sig TEXT"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE users ADD COLUMN tip_balance INTEGER NOT NULL DEFAULT 0"); } catch { /* already exists */ }
  try { d.exec("ALTER TABLE users ADD COLUMN playthrough INTEGER NOT NULL DEFAULT 0"); } catch { /* already exists */ }
  d.exec(`CREATE TABLE IF NOT EXISTS notices(
    id INTEGER PRIMARY KEY AUTOINCREMENT, did TEXT NOT NULL, kind TEXT NOT NULL,
    from_name TEXT, lamports INTEGER NOT NULL, played INTEGER NOT NULL DEFAULT 0,
    at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`);
  try { d.exec("ALTER TABLE notices ADD COLUMN played INTEGER NOT NULL DEFAULT 0"); } catch { /* already exists */ }
  g.__solzinoDb = d;
  return d;
}

/** Run fn atomically. fn must be synchronous (no await inside). */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (err) {
    d.exec("ROLLBACK");
    throw err;
  }
}

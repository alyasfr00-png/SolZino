import { ApiError } from "./config";
import { db } from "./db";

/** Weekly (or custom-length) wager race. The top 3 by total wagered in the current period win the prizes. */
export type RewardSettings = {
  /** Prize text for 1st, 2nd and 3rd, e.g. "5 SOL". */
  prizes: [string, string, string];
  /** Period length in days. */
  days: number;
  /** When the first period started (ms). Periods repeat back to back from here. */
  startAt: number;
};

export type RewardEntry = { rank: number; pid: string; name: string; hue: number; pfp: string | null; wagered: number };

export type RewardsView = {
  prizes: [string, string, string];
  days: number;
  periodStart: number;
  periodEnd: number;
  leaders: RewardEntry[];
  lastWinners: RewardEntry[];
};

const KEY = "rewards";
const DAY = 86_400_000;

function defaults(): RewardSettings {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // Monday 00:00 UTC
  return { prizes: ["1 SOL", "0.5 SOL", "0.25 SOL"], days: 7, startAt: d.getTime() };
}

export function getRewardSettings(): RewardSettings {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(KEY) as { value: string } | undefined;
  if (!row) return defaults();
  try {
    const v = JSON.parse(row.value) as Partial<RewardSettings>;
    const base = defaults();
    return {
      prizes: Array.isArray(v.prizes) && v.prizes.length === 3 ? (v.prizes.map(String) as [string, string, string]) : base.prizes,
      days: Number.isFinite(v.days) && v.days! > 0 ? Number(v.days) : base.days,
      startAt: Number.isFinite(v.startAt) ? Number(v.startAt) : base.startAt,
    };
  } catch {
    return defaults();
  }
}

export function setRewardSettings(input: { prizes?: unknown; days?: unknown; startAt?: unknown }) {
  const cur = getRewardSettings();
  const next: RewardSettings = { ...cur };
  if (input.prizes !== undefined) {
    if (!Array.isArray(input.prizes) || input.prizes.length !== 3) throw new ApiError("Give three prizes.");
    next.prizes = input.prizes.map((p) => String(p ?? "").trim().slice(0, 60)) as [string, string, string];
  }
  if (input.days !== undefined) {
    const days = Number(input.days);
    if (!Number.isFinite(days) || days < 0.04 || days > 365) throw new ApiError("Period must be between 1 hour and 365 days.");
    next.days = days;
  }
  if (input.startAt !== undefined) {
    const at = Number(input.startAt);
    if (!Number.isFinite(at) || at <= 0) throw new ApiError("Bad start time.");
    next.startAt = at;
  }
  const json = JSON.stringify(next);
  db().prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = ?").run(KEY, json, json);
  return next;
}

function period(s: RewardSettings, at: number) {
  const len = s.days * DAY;
  const i = Math.floor((at - s.startAt) / len);
  const start = s.startAt + Math.max(0, i) * len;
  return { start, end: start + len };
}

/** Total wagered per player in [from, to) across jackpot, blackjack and coinflip. */
function leaderboard(from: number, to: number, limit: number): RewardEntry[] {
  const parts = ["SELECT pid, lamports AS amt FROM bets WHERE at >= ? AND at < ?"];
  const args: unknown[] = [from, to];
  for (const t of ["cf_matches", "bj_matches", "rps_matches"]) {
    const exists = db().prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
    if (!exists) continue;
    parts.push(`SELECT a_pid AS pid, stake AS amt FROM ${t} WHERE started_at >= ? AND started_at < ? AND b_pid IS NOT NULL`);
    parts.push(`SELECT b_pid AS pid, stake AS amt FROM ${t} WHERE started_at >= ? AND started_at < ? AND b_pid IS NOT NULL`);
    args.push(from, to, from, to);
  }
  const rows = db().prepare(
    `SELECT w.pid AS pid, SUM(w.amt) AS wagered, u.name AS name, u.hue AS hue, u.pfp AS pfp
     FROM (${parts.join(" UNION ALL ")}) w LEFT JOIN users u ON u.pid = w.pid
     GROUP BY w.pid ORDER BY wagered DESC LIMIT ?`,
  ).all(...args, limit) as { pid: string; wagered: number; name: string | null; hue: number | null; pfp: string | null }[];
  return rows.map((r, i) => ({
    rank: i + 1, pid: r.pid, name: r.name ?? "player", hue: r.hue ?? 265, pfp: r.pfp ?? null, wagered: Number(r.wagered),
  }));
}

export function rewardsView(): RewardsView {
  const s = getRewardSettings();
  const t = Date.now();
  const cur = period(s, t);
  const started = t >= s.startAt;
  const prevLen = s.days * DAY;
  return {
    prizes: s.prizes,
    days: s.days,
    periodStart: started ? cur.start : s.startAt,
    periodEnd: started ? cur.end : s.startAt + prevLen,
    leaders: started ? leaderboard(cur.start, cur.end, 25) : [],
    lastWinners: started && cur.start - prevLen >= s.startAt ? leaderboard(cur.start - prevLen, cur.start, 3) : [],
  };
}

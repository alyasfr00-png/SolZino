import { db } from "./db";

const all = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).all(...args) as T[];
const one = <T>(sql: string, ...args: unknown[]) => db().prepare(sql).get(...args) as T | undefined;
const has = (t: string) => !!one("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t);
const GAMES = [["cf_matches", "Coinflip"], ["bj_matches", "Blackjack"], ["rps_matches", "Rock Paper Scissors"]] as const;
const DAY = 86_400_000;

/** One row per player per stake: jackpot bets plus both seats of every started match. */
function stakes(): string {
  const p = ["SELECT pid, lamports AS amt, at FROM bets WHERE pid NOT LIKE 'bot\\_%' ESCAPE '\\'"];
  for (const [t] of GAMES) {
    if (!has(t)) continue;
    p.push(`SELECT a_pid AS pid, stake AS amt, created_at AS at FROM ${t} WHERE b_pid IS NOT NULL`);
    p.push(`SELECT b_pid AS pid, stake AS amt, created_at AS at FROM ${t} WHERE b_pid IS NOT NULL`);
  }
  return p.join(" UNION ALL ");
}

/** Wins and losses per player: payout minus stake for each settled match and jackpot round. */
function results(): string {
  const p = ["SELECT winner_pid AS pid, COALESCE(payout,0) - COALESCE(winner_lamports,0) AS net, 1 AS won, settled_at AS at FROM rounds WHERE status='settled' AND winner_pid IS NOT NULL"];
  for (const [t] of GAMES) {
    if (!has(t)) continue;
    p.push(`SELECT CASE winner WHEN 'A' THEN a_pid ELSE b_pid END AS pid, COALESCE(payout,0) - stake AS net, 1 AS won, settled_at AS at FROM ${t} WHERE status='settled' AND winner IN ('A','B')`);
    p.push(`SELECT CASE winner WHEN 'A' THEN b_pid ELSE a_pid END AS pid, -stake AS net, 0 AS won, settled_at AS at FROM ${t} WHERE status='settled' AND winner IN ('A','B')`);
  }
  return p.join(" UNION ALL ");
}

export function adminUsers(q: string) {
  const term = `%${q.trim().replace(/^@/, "").toLowerCase()}%`;
  const rows = all<{ pid: string; did: string; name: string; created_at: number }>(
    `SELECT pid, did, name, created_at FROM users WHERE ? = '%%' OR lower(name) LIKE ? OR lower(pid) LIKE ? ORDER BY created_at DESC LIMIT 60`, term, term, term);
  const pids = rows.map((r) => r.pid);
  const ph = pids.map(() => "?").join(",");
  const wag = new Map<string, { w: number; n: number; last: number }>();
  const net = new Map<string, { net: number; won: number; played: number }>();
  const banned = new Set<string>(); const muted = new Set<string>();
  if (pids.length) {
    for (const r of all<{ pid: string; w: number; n: number; last: number }>(`SELECT pid, SUM(amt) AS w, COUNT(*) AS n, MAX(at) AS last FROM (${stakes()}) WHERE pid IN (${ph}) GROUP BY pid`, ...pids)) wag.set(r.pid, r);
    for (const r of all<{ pid: string; net: number; won: number; played: number }>(`SELECT pid, SUM(net) AS net, SUM(won) AS won, COUNT(*) AS played FROM (${results()}) WHERE pid IN (${ph}) GROUP BY pid`, ...pids)) net.set(r.pid, r);
    for (const r of all<{ pid: string }>(`SELECT pid FROM bans WHERE pid IN (${ph})`, ...pids)) banned.add(r.pid);
    for (const r of all<{ pid: string }>(`SELECT pid FROM chat_mutes WHERE until > ? AND pid IN (${ph})`, Date.now(), ...pids)) muted.add(r.pid);
    for (const r of all<{ pid: string }>(`SELECT pid FROM chat_bans WHERE pid IN (${ph})`, ...pids)) muted.add(r.pid);
  }
  return rows.map((u) => ({
    pid: u.pid, name: u.name, joined: u.created_at,
    wagered: Number(wag.get(u.pid)?.w ?? 0), bets: Number(wag.get(u.pid)?.n ?? 0), lastBet: wag.get(u.pid)?.last ?? null,
    net: Number(net.get(u.pid)?.net ?? 0), won: Number(net.get(u.pid)?.won ?? 0), played: Number(net.get(u.pid)?.played ?? 0),
    banned: banned.has(u.pid), chatLimited: muted.has(u.pid),
  }));
}

export function adminGames() {
  const since = Date.now() - DAY;
  const perGame: { game: string; matches24h: number; volume24h: number; fees24h: number; live: number; waiting: number }[] = GAMES.filter(([t]) => has(t)).map(([t, label]) => {
    const s = one<{ n: number; vol: number; fees: number; live: number; waiting: number }>(
      `SELECT COUNT(*) AS n, COALESCE(SUM(stake*2),0) AS vol, COALESCE(SUM(fee),0) AS fees,
        SUM(status='playing') AS live, SUM(status='waiting') AS waiting FROM ${t} WHERE created_at > ? AND (b_pid IS NOT NULL OR status IN ('waiting'))`, since);
    return { game: label, matches24h: Number(s?.n ?? 0), volume24h: Number(s?.vol ?? 0), fees24h: Number(s?.fees ?? 0), live: Number(s?.live ?? 0), waiting: Number(s?.waiting ?? 0) };
  });
  const jr = one<{ n: number; vol: number; fees: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS vol, COALESCE(SUM(fee),0) AS fees FROM rounds WHERE status='settled' AND settled_at > ?", since);
  perGame.unshift({ game: "Jackpot", matches24h: Number(jr?.n ?? 0), volume24h: Number(jr?.vol ?? 0), fees24h: Number(jr?.fees ?? 0), live: 0, waiting: 0 });
  const recent: { game: string; id: number; status: string; stake: number; a: string; b: string | null; winner: string | null; payout: number | null; at: number }[] = [];
  for (const [t, label] of GAMES) {
    if (!has(t)) continue;
    for (const m of all<{ id: number; status: string; stake: number; a_name: string; b_name: string | null; winner: string | null; payout: number | null; created_at: number }>(
      `SELECT id, status, stake, a_name, b_name, winner, payout, created_at FROM ${t} ORDER BY id DESC LIMIT 25`)) {
      recent.push({ game: label, id: m.id, status: m.status, stake: m.stake, a: m.a_name, b: m.b_name, winner: m.winner === "A" ? m.a_name : m.winner === "B" ? m.b_name : m.winner, payout: m.payout, at: m.created_at });
    }
  }
  const rj = all<{ id: number; status: string; total: number | null; winner_name: string | null; payout: number | null; created_at: number }>("SELECT id, status, total, winner_name, payout, created_at FROM rounds ORDER BY id DESC LIMIT 15");
  for (const r of rj) recent.push({ game: "Jackpot", id: r.id, status: r.status, stake: r.total ?? 0, a: "Pot", b: null, winner: r.winner_name, payout: r.payout, at: r.created_at });
  recent.sort((x, y) => y.at - x.at);
  return { perGame, recent: recent.slice(0, 60) };
}

export function adminTransactions(kind: string) {
  const k = kind.trim();
  const rows = all<{ id: number; did: string; kind: string; lamports: number; ref: string; at: number; name: string | null; pid: string | null }>(
    `SELECT l.id, l.did, l.kind, l.lamports, l.ref, l.at, u.name, u.pid FROM ledger l LEFT JOIN users u ON u.did = l.did
     WHERE (? = '' OR l.kind = ?) AND l.did != 'HOUSE' ORDER BY l.id DESC LIMIT 100`, k, k);
  const kinds = all<{ kind: string; n: number; s: number }>("SELECT kind, COUNT(*) AS n, SUM(lamports) AS s FROM ledger WHERE did != 'HOUSE' GROUP BY kind ORDER BY n DESC");
  const wd = all<{ id: number; name: string | null; lamports: number; status: string; sig: string | null; at: number }>(
    "SELECT w.id, u.name, w.lamports, w.status, w.sig, w.at FROM withdrawals w LEFT JOIN users u ON u.did = w.did ORDER BY w.id DESC LIMIT 30");
  const day = one<{ n: number; s: number }>("SELECT COUNT(*) AS n, COALESCE(SUM(ABS(lamports)),0) AS s FROM ledger WHERE did != 'HOUSE' AND at > ?", Date.now() - DAY);
  return {
    kinds: kinds.map((x) => ({ kind: x.kind, n: Number(x.n), sum: Number(x.s) })),
    rows: rows.map((r) => ({ id: r.id, player: r.name ?? "unknown", pid: r.pid, kind: r.kind, lamports: r.lamports, ref: r.ref, at: r.at })),
    withdrawals: wd, entries24h: Number(day?.n ?? 0), moved24h: Number(day?.s ?? 0),
  };
}

type Flag = { level: "high" | "medium" | "low"; type: string; detail: string; pids: string[] };

/** Rule-based signals only. A flag is a lead to check, not proof. */
export function adminFraud() {
  const flags: Flag[] = [];
  const name = (pid: string) => one<{ name: string }>("SELECT name FROM users WHERE pid = ?", pid)?.name ?? pid;
  for (const [t, label] of GAMES) {
    if (!has(t)) continue;
    // Same wallet funding both seats, or one wallet behind several accounts.
    for (const r of all<{ a: string; b: string; n: number }>(`SELECT a_pid AS a, b_pid AS b, COUNT(*) AS n FROM ${t} WHERE b_pid IS NOT NULL AND a_payer IS NOT NULL AND a_payer = b_payer AND a_pid != b_pid GROUP BY a_pid, b_pid`)) {
      flags.push({ level: "high", type: "Self-play", detail: `${label}: ${name(r.a)} and ${name(r.b)} paid from the same wallet in ${r.n} match(es).`, pids: [r.a, r.b] });
    }
    // The same two players meeting again and again (chip dumping or wash trading).
    for (const r of all<{ a: string; b: string; n: number }>(
      `SELECT MIN(a_pid,b_pid) AS a, MAX(a_pid,b_pid) AS b, COUNT(*) AS n FROM ${t} WHERE b_pid IS NOT NULL AND created_at > ? AND a_pid != b_pid GROUP BY 1,2 HAVING n >= 5`, Date.now() - 3 * DAY)) {
      flags.push({ level: r.n >= 10 ? "high" : "medium", type: "Repeat pairing", detail: `${label}: ${name(r.a)} vs ${name(r.b)} ${r.n} times in 3 days.`, pids: [r.a, r.b] });
    }
  }
  // One wallet behind more than one account.
  const wallets = all<{ w: string; pids: string }>(
    `SELECT w, GROUP_CONCAT(DISTINCT pid) AS pids FROM (${GAMES.filter(([t]) => has(t)).map(([t]) => `SELECT a_payer AS w, a_pid AS pid FROM ${t} WHERE a_payer IS NOT NULL UNION ALL SELECT b_payer AS w, b_pid AS pid FROM ${t} WHERE b_payer IS NOT NULL`).join(" UNION ALL ") || "SELECT NULL AS w, NULL AS pid"}) GROUP BY w HAVING COUNT(DISTINCT pid) > 1`);
  for (const r of wallets) {
    const pids = String(r.pids).split(",");
    flags.push({ level: "medium", type: "Shared wallet", detail: `One wallet (${r.w.slice(0, 6)}…${r.w.slice(-4)}) funds ${pids.length} accounts: ${pids.map(name).join(", ")}.`, pids });
  }
  // Unusually high win rate over enough games.
  for (const r of all<{ pid: string; n: number; w: number }>(`SELECT pid, COUNT(*) AS n, SUM(won) AS w FROM (${results()}) GROUP BY pid HAVING n >= 12 AND 1.0 * w / n >= 0.8`)) {
    flags.push({ level: "medium", type: "High win rate", detail: `${name(r.pid)} won ${r.w} of ${r.n} settled games (${Math.round((100 * r.w) / r.n)}%).`, pids: [r.pid] });
  }
  // New accounts moving a lot of money fast.
  for (const r of all<{ pid: string; name: string; w: number }>(
    `SELECT u.pid, u.name, SUM(s.amt) AS w FROM users u JOIN (${stakes()}) s ON s.pid = u.pid WHERE u.created_at > ? GROUP BY u.pid HAVING w >= 2000000000`, Date.now() - DAY)) {
    flags.push({ level: "low", type: "New big spender", detail: `${r.name} joined under 24h ago and has wagered ${(Number(r.w) / 1e9).toFixed(2)} SOL.`, pids: [r.pid] });
  }
  // Many short matches cancelled or abandoned by the same player.
  for (const [t, label] of GAMES) {
    if (!has(t)) continue;
    for (const r of all<{ pid: string; n: number }>(`SELECT a_pid AS pid, COUNT(*) AS n FROM ${t} WHERE status = 'cancelled' AND created_at > ? GROUP BY a_pid HAVING n >= 10`, Date.now() - DAY)) {
      flags.push({ level: "low", type: "Cancel spam", detail: `${label}: ${name(r.pid)} cancelled ${r.n} matches in 24h.`, pids: [r.pid] });
    }
  }
  const banned = new Set(all<{ pid: string }>("SELECT pid FROM bans").map((b) => b.pid));
  const order = { high: 0, medium: 1, low: 2 };
  flags.sort((a, b) => order[a.level] - order[b.level]);
  return flags.map((f) => ({ ...f, anyBanned: f.pids.some((p) => banned.has(p)) }));
}

import { timingSafeEqual } from "node:crypto";
import { chain } from "@/lib/server/chain";
import { ApiError } from "@/lib/server/config";
import { adminStats, forceWinState, setForcedWinner, banChat, banUser, getChatPin, isMaintenance, listBans, muteChat, payoutIssues, retryPayout, setMaintenance, unbanChat, unbanUser, unmuteChat, unpinChat } from "@/lib/server/engine";
import { ownerOverview } from "@/lib/server/owner";
import { db } from "@/lib/server/db";
import { readJson, respond } from "@/lib/server/http";
import { growthAdmin, setGrowthSettings, setLevelGrant, setReferrer } from "@/lib/server/growth";
import { adminFraud, adminGames, adminTransactions, adminUsers } from "@/lib/server/adminTools";
import { getRewardSettings, setRewardSettings } from "@/lib/server/rewards";

/** Admin fields take a username or a player id; both resolve to the pid. */
function who(input: unknown): string {
  const q = String(input ?? "").trim().replace(/^@/, "");
  if (!q) return "";
  const byPid = db().prepare("SELECT pid FROM users WHERE pid = ?").get(q) as { pid: string } | undefined;
  if (byPid) return byPid.pid;
  const rows = db().prepare("SELECT pid FROM users WHERE lower(name) = lower(?)").all(q) as { pid: string }[];
  if (rows.length === 1) return rows[0].pid;
  if (rows.length > 1) throw new ApiError(`More than one player is called ${q}. Use the player id.`);
  return q; // unknown: let the action report it (or unban/unmute an id that no longer exists)
}

const fails = new Map<string, { n: number; until: number }>();

function check(req: Request) {
  const key = process.env.ADMIN_KEY;
  if (!key) throw new ApiError("Admin is not configured.", 500);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const rec = fails.get(ip);
  if (rec && rec.n >= 5 && rec.until > Date.now()) throw new ApiError("Too many attempts. Try later.", 429);
  const got = Buffer.from(req.headers.get("x-admin-key") ?? "");
  const want = Buffer.from(key);
  if (got.length !== want.length || !timingSafeEqual(got, want)) {
    const n = (rec && rec.until > Date.now() ? rec.n : 0) + 1;
    fails.set(ip, { n, until: Date.now() + 15 * 60_000 });
    throw new ApiError("Wrong admin key.", 401);
  }
  fails.delete(ip);
}

export function GET(req: Request) {
  return respond(async () => {
    check(req);
    const url = new URL(req.url);
    const view = url.searchParams.get("view");
    if (view === "users") return { users: adminUsers(url.searchParams.get("q") ?? "") };
    if (view === "games") return adminGames();
    if (view === "transactions") return adminTransactions(url.searchParams.get("kind") ?? "");
    if (view === "fraud") return { flags: adminFraud() };
    let houseLamports: number | null = null;
    try { houseLamports = await chain.houseLamports(); } catch { houseLamports = null; }
    const o = ownerOverview();
    return { ...adminStats(), bans: listBans(), payouts: payoutIssues(), problems: o.payouts, chatMutes: o.mutes, chatBans: o.bans, pin: getChatPin(), houseLamports, houseAddress: chain.houseAddress(), rewards: getRewardSettings(), growth: growthAdmin(), forceWin: forceWinState() };
  });
}

export function POST(req: Request) {
  return respond(async () => {
    check(req);
    const body = await readJson(req);
    const action = String(body.action ?? "");
    if (action === "maintenance") {
      setMaintenance(Boolean(body.on));
      return { ok: true, maintenance: isMaintenance() };
    }
    if (action === "force-win") {
      const pid = who(body.pid);
      return { ok: true, pid: setForcedWinner(pid) };
    }
    if (action === "ban") {
      const pid = who(body.pid);
      if (!pid) throw new ApiError("Enter a username.");
      banUser(pid, String(body.reason ?? ""));
      return { ok: true };
    }
    if (action === "unban") {
      unbanUser(who(body.pid));
      return { ok: true };
    }
    if (action === "chat-mute") { muteChat(who(body.pid), Number(body.minutes), String(body.reason ?? "")); return { ok: true }; }
    if (action === "chat-unmute") { unmuteChat(who(body.pid)); return { ok: true }; }
    if (action === "chat-ban") { banChat(who(body.pid), String(body.reason ?? "")); return { ok: true }; }
    if (action === "chat-unban") { unbanChat(who(body.pid)); return { ok: true }; }
    if (action === "chat-unpin") { unpinChat(); return { ok: true }; }
    if (action === "rewards") {
      return { ok: true, rewards: setRewardSettings({ prizes: body.prizes, days: body.days, startAt: body.startAt }) };
    }
    if (action === "rewards-restart") {
      return { ok: true, rewards: setRewardSettings({ startAt: Date.now() }) };
    }
    if (action === "growth") {
      setGrowthSettings({ levels: body.levels, rakebackEnabled: body.rakebackEnabled, affiliateEnabled: body.affiliateEnabled, affiliateBps: body.affiliateBps });
      return { ok: true };
    }
    if (action === "set-level") {
      setLevelGrant(who(body.pid), body.level);
      return { ok: true };
    }
    if (action === "set-referrer") {
      setReferrer(who(body.pid), body.ref ? who(body.ref) : "");
      return { ok: true };
    }
    if (action === "retry-payout") {
      const roundId = Number(body.roundId);
      if (!Number.isInteger(roundId)) throw new ApiError("Missing round.");
      await retryPayout(roundId);
      return { ok: true };
    }
    throw new ApiError("Unknown action.");
  });
}

import { timingSafeEqual } from "node:crypto";
import { chain } from "@/lib/server/chain";
import { ApiError } from "@/lib/server/config";
import { adminStats, forceWinState, setForcedWinner, banChat, banUser, getChatPin, isMaintenance, listBans, muteChat, payoutIssues, retryPayout, setMaintenance, unbanChat, unbanUser, unmuteChat, unpinChat } from "@/lib/server/engine";
import { ownerOverview } from "@/lib/server/owner";
import { readJson, respond } from "@/lib/server/http";
import { growthAdmin, setGrowthSettings, setLevelGrant, setReferrer } from "@/lib/server/growth";
import { getRewardSettings, setRewardSettings } from "@/lib/server/rewards";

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
      const pid = String(body.pid ?? "").trim();
      return { ok: true, pid: setForcedWinner(pid) };
    }
    if (action === "ban") {
      const pid = String(body.pid ?? "").trim();
      if (!pid) throw new ApiError("Missing pid.");
      banUser(pid, String(body.reason ?? ""));
      return { ok: true };
    }
    if (action === "unban") {
      unbanUser(String(body.pid ?? "").trim());
      return { ok: true };
    }
    if (action === "chat-mute") { muteChat(String(body.pid ?? ""), Number(body.minutes), String(body.reason ?? "")); return { ok: true }; }
    if (action === "chat-unmute") { unmuteChat(String(body.pid ?? "")); return { ok: true }; }
    if (action === "chat-ban") { banChat(String(body.pid ?? ""), String(body.reason ?? "")); return { ok: true }; }
    if (action === "chat-unban") { unbanChat(String(body.pid ?? "")); return { ok: true }; }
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
      setLevelGrant(String(body.pid ?? ""), body.level);
      return { ok: true };
    }
    if (action === "set-referrer") {
      setReferrer(String(body.pid ?? ""), String(body.ref ?? ""));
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

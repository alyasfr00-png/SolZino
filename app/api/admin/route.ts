import { timingSafeEqual } from "node:crypto";
import { chain } from "@/lib/server/chain";
import { ApiError } from "@/lib/server/config";
import { adminStats, banUser, isMaintenance, listBans, payoutIssues, retryPayout, setMaintenance, unbanUser } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";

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
    return { ...adminStats(), bans: listBans(), payouts: payoutIssues(), houseLamports, houseAddress: chain.houseAddress() };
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
    if (action === "retry-payout") {
      const roundId = Number(body.roundId);
      if (!Number.isInteger(roundId)) throw new ApiError("Missing round.");
      await retryPayout(roundId);
      return { ok: true };
    }
    throw new ApiError("Unknown action.");
  });
}

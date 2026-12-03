import { chain } from "@/lib/server/chain";
import { ApiError } from "@/lib/server/config";
import { adminStats, banUser, isMaintenance, listBans, payoutIssues, retryPayout, setMaintenance, unbanUser } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";

function check(req: Request) {
  const key = process.env.ADMIN_KEY;
  if (!key) throw new ApiError("Admin is not configured. Set ADMIN_KEY in .env.local.", 500);
  const got = req.headers.get("x-admin-key") ?? "";
  if (got !== key) throw new ApiError("Wrong admin key.", 401);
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

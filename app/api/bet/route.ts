import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { placeBet } from "@/lib/server/engine";
import { readJson, respond, toLamports } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`bet:${did}`, 10, 10_000)) throw new ApiError("Too many bets. Slow down.", 429);
    const body = await readJson(req);
    const sig = typeof body.sig === "string" ? body.sig : null;
    const noticeId = typeof body.noticeId === "number" && Number.isInteger(body.noticeId) ? body.noticeId : null;
    return placeBet(did, toLamports(body.sol), sig, noticeId);
  });
}

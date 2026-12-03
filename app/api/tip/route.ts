import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { sendTip } from "@/lib/server/engine";
import { readJson, respond, toLamports } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`tip:${did}`, 8, 10_000)) throw new ApiError("Too many tips. Slow down.", 429);
    const body = await readJson(req);
    const pid = typeof body.pid === "string" ? body.pid : "";
    const sig = typeof body.sig === "string" ? body.sig : "";
    return sendTip(did, pid, toLamports(body.sol), sig);
  });
}

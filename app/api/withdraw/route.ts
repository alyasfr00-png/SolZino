import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { withdraw } from "@/lib/server/engine";
import { readJson, respond, toLamports } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`withdraw:${did}`, 5, 60_000)) throw new ApiError("Too many withdrawals.", 429);
    const body = await readJson(req);
    return { balance: await withdraw(did, String(body.to ?? "").trim(), toLamports(body.sol)) };
  });
}

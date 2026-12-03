import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { devCredit } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`credit:${did}`, 3, 60_000)) throw new ApiError("Too many requests.", 429);
    return { balance: await devCredit(did) };
  });
}

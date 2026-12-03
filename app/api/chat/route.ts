import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { postChat } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`chat:${did}`, 8, 10_000)) throw new ApiError("Slow down.", 429);
    const body = await readJson(req);
    const text = typeof body.text === "string" ? body.text : "";
    const replyTo = typeof body.replyTo === "number" ? body.replyTo : null;
    return postChat(did, text, replyTo);
  });
}

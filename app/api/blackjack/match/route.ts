import { optionalDid, requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { act, view } from "@/lib/server/blackjack";
import { readJson, respond } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function GET(req: Request) {
  return respond(async () => {
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) throw new ApiError("Bad match id.");
    return view(await optionalDid(req), id);
  });
}

/** body: { id, move: "hit" | "stand" } */
export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`bjm:${did}`, 30, 10_000)) throw new ApiError("Too many moves. Slow down.", 429);
    const body = await readJson(req);
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) throw new ApiError("Bad match id.");
    if (body.move !== "hit" && body.move !== "stand") throw new ApiError("Move must be hit or stand.");
    return act(did, id, body.move);
  });
}

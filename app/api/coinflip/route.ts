import { optionalDid, requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { cancelMatch, createMatch, joinMatch, listMatches } from "@/lib/server/coinflip";
import { readJson, respond, toLamports } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function GET(req: Request) {
  return respond(async () => listMatches(await optionalDid(req)));
}

/** body: { action: "create" | "join" | "cancel", ... } */
export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    if (!rateLimit(`cf:${did}`, 12, 10_000)) throw new ApiError("Too many requests. Slow down.", 429);
    const body = await readJson(req);
    const sig = typeof body.sig === "string" && body.sig ? body.sig : null;
    const id = Number(body.id);
    const noticeId = Number.isSafeInteger(Number(body.noticeId)) && body.noticeId != null ? Number(body.noticeId) : null;
    switch (body.action) {
      case "create": return createMatch(did, toLamports(body.sol), body.side, body.clientSeed, sig, noticeId);
      case "join": return joinMatch(did, id, body.clientSeed, sig, noticeId);
      case "cancel": return cancelMatch(did, id);
      default: throw new ApiError("Unknown action.");
    }
  });
}

import { requireDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { banChat, deleteChat, muteChat, pinChat, postChat, requireOwner, unbanChat, unmuteChat, unpinChat } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    const body = await readJson(req);
    const action = typeof body.action === "string" ? body.action : "post";
    if (action !== "post") {
      requireOwner(did);
      const pid = String(body.pid ?? "");
      switch (action) {
        case "mute": muteChat(pid, Number(body.minutes), String(body.reason ?? "")); break;
        case "unmute": unmuteChat(pid); break;
        case "ban": banChat(pid, String(body.reason ?? "")); break;
        case "unban": unbanChat(pid); break;
        case "pin": pinChat(Number(body.id)); break;
        case "unpin": unpinChat(); break;
        case "delete": deleteChat(Number(body.id)); break;
        default: throw new ApiError("Unknown action.");
      }
      return { ok: true };
    }
    if (!rateLimit(`chat:${did}`, 8, 10_000)) throw new ApiError("Slow down.", 429);
    const text = typeof body.text === "string" ? body.text : "";
    const replyTo = typeof body.replyTo === "number" ? body.replyTo : null;
    return postChat(did, text, replyTo);
  });
}

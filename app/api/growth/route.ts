import { requireDid } from "@/lib/server/auth";
import { ensureUser } from "@/lib/server/engine";
import { attachReferrer, claim, growthView } from "@/lib/server/growth";
import { readJson, respond } from "@/lib/server/http";

export function GET(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    ensureUser(did);
    return growthView(did);
  });
}

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    ensureUser(did);
    const body = await readJson(req);
    if (body.action === "attach") return attachReferrer(did, body.code);
    return claim(did, body.kind);
  });
}

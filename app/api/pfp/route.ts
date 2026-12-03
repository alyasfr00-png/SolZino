import { requireDid } from "@/lib/server/auth";
import { setPfp } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    const body = await readJson(req);
    const pfp = typeof body.pfp === "string" ? body.pfp : "";
    return { pfp: setPfp(did, pfp) };
  });
}

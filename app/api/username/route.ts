import { requireDid } from "@/lib/server/auth";
import { setUsername } from "@/lib/server/engine";
import { readJson, respond } from "@/lib/server/http";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    const body = await readJson(req);
    const name = typeof body.name === "string" ? body.name : "";
    return { name: setUsername(did, name) };
  });
}

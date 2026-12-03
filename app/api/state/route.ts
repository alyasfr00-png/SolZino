import { optionalDid } from "@/lib/server/auth";
import { snapshot } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function GET(req: Request) {
  return respond(async () => snapshot(await optionalDid(req)));
}

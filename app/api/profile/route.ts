import { optionalDid } from "@/lib/server/auth";
import { profile } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function GET(req: Request) {
  const pid = new URL(req.url).searchParams.get("pid") ?? "";
  return respond(async () => profile(pid, await optionalDid(req)));
}

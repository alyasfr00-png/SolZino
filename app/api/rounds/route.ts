import { requireDid } from "@/lib/server/auth";
import { recentProofs } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function GET(req: Request) {
  const limit = Number(new URL(req.url).searchParams.get("limit") ?? 20);
  return respond(async () => {
    await requireDid(req);
    return { rounds: recentProofs(Number.isFinite(limit) ? limit : 20) };
  });
}

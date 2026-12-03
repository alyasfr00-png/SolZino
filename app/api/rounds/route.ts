import { recentProofs } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function GET(req: Request) {
  const limit = Number(new URL(req.url).searchParams.get("limit") ?? 20);
  return respond(async () => ({ rounds: recentProofs(Number.isFinite(limit) ? limit : 20) }));
}

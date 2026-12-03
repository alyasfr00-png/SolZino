import { requireDid } from "@/lib/server/auth";
import { scanDeposits } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function POST(req: Request) {
  return respond(async () => ({ balance: await scanDeposits(await requireDid(req)) }));
}

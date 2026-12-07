import { requireDid } from "@/lib/server/auth";
import { requireOwner } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";
import { ownerOverview } from "@/lib/server/owner";

/** Owner-only: failed payouts and the chat mute and ban lists. */
export function GET(req: Request) {
  return respond(async () => {
    requireOwner(await requireDid(req));
    return ownerOverview();
  });
}

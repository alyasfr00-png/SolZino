import { requireDid } from "@/lib/server/auth";
import { respond } from "@/lib/server/http";
import { rewardsView } from "@/lib/server/rewards";

export function GET(req: Request) {
  return respond(async () => {
    await requireDid(req);
    return rewardsView();
  });
}

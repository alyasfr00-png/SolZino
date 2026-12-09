import { respond } from "@/lib/server/http";
import { rewardsView } from "@/lib/server/rewards";

export function GET() {
  return respond(async () => rewardsView());
}

import { requireDid } from "@/lib/server/auth";
import { markNoticesSeen } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function POST(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    return markNoticesSeen(did);
  });
}

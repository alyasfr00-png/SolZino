import { requireDid } from "@/lib/server/auth";
import { listTransactions } from "@/lib/server/engine";
import { respond } from "@/lib/server/http";

export function GET(req: Request) {
  return respond(async () => {
    const did = await requireDid(req);
    return { items: listTransactions(did) };
  });
}

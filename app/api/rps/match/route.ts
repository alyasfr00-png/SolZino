import { optionalDid } from "@/lib/server/auth";
import { ApiError } from "@/lib/server/config";
import { respond } from "@/lib/server/http";
import { view } from "@/lib/server/rps";

export function GET(req: Request) {
  return respond(async () => {
    const id = Number(new URL(req.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) throw new ApiError("Bad game id.");
    return view(await optionalDid(req), id);
  });
}

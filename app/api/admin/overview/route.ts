import { getAdminOverview } from "@/lib/admin";
import { handle } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

export async function GET(request: Request) {
  return handle(() => {
    requireSuper(request);
    return getAdminOverview();
  });
}

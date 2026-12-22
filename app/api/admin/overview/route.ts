import { getAdminOverview } from "@/lib/admin";
import { handleRead } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

export async function GET(request: Request) {
  return handleRead(() => {
    requireSuper(request);
    return getAdminOverview();
  });
}

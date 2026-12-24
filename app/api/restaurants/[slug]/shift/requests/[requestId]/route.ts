import { handle } from "@/lib/api-handler";
import { requireStaff } from "@/lib/auth";
import { completeStaffCall } from "@/lib/staff-board";

/** A waiter handled a table's call. */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/shift/requests/[requestId]">) {
  const { slug, requestId } = await context.params;
  return handle(() => completeStaffCall(slug, requireStaff(request, slug).staffId, requestId));
}

import { handle, readJson } from "@/lib/api-handler";
import { requireStaff } from "@/lib/auth";
import { moveStaffOrder } from "@/lib/staff-board";

/** Body: status. The kitchen sets preparing and ready, a waiter sets served. */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/shift/orders/[number]">) {
  const { slug, number } = await context.params;
  return handle(async () => {
    const { staffId } = requireStaff(request, slug);
    const body = (await readJson(request)) as { status?: unknown };
    return moveStaffOrder(slug, staffId, Number(number), body.status);
  });
}

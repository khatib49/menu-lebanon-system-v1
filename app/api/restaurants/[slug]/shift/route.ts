import { handleRead } from "@/lib/api-handler";
import { requireStaff } from "@/lib/auth";
import { getStaffBoard } from "@/lib/staff-board";

/** The staff screen's data, limited to the signed-in person's role. Everything staff can do is under this address. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/shift">) {
  const { slug } = await context.params;
  return handleRead(() => getStaffBoard(slug, requireStaff(request, slug).staffId));
}

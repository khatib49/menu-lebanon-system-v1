import { handle } from "@/lib/api-handler";
import { requireStaff } from "@/lib/auth";
import { clearPaidTable } from "@/lib/staff-board";

/** A waiter clears a table whose bill is paid, for the next guests. */
export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/shift/tables/[table]">) {
  const { slug, table } = await context.params;
  return handle(() => clearPaidTable(slug, requireStaff(request, slug).staffId, Number(table)));
}

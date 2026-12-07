import { handle } from "@/lib/api-handler";
import { getTableWaiter } from "@/lib/growth";

/** Who serves this table (for "Served by" and tipping them). */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/waiter">) {
  const { slug, table } = await context.params;
  return handle(() => ({ waiter: getTableWaiter(slug, Number(table)) }));
}

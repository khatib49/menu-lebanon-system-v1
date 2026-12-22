import { handle, handleRead } from "@/lib/api-handler";
import { getPendingPayment, markPendingSent } from "@/lib/whish";

/** A guest checks whether the owner confirmed their Whish payment. */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill/pending/[id]">) {
  const { slug, table, id } = await context.params;
  return handleRead(() => ({ pending: getPendingPayment(slug, Number(table), id) }));
}

/** The guest says they sent the Whish transfer; the owner then confirms it. */
export async function POST(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill/pending/[id]">) {
  const { slug, table, id } = await context.params;
  return handle(() => markPendingSent(slug, Number(table), id));
}

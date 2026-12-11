import { handle } from "@/lib/api-handler";
import { markOrderWhishSent } from "@/lib/whish";

/** The guest says they sent the Whish transfer for their takeaway order; the owner then confirms it. */
export async function POST(_request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup/[orderId]/whish">) {
  const { slug, orderId } = await context.params;
  return handle(() => ({ order: markOrderWhishSent(slug, orderId) }));
}

import { handle } from "@/lib/api-handler";
import { markPickupArrived } from "@/lib/shop";

/** The guest is outside in their car; the owner's board shows it so someone brings the order out. */
export async function POST(_request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup/[orderId]/arrived">) {
  const { slug, orderId } = await context.params;
  return handle(() => ({ order: markPickupArrived(slug, orderId) }));
}

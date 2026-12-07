import { handle } from "@/lib/api-handler";
import { getPickupOrder } from "@/lib/shop";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup/[orderId]">) {
  const { slug, orderId } = await context.params;
  return handle(() => ({ order: getPickupOrder(slug, orderId) }));
}

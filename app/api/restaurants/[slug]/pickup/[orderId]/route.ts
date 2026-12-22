import { handleRead } from "@/lib/api-handler";
import { getPickupOrder } from "@/lib/shop";
import { getRestaurant } from "@/lib/store";
import { whishProvider } from "@/lib/whish";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup/[orderId]">) {
  const { slug, orderId } = await context.params;
  return handleRead(() => {
    const order = getPickupOrder(slug, orderId);
    const whish =
      order.payment?.method === "whish" && whishProvider.available(getRestaurant(slug))
        ? whishProvider.instructions(getRestaurant(slug), order.total, order.payment.reference)
        : undefined;
    return { order, whish };
  });
}

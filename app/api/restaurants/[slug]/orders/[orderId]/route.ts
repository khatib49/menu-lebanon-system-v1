import { handle } from "@/lib/api-handler";
import { updateOrderStatus } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/orders/[orderId]">) {
  const { slug, orderId } = await context.params;
  return handle(async () => {
    const body = (await request.json()) as { status?: OrderStatus };
    return updateOrderStatus(slug, orderId, body.status as OrderStatus);
  });
}

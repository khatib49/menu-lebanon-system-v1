import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { updateOrderStatus } from "@/lib/store";
import type { OrderStatus } from "@/lib/types";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/orders/[orderId]">) {
  const { slug, orderId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    const body = (await readJson(request)) as { status?: OrderStatus };
    return updateOrderStatus(slug, orderId, body.status as OrderStatus);
  });
}

import { handle } from "@/lib/api-handler";
import { placePickupOrder } from "@/lib/shop";

/** Order ahead and pick up. Body: name, phone, at?, lines. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup">) {
  const { slug } = await context.params;
  return handle(async () => ({ order: placePickupOrder(slug, await request.json()) }));
}

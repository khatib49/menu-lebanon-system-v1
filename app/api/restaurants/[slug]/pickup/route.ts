import { handle, readJson } from "@/lib/api-handler";
import { placePickupOrder } from "@/lib/shop";
import { getRestaurant } from "@/lib/store";
import { whishProvider } from "@/lib/whish";

/** Order ahead and pick up (takeaway). Body: name, phone, at?, lines, payWith ("cash" | "whish"), fromLink?. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/pickup">) {
  const { slug } = await context.params;
  return handle(async () => {
    const order = placePickupOrder(slug, await readJson(request));
    const whish = order.payment?.method === "whish" ? whishProvider.instructions(getRestaurant(slug), order.total, order.payment.reference) : undefined;
    return { order, whish };
  });
}

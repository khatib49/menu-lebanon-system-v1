import { handle } from "@/lib/api-handler";
import { addStockAlert } from "@/lib/shop";

/** "Tell me when it is back". Body: itemId, name, phone, locale. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/stock-alerts">) {
  const { slug } = await context.params;
  return handle(async () => {
    const alert = addStockAlert(slug, await request.json());
    return { alert: { id: alert.id, itemId: alert.itemId } };
  });
}

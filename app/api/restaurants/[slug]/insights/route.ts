import { handleRead } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { dishViews } from "@/lib/dish-views";
import { buildInsights, insightsPeriods } from "@/lib/insights";
import { getHistory, getStore, requireFeature, StoreError } from "@/lib/store";
import { isUnconfirmed } from "@/lib/whatsapp-order";

/** What sells, when, and what guests open but don't order. `?period=` 7, 30 (default) or 91 days. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/insights">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    requireFeature(slug, "ordering");
    const asked = Number(new URL(request.url).searchParams.get("period") ?? 30);
    const period = insightsPeriods.find((candidate) => candidate === asked);
    if (!period) {
      throw new StoreError("Choose 7, 30 or 91 days");
    }
    const { restaurant, orders } = getHistory(slug);
    const unconfirmedAt = getStore(slug).orders.filter((order) => isUnconfirmed(order) && order.status !== "cancelled").map((order) => order.createdAt);
    return buildInsights({ restaurant, orders, unconfirmedAt, views: dishViews(slug) }, period);
  });
}

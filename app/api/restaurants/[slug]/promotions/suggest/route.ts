import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { suggestPromotion } from "@/lib/growth";

/** A happy hour for the slowest hours, from the order history (worded by AI when available). */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/promotions/suggest">) {
  const { slug } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return suggestPromotion(slug);
  });
}

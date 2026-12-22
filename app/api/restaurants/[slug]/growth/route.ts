import { handleRead } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { getGrowth } from "@/lib/growth";

/** Promotions, gift cards, photo tests, stamp card, referrals and review stats. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/growth">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return getGrowth(slug);
  });
}

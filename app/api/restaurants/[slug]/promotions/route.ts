import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { addPromotion } from "@/lib/growth";

/** Body: name ({ ar, en }), percent, target, days, startHour, endHour, kind, active. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/promotions">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return addPromotion(slug, await readJson(request));
  });
}

import { handleRead, readJson } from "@/lib/api-handler";
import { getSession } from "@/lib/auth";
import { recordDishView } from "@/lib/dish-views";

/**
 * A guest opened a dish. Body: itemId. Someone signed in to a dashboard is looking at their own menu, so theirs
 * don't count. Doesn't wait for a save: views are saved together, later (lib/dish-views.ts).
 */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/views">) {
  const { slug } = await context.params;
  return handleRead(async () => {
    const body = await readJson(request);
    return getSession(request) ? { ok: true } : recordDishView(slug, body);
  });
}

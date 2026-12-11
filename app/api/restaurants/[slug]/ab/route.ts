import { handle, readJson } from "@/lib/api-handler";
import { recordAbEvent } from "@/lib/growth";

/** Photo A/B test events. Body: itemId, variant (a | b), event (view | order). */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/ab">) {
  const { slug } = await context.params;
  return handle(async () => recordAbEvent(slug, await readJson(request)));
}

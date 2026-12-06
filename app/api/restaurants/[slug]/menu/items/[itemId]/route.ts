import { handle } from "@/lib/api-handler";
import { updateMenuItem } from "@/lib/store";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items/[itemId]">) {
  const { slug, itemId } = await context.params;
  return handle(async () => updateMenuItem(slug, itemId, await request.json()));
}

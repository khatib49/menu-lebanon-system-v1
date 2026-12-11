import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { deleteItem, updateItem } from "@/lib/catalog";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items/[itemId]">) {
  const { slug, itemId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateItem(slug, itemId, await readJson(request));
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items/[itemId]">) {
  const { slug, itemId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return deleteItem(slug, itemId);
  });
}

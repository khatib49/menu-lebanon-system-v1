import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { deleteCategory, updateCategory } from "@/lib/catalog";

/** Body: name, tagline, banner (image URL or null) and/or position (0 = first). */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/categories/[categoryId]">) {
  const { slug, categoryId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateCategory(slug, categoryId, await readJson(request));
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/categories/[categoryId]">) {
  const { slug, categoryId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return deleteCategory(slug, categoryId);
  });
}

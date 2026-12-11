import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { addCategory } from "@/lib/catalog";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/categories">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return addCategory(slug, await readJson(request));
  });
}

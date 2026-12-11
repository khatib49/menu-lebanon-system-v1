import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { addItem } from "@/lib/catalog";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return addItem(slug, await readJson(request));
  });
}

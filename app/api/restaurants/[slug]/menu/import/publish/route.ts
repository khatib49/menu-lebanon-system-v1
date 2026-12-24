import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { publishImport } from "@/lib/menu-import";

/** Adds the ticked dishes to the live menu. Body: id and every category with its items, as last seen by the owner. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/import/publish">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return publishImport(slug, await readJson(request));
  });
}

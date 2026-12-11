import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { updateBrand } from "@/lib/catalog";

/** Body: logo, cover (image URLs or null), primary, accent, surface (#rrggbb), font. */
export async function PUT(request: Request, context: RouteContext<"/api/restaurants/[slug]/brand">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateBrand(slug, await readJson(request));
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { suggestBrand } from "@/lib/brand-ai";

/** AI design helper. Body: locale, logo (URL, defaults to the saved one), colors (#rrggbb picked from the logo). */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/brand/suggest">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return suggestBrand(slug, (await readJson(request)) as Record<string, unknown>);
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { updateSettings } from "@/lib/catalog";

/** Body: name, tagline, address (each { ar, en }), lbpRate, tableCount. */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/settings">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateSettings(slug, await readJson(request));
  });
}

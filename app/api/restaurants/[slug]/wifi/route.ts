import { handle, handleRead, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { getWifi, updateWifi } from "@/lib/wifi";

/** The owner's Wi-Fi settings, password included, and the numbers guests left. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/wifi">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return getWifi(slug);
  });
}

/** Body: enabled, network, password (empty for an open network). */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/wifi">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateWifi(slug, await readJson(request));
  });
}

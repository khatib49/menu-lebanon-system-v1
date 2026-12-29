import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { removeWifiGuest } from "@/lib/wifi";

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/wifi/guests/[guestId]">) {
  const { slug, guestId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return removeWifiGuest(slug, guestId);
  });
}

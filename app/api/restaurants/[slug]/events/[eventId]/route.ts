import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { deleteEvent, updateEvent } from "@/lib/bookings";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/events/[eventId]">) {
  const { slug, eventId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateEvent(slug, eventId, await readJson(request));
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/events/[eventId]">) {
  const { slug, eventId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return deleteEvent(slug, eventId);
  });
}

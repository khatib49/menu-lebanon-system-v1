import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { updateReservation } from "@/lib/bookings";

/** Body: status (confirmed, declined, seated, cancelled). */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/reservations/[reservationId]">) {
  const { slug, reservationId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    const body = (await readJson(request)) as { status?: unknown };
    return updateReservation(slug, reservationId, body.status);
  });
}

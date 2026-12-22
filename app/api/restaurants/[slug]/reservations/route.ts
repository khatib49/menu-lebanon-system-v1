import { handle, handleRead, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { createReservation, getBookings } from "@/lib/bookings";

/** The owner's bookings and events. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/reservations">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return getBookings(slug);
  });
}

/** A guest books a table or an event. Body: name, phone, people, at | eventId, note. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/reservations">) {
  const { slug } = await context.params;
  return handle(async () => ({ reservation: createReservation(slug, await readJson(request)) }));
}

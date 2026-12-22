import { handle, handleRead } from "@/lib/api-handler";
import { cancelReservation, getReservation } from "@/lib/bookings";

/** A guest checks their booking with its code. */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/bookings/[code]">) {
  const { slug, code } = await context.params;
  return handleRead(() => ({ reservation: getReservation(slug, code) }));
}

/** A guest cancels their booking. */
export async function DELETE(_request: Request, context: RouteContext<"/api/restaurants/[slug]/bookings/[code]">) {
  const { slug, code } = await context.params;
  return handle(() => ({ reservation: cancelReservation(slug, code) }));
}

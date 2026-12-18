import { handle, handleRead, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { addEvent, listEvents } from "@/lib/bookings";

/** Upcoming events (public). */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/events">) {
  const { slug } = await context.params;
  return handleRead(() => ({ events: listEvents(slug) }));
}

/** Body: title, description ({ ar, en }), startsAt, capacity, price, photo. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/events">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return addEvent(slug, await readJson(request));
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { updatePrescription } from "@/lib/shop";

/** Body: status (new, ready, done). */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/prescriptions/[requestId]">) {
  const { slug, requestId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    const body = (await readJson(request)) as { status?: unknown };
    return updatePrescription(slug, requestId, body.status);
  });
}

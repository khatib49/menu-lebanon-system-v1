import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { completeServiceRequest } from "@/lib/retention";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/requests/[requestId]">) {
  const { slug, requestId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return completeServiceRequest(slug, requestId);
  });
}

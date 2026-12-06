import { handle } from "@/lib/api-handler";
import { completeServiceRequest } from "@/lib/retention";

export async function PATCH(_request: Request, context: RouteContext<"/api/restaurants/[slug]/requests/[requestId]">) {
  const { slug, requestId } = await context.params;
  return handle(() => completeServiceRequest(slug, requestId));
}

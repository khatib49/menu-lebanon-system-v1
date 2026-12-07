import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { markMessageSent } from "@/lib/retention";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/messages/[messageId]">) {
  const { slug, messageId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return markMessageSent(slug, messageId);
  });
}

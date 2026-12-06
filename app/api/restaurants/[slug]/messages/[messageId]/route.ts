import { handle } from "@/lib/api-handler";
import { markMessageSent } from "@/lib/retention";

export async function PATCH(_request: Request, context: RouteContext<"/api/restaurants/[slug]/messages/[messageId]">) {
  const { slug, messageId } = await context.params;
  return handle(() => markMessageSent(slug, messageId));
}

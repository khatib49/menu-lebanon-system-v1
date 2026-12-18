import { handleRead } from "@/lib/api-handler";
import { getInvite } from "@/lib/retention";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/invites/[code]">) {
  const { slug, code } = await context.params;
  return handleRead(() => getInvite(slug, code));
}

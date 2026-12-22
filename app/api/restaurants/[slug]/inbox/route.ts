import { handleRead } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { getInbox } from "@/lib/shop";

/** Pick-up orders, prescriptions and back-in-stock requests. */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/inbox">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return getInbox(slug);
  });
}

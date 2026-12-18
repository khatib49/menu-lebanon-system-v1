import { handleRead } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { getCustomers } from "@/lib/retention";

export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/customers">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return getCustomers(slug);
  });
}

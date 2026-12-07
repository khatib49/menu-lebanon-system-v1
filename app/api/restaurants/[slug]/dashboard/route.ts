import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { getDashboard } from "@/lib/store";

export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/dashboard">) {
  const { slug } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return getDashboard(slug);
  });
}

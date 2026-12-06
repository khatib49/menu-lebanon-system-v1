import { handle } from "@/lib/api-handler";
import { getDashboard } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/dashboard">) {
  const { slug } = await context.params;
  return handle(() => getDashboard(slug));
}

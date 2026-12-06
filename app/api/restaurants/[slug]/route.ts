import { handle } from "@/lib/api-handler";
import { getRestaurant } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]">) {
  const { slug } = await context.params;
  return handle(() => getRestaurant(slug));
}

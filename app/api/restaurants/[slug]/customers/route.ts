import { handle } from "@/lib/api-handler";
import { getCustomers } from "@/lib/retention";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/customers">) {
  const { slug } = await context.params;
  return handle(() => getCustomers(slug));
}

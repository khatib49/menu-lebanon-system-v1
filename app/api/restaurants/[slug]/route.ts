import { handle } from "@/lib/api-handler";
import { publicEntity } from "@/lib/store";

/** The business as guests see it, with what its plan allows. */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]">) {
  const { slug } = await context.params;
  return handle(() => publicEntity(slug));
}

import { handleRead } from "@/lib/api-handler";
import { publicEntity } from "@/lib/store";
import { wifiIsOn } from "@/lib/wifi";

/** The business as guests see it, with what its plan allows. */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]">) {
  const { slug } = await context.params;
  return handleRead(() => ({ ...publicEntity(slug), wifi: wifiIsOn(slug) }));
}

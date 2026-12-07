import { handle } from "@/lib/api-handler";
import { getGiftCard } from "@/lib/growth";

/** Balance of a gift card. */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/gifts/[code]">) {
  const { slug, code } = await context.params;
  return handle(() => ({ gift: getGiftCard(slug, code) }));
}

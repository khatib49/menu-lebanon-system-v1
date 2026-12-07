import { handle } from "@/lib/api-handler";
import { sendTableCart } from "@/lib/table-cart";

/** Sends everything in the table cart to the kitchen. */
export async function POST(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/cart/send">) {
  const { slug, table } = await context.params;
  return handle(() => sendTableCart(slug, Number(table)));
}

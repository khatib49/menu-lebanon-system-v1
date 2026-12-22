import { handle, handleRead, readJson } from "@/lib/api-handler";
import { addToTableCart, getTableCart, removeFromTableCart } from "@/lib/table-cart";

/** The table's shared cart (group ordering). */
export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/cart">) {
  const { slug, table } = await context.params;
  return handleRead(() => getTableCart(slug, Number(table)));
}

/** Body: guestId, guestName, lines [{ itemId, quantity, optionIds, note }]. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/cart">) {
  const { slug, table } = await context.params;
  return handle(async () => addToTableCart(slug, Number(table), await readJson(request)));
}

/** Query: line, guest. */
export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/cart">) {
  const { slug, table } = await context.params;
  const params = new URL(request.url).searchParams;
  return handle(() => removeFromTableCart(slug, Number(table), params.get("line") ?? "", params.get("guest")));
}

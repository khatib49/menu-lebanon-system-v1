import { handle, readJson } from "@/lib/api-handler";
import { getRestaurant, payBill } from "@/lib/store";
import { whishProvider } from "@/lib/whish";

/** Pays all or part of the bill. A Whish payment to the business's own number waits for the owner's confirmation. */
export async function POST(
  request: Request,
  context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill/payments">,
) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const result = payBill(slug, Number(table), await readJson(request));
    return result.pending
      ? { ...result, whish: whishProvider.instructions(getRestaurant(slug), result.pending.total, result.pending.reference) }
      : result;
  });
}

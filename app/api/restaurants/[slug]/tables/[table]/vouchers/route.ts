import { handle, readJson } from "@/lib/api-handler";
import { redeemVoucher } from "@/lib/retention";

/** Applies a reward code to the table's bill. Used by guests and by staff. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/vouchers">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as { code?: unknown };
    return { bill: redeemVoucher(slug, Number(table), body.code) };
  });
}

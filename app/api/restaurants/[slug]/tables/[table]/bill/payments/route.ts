import { handle } from "@/lib/api-handler";
import { payBill } from "@/lib/store";

export async function POST(
  request: Request,
  context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill/payments">,
) {
  const { slug, table } = await context.params;
  return handle(async () => payBill(slug, Number(table), await request.json()));
}

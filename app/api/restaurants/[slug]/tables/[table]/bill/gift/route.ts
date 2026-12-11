import { handle, readJson } from "@/lib/api-handler";
import { applyGiftCard } from "@/lib/growth";

/** Uses a gift card on the bill. Body: code. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill/gift">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as { code?: unknown };
    return { bill: applyGiftCard(slug, Number(table), body.code) };
  });
}

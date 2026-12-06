import { handle } from "@/lib/api-handler";
import { addOrder } from "@/lib/store";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/orders">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const body = (await request.json()) as { lines?: unknown };
    return { bill: addOrder(slug, Number(table), Array.isArray(body.lines) ? body.lines : []) };
  });
}

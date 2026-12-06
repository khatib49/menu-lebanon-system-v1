import { handle } from "@/lib/api-handler";
import { clearTable, getBill } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill">) {
  const { slug, table } = await context.params;
  return handle(() => ({ bill: getBill(slug, Number(table)) }));
}

export async function DELETE(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill">) {
  const { slug, table } = await context.params;
  return handle(() => {
    clearTable(slug, Number(table));
    return { cleared: true };
  });
}

import { handle, handleRead } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { clearTable, getBill } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill">) {
  const { slug, table } = await context.params;
  return handleRead(() => ({ bill: getBill(slug, Number(table)) }));
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/bill">) {
  const { slug, table } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    clearTable(slug, Number(table));
    return { cleared: true };
  });
}

import { handle, handleRead, readJson } from "@/lib/api-handler";
import { addOrder, addWhatsappOrder, getTableOrders } from "@/lib/store";

export async function GET(_request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/orders">) {
  const { slug, table } = await context.params;
  return handleRead(() => ({ orders: getTableOrders(slug, Number(table)) }));
}

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/orders">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as { lines?: unknown; clientId?: unknown; via?: unknown };
    const clientId = typeof body.clientId === "string" && body.clientId.length <= 64 ? body.clientId : undefined;
    const place = body.via === "whatsapp" ? addWhatsappOrder : addOrder;
    return place(slug, Number(table), Array.isArray(body.lines) ? body.lines : [], clientId || undefined);
  });
}

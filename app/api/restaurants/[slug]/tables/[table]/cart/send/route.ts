import { handle, readJson } from "@/lib/api-handler";
import { sendTableCart, sendTableCartOnWhatsapp } from "@/lib/table-cart";

/** Sends the table cart to the kitchen, or with `via: "whatsapp"` records the lines the guest is sending on WhatsApp. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/cart/send">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    if (!request.headers.get("content-type")?.includes("json")) {
      return sendTableCart(slug, Number(table));
    }
    const body = (await readJson(request)) as { via?: unknown; clientId?: unknown; lineIds?: unknown };
    if (body.via !== "whatsapp") {
      return sendTableCart(slug, Number(table));
    }
    const clientId = typeof body.clientId === "string" && body.clientId.length <= 64 ? body.clientId : undefined;
    return sendTableCartOnWhatsapp(slug, Number(table), Array.isArray(body.lineIds) ? body.lineIds : [], clientId || undefined);
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { collectStamp } from "@/lib/growth";

/** Collects the stamp of a payment. Body: paymentId, phone, name?, locale. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/stamps">) {
  const { slug } = await context.params;
  return handle(async () => collectStamp(slug, await readJson(request)));
}

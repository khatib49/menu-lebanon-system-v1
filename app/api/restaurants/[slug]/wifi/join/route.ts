import { handle, readJson } from "@/lib/api-handler";
import { clientKey } from "@/lib/auth";
import { joinWifi } from "@/lib/wifi";

/** A guest leaves their number and gets the network and its password. Body: phone, table, offers, locale. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/wifi/join">) {
  const { slug } = await context.params;
  return handle(async () => joinWifi(slug, clientKey(request), await readJson(request)));
}

import { handle, readJson } from "@/lib/api-handler";
import { claimGameStamp } from "@/lib/games";

/** A game score won a stamp. Body: orderId, game, score, phone, name?, locale. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/games/stamp">) {
  const { slug } = await context.params;
  return handle(async () => claimGameStamp(slug, await readJson(request)));
}

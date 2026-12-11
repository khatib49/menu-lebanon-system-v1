import { handle, readJson } from "@/lib/api-handler";
import { buyGiftCard } from "@/lib/growth";

/** Buys a gift card (simulated payment). Body: amount, method, fromName, toName, toPhone, message. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/gifts">) {
  const { slug } = await context.params;
  return handle(async () => {
    // Simulates the time a payment provider takes to authorise.
    await new Promise((resolve) => setTimeout(resolve, 300));
    return buyGiftCard(slug, await readJson(request));
  });
}

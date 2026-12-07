import { handle } from "@/lib/api-handler";
import { discover } from "@/lib/discover";

/** Businesses with their hot offers and events. Query: type, q. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return handle(() => ({ entries: discover({ type: params.get("type") ?? undefined, q: params.get("q") ?? undefined }) }));
}

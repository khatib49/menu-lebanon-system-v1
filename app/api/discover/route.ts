import { handleRead } from "@/lib/api-handler";
import { discover } from "@/lib/discover";

/** Businesses with their hot offers and events. Query: type, q. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return handleRead(() => ({ entries: discover({ type: params.get("type") ?? undefined, q: params.get("q") ?? undefined }) }));
}

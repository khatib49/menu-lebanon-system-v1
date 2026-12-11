import { handle } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { decideWhish } from "@/lib/whish";

/** The owner checked their Whish app. Body: decision ("confirm" | "reject"). */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/whish/[id]">) {
  const { slug, id } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    const body = (await request.json()) as { decision?: unknown };
    return decideWhish(slug, id, body.decision);
  });
}

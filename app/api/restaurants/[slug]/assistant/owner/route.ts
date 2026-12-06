import { handle } from "@/lib/api-handler";
import { answerOwner } from "@/lib/assistant-service";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/assistant/owner">) {
  const { slug } = await context.params;
  return handle(async () => answerOwner(slug, (await request.json()) as Record<string, unknown>));
}

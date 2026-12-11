import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { answerOwner } from "@/lib/assistant-service";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/assistant/owner">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return answerOwner(slug, (await readJson(request)) as Record<string, unknown>);
  });
}

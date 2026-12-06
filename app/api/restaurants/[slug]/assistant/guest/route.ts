import { handle } from "@/lib/api-handler";
import { answerGuest } from "@/lib/assistant-service";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/assistant/guest">) {
  const { slug } = await context.params;
  return handle(async () => {
    const body = (await request.json()) as Record<string, unknown>;
    return answerGuest(slug, Number(body.table), body);
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { answerGuest } from "@/lib/assistant-service";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/assistant/guest">) {
  const { slug } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as Record<string, unknown>;
    return answerGuest(slug, Number(body.table), body);
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { joinRewards, type JoinInput } from "@/lib/retention";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/rewards/join">) {
  const { slug } = await context.params;
  return handle(async () => joinRewards(slug, (await readJson(request)) as JoinInput));
}

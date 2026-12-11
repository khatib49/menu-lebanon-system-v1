import { handle, readJson } from "@/lib/api-handler";
import { surpriseMe } from "@/lib/surprise";

/** "Surprise me": a full order for the group. Body: budget, people, avoid (allergens). */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/surprise">) {
  const { slug } = await context.params;
  return handle(async () => surpriseMe(slug, await readJson(request)));
}

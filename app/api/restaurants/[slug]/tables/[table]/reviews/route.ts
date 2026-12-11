import { handle, readJson } from "@/lib/api-handler";
import { addReview } from "@/lib/store";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/tables/[table]/reviews">) {
  const { slug, table } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as { rating?: number; comment?: string; staffRating?: number };
    return addReview(slug, Number(table), Number(body.rating), body.comment, body.staffRating);
  });
}

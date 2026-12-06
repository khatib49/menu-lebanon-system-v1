import { handle } from "@/lib/api-handler";
import { lookupVouchers } from "@/lib/retention";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/rewards/lookup">) {
  const { slug } = await context.params;
  return handle(async () => {
    const body = (await request.json()) as { codes?: unknown };
    return { vouchers: lookupVouchers(slug, body.codes) };
  });
}

import { handle, readJson } from "@/lib/api-handler";
import { lookupVouchers } from "@/lib/retention";

export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/rewards/lookup">) {
  const { slug } = await context.params;
  return handle(async () => {
    const body = (await readJson(request)) as { codes?: unknown };
    return { vouchers: lookupVouchers(slug, body.codes) };
  });
}

import { recordPayment } from "@/lib/admin";
import { handle, readJson } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

/** Records a subscription payment. Body: planId, cycle, amount (optional), note. */
export async function POST(request: Request, context: RouteContext<"/api/admin/entities/[slug]/payments">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireSuper(request);
    return recordPayment(slug, (await readJson(request)) as Record<string, unknown>);
  });
}

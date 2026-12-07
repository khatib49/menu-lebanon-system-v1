import { updatePlan } from "@/lib/admin";
import { handle } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

/** Body: monthlyPrice, yearlyPrice, maxTables, features. */
export async function PATCH(request: Request, context: RouteContext<"/api/admin/plans/[planId]">) {
  const { planId } = await context.params;
  return handle(async () => {
    requireSuper(request);
    return updatePlan(planId, (await request.json()) as Record<string, unknown>);
  });
}

import { updatePlan } from "@/lib/admin";
import { handle, readJson } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

/** Body: monthlyPrice, yearlyPrice, maxTables, features. */
export async function PATCH(request: Request, context: RouteContext<"/api/admin/plans/[planId]">) {
  const { planId } = await context.params;
  return handle(async () => {
    requireSuper(request);
    return updatePlan(planId, (await readJson(request)) as Record<string, unknown>);
  });
}

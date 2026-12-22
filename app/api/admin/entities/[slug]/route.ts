import { deleteEntity, getAdminEntity, updateEntity } from "@/lib/admin";
import { handle, handleRead, readJson } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

export async function GET(request: Request, context: RouteContext<"/api/admin/entities/[slug]">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireSuper(request);
    return getAdminEntity(slug);
  });
}

/** Body: { action: change_plan | extend_trial | cancel | suspend | resume | update_owner, ... } (see lib/admin.ts). */
export async function PATCH(request: Request, context: RouteContext<"/api/admin/entities/[slug]">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireSuper(request);
    return updateEntity(slug, (await readJson(request)) as Record<string, unknown>);
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/admin/entities/[slug]">) {
  const { slug } = await context.params;
  return handle(() => {
    requireSuper(request);
    return deleteEntity(slug);
  });
}

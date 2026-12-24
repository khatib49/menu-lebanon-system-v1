import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { deleteStaff, updateStaff } from "@/lib/growth";

/** Body: name, role, tables, active. */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff/[staffId]">) {
  const { slug, staffId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateStaff(slug, staffId, await readJson(request));
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff/[staffId]">) {
  const { slug, staffId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return deleteStaff(slug, staffId);
  });
}

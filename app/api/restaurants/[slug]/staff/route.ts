import { handle, handleRead, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { addStaff, getStaff } from "@/lib/growth";

export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff">) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return { staff: getStaff(slug) };
  });
}

/** Body: name, role (waiter or kitchen), tables. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return addStaff(slug, await readJson(request));
  });
}

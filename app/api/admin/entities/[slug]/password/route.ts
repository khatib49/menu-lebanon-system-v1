import { resetOwnerPassword } from "@/lib/admin";
import { handle } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

/** Gives the owner a new random password, returned once. */
export async function POST(request: Request, context: RouteContext<"/api/admin/entities/[slug]/password">) {
  const { slug } = await context.params;
  return handle(() => {
    requireSuper(request);
    return resetOwnerPassword(slug);
  });
}

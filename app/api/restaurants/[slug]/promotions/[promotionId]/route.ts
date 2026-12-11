import { handle, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { deletePromotion, updatePromotion } from "@/lib/growth";

export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/promotions/[promotionId]">) {
  const { slug, promotionId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updatePromotion(slug, promotionId, await readJson(request));
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/promotions/[promotionId]">) {
  const { slug, promotionId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return deletePromotion(slug, promotionId);
  });
}

import { errorResponse, readJson } from "@/lib/api-handler";
import { getStore } from "@/lib/store";
import { readLastOrder } from "@/lib/usual";
import { usualCookie, usualFromCookie } from "@/lib/usual-cookie";

/** This phone's last order here, from its cookie (see lib/usual-cookie.ts). */
export async function GET(request: Request, context: RouteContext<"/api/restaurants/[slug]/usual">) {
  const { slug } = await context.params;
  try {
    getStore(slug);
    return Response.json({ order: usualFromCookie(request) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Body: order (what the phone remembers), or null to forget it. Only sets the cookie; nothing is stored here. */
export async function PUT(request: Request, context: RouteContext<"/api/restaurants/[slug]/usual">) {
  const { slug } = await context.params;
  try {
    getStore(slug);
    const { order } = (await readJson(request)) as { order?: unknown };
    return Response.json({ ok: true }, { headers: { "Set-Cookie": usualCookie(request, slug, readLastOrder(order)) } });
  } catch (error) {
    return errorResponse(error);
  }
}

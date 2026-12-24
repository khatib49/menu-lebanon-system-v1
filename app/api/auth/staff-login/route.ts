import { errorResponse, readJson } from "@/lib/api-handler";
import { loginStaff } from "@/lib/auth";
import { saveAfterRequest } from "@/lib/persistence";

/** Waiter and kitchen sign-in. Body: slug, name, code. Sets the session cookie. */
export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as { slug?: unknown; name?: unknown; code?: unknown };
    const { slug, cookie } = loginStaff(request, body.slug, body.name, body.code);
    await saveAfterRequest();
    return Response.json({ slug }, { headers: { "Set-Cookie": cookie } });
  } catch (error) {
    return errorResponse(error);
  }
}

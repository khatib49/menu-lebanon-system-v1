import { errorResponse, readJson } from "@/lib/api-handler";
import { loginOwner } from "@/lib/auth";

/** Business owner sign-in. Body: email, password. Sets the session cookie. */
export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as { email?: unknown; password?: unknown };
    const { slug, cookie } = loginOwner(request, body.email, body.password);
    return Response.json({ slug }, { headers: { "Set-Cookie": cookie } });
  } catch (error) {
    return errorResponse(error);
  }
}

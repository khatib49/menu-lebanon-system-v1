import { errorResponse, readJson } from "@/lib/api-handler";
import { loginSuper } from "@/lib/auth";

/** Super admin sign-in. Body: password. */
export async function POST(request: Request) {
  try {
    const body = (await readJson(request)) as { password?: unknown };
    const { cookie } = loginSuper(request, body.password);
    return Response.json({ role: "super" }, { headers: { "Set-Cookie": cookie } });
  } catch (error) {
    return errorResponse(error);
  }
}

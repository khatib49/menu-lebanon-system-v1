import { errorResponse, readJson } from "@/lib/api-handler";
import { signupEntity } from "@/lib/admin";
import { limitSignups, sessionCookie } from "@/lib/auth";
import { saveAfterRequest } from "@/lib/persistence";

/**
 * Public sign-up: starts a 14-day Pro trial and signs the owner in.
 * Body: name, nameAr?, type, ownerName, email, phone?, password, referralCode?
 */
export async function POST(request: Request) {
  try {
    limitSignups(request);
    const { slug } = signupEntity((await readJson(request)) as Record<string, unknown>);
    return Response.json({ slug }, { headers: { "Set-Cookie": sessionCookie(request, { role: "owner", slug }) } });
  } catch (error) {
    return errorResponse(error);
  } finally {
    await saveAfterRequest();
  }
}

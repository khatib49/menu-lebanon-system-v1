import { handle, readJson } from "@/lib/api-handler";
import { forgetStaffAttempts, requireOwner } from "@/lib/auth";
import { issueStaffCode, updateStaffLogin } from "@/lib/staff-login";

/** Gives someone a login, or a new code. The answer holds the code: it is shown this one time. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff/[staffId]/login">) {
  const { slug, staffId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    const issued = issueStaffCode(slug, staffId);
    forgetStaffAttempts(slug, staffId);
    return issued;
  });
}

/** Body: enabled (switch the login on or off) or signOut: true (sign it out on every device). */
export async function PATCH(request: Request, context: RouteContext<"/api/restaurants/[slug]/staff/[staffId]/login">) {
  const { slug, staffId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return updateStaffLogin(slug, staffId, await readJson(request));
  });
}

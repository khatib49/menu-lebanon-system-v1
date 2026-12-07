import { getSession } from "@/lib/auth";

/** Who is signed in: { session: null | { role: "super" } | { role: "owner", slug } }. */
export async function GET(request: Request) {
  return Response.json({ session: getSession(request) });
}

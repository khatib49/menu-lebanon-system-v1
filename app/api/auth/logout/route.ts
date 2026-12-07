import { clearedCookie } from "@/lib/auth";

export async function POST(request: Request) {
  return Response.json({ signedOut: true }, { headers: { "Set-Cookie": clearedCookie(request) } });
}

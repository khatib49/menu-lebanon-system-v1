import { handleRead } from "@/lib/api-handler";
import { getPlatform } from "@/lib/store";

/** The subscription plans and what each includes (public pricing). */
export async function GET() {
  return handleRead(() => ({ plans: getPlatform().plans }));
}

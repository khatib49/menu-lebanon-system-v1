import { handle } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";
import { resetDemoVenues } from "@/lib/persistence";

/**
 * Super admin: puts the demo businesses (Beit Beirut, Soubra's and the samples) back to their starting data,
 * in memory and in the database. Real businesses that signed up are not touched.
 */
export async function POST(request: Request) {
  return handle(async () => {
    requireSuper(request);
    return resetDemoVenues();
  });
}

import { createEntity } from "@/lib/admin";
import { handle, readJson } from "@/lib/api-handler";
import { requireSuper } from "@/lib/auth";

/**
 * Adds a business. Body: type, nameEn, nameAr, slug (optional), ownerName, ownerEmail, ownerPhone,
 * planId, cycle, trialDays (0 = paid now), tableCount. Returns the owner's first password once.
 */
export async function POST(request: Request) {
  return handle(async () => {
    requireSuper(request);
    return createEntity((await readJson(request)) as Record<string, unknown>);
  });
}

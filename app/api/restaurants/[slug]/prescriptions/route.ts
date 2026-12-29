import { handle, readForm } from "@/lib/api-handler";
import { refuseInDemo } from "@/lib/demo";
import { saveMedia } from "@/lib/media";
import { addPrescription, checkPrescription } from "@/lib/shop";
import { StoreError } from "@/lib/store";

/** A guest sends a prescription photo. Form fields: file, name, phone, note. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/prescriptions">) {
  const { slug } = await context.params;
  return handle(async () => {
    refuseInDemo(slug, "Uploading");
    const form = await readForm(request);
    // Checks the pharmacy, name and phone before the photo is stored.
    const input = checkPrescription(slug, { name: form.get("name"), phone: form.get("phone"), note: form.get("note") });
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new StoreError("Add a photo of the prescription");
    }
    const saved = addPrescription(slug, input, await saveMedia("photo", file));
    return { request: { id: saved.id, status: saved.status } };
  });
}

import { handle, readForm } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { refuseInDemo } from "@/lib/demo";
import { saveMedia } from "@/lib/media";
import { StoreError } from "@/lib/store";

/** Uploads an image (logo, cover, category banner or item photo) and returns its URL. Form field: file. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/uploads">) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    refuseInDemo(slug, "Uploading");
    const file = (await readForm(request)).get("file");
    if (!(file instanceof File)) {
      throw new StoreError("Choose a file to upload");
    }
    return { url: await saveMedia("photo", file) };
  });
}

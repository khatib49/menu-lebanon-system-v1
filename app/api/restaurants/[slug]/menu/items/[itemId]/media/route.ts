import { handle, readForm } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { refuseInDemo } from "@/lib/demo";
import { saveMedia, type MediaKind } from "@/lib/media";
import { requireFeature, setItemMedia, StoreError } from "@/lib/store";

const kinds: MediaKind[] = ["photo", "glb", "usdz"];

function readKind(value: unknown): MediaKind {
  if (!kinds.includes(value as MediaKind)) {
    throw new StoreError("Unknown media type");
  }
  return value as MediaKind;
}

/** Uploads a dish photo, or its 3D scan (GLB for browsers and Android, USDZ for iPhone). Form fields: kind, file. */
export async function POST(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items/[itemId]/media">) {
  const { slug, itemId } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    refuseInDemo(slug, "Uploading");
    const form = await readForm(request);
    const kind = readKind(form.get("kind"));
    if (kind !== "photo") {
      requireFeature(slug, "menu_3d");
    }
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new StoreError("Choose a file to upload");
    }
    return setItemMedia(slug, itemId, kind, await saveMedia(kind, file));
  });
}

/** Removes a dish photo or 3D scan: DELETE …/media?kind=photo|glb|usdz */
export async function DELETE(request: Request, context: RouteContext<"/api/restaurants/[slug]/menu/items/[itemId]/media">) {
  const { slug, itemId } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return setItemMedia(slug, itemId, readKind(new URL(request.url).searchParams.get("kind")), undefined);
  });
}

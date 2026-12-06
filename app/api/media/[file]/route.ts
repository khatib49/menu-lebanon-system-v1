import { readMedia } from "@/lib/media";
import { StoreError } from "@/lib/store";

/** Serves uploaded dish photos and 3D scans. File names are random and never change, so they cache forever. */
export async function GET(_request: Request, context: RouteContext<"/api/media/[file]">) {
  const { file } = await context.params;
  try {
    const { bytes, type } = await readMedia(file);
    return new Response(bytes as BodyInit, {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch (error) {
    if (error instanceof StoreError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    throw error;
  }
}

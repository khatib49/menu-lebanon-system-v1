import { handle, handleRead, readForm, readJson } from "@/lib/api-handler";
import { requireOwner } from "@/lib/auth";
import { claudeConfigured } from "@/lib/claude";
import { refuseInDemo } from "@/lib/demo";
import { isDemoSlug } from "@/lib/demo-slug";
import { currentImport, discardImport, saveReview, startImport } from "@/lib/menu-import";
import { IMPORT_MAX_BYTES } from "@/lib/menu-import-rules";
import { StoreError } from "@/lib/store";

type Context = RouteContext<"/api/restaurants/[slug]/menu/import">;

/** `import`: reading, ready to review or failed; null when there is none. `available`: false while the AI has no key. */
export async function GET(request: Request, context: Context) {
  const { slug } = await context.params;
  return handleRead(() => {
    requireOwner(request, slug);
    return { import: currentImport(slug), available: claudeConfigured() && !isDemoSlug(slug) };
  });
}

/** Starts reading a menu. Form field: files (photos or PDFs, in page order). Answers at once; ask GET for the result. */
export async function POST(request: Request, context: Context) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    refuseInDemo(slug, "Menu import");
    // Refuse a huge upload before reading it into memory (1 MB spare for the form itself).
    if (Number(request.headers.get("content-length")) > IMPORT_MAX_BYTES + 1024 * 1024) {
      throw new StoreError(`The files together must be smaller than ${IMPORT_MAX_BYTES / 1024 / 1024} MB`, 413);
    }
    return { import: await startImport(slug, await readForm(request)) };
  });
}

/** Saves the owner's edits without publishing. Body: id and every category with its items. */
export async function PUT(request: Request, context: Context) {
  const { slug } = await context.params;
  return handle(async () => {
    requireOwner(request, slug);
    return { import: saveReview(slug, await readJson(request)) };
  });
}

/** Discards the import (and stops reading it). The menu is not touched. */
export async function DELETE(request: Request, context: Context) {
  const { slug } = await context.params;
  return handle(() => {
    requireOwner(request, slug);
    return discardImport(slug);
  });
}

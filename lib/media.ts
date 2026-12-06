import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { StoreError } from "./store";

/**
 * Uploaded dish photos and 3D scans. v1 keeps them on the server's disk; swap this file for object
 * storage (S3, R2, Cloudinary…) when deploying to more than one server.
 */
const mediaDir = path.join(process.cwd(), ".data", "media");

export type MediaKind = "photo" | "glb" | "usdz";

const limits: Record<MediaKind, number> = {
  photo: 8 * 1024 * 1024,
  glb: 40 * 1024 * 1024,
  usdz: 40 * 1024 * 1024,
};

export const mediaTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  glb: "model/gltf-binary",
  usdz: "model/vnd.usdz+zip",
};

/** Works out the file type from its first bytes, so a renamed file cannot pass as another type. */
function detectExtension(kind: MediaKind, bytes: Uint8Array): string | null {
  const ascii = (start: number, length: number) => String.fromCharCode(...bytes.slice(start, start + length));
  if (kind === "photo") {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return "jpg";
    }
    if (ascii(1, 3) === "PNG") {
      return "png";
    }
    if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
      return "webp";
    }
    return null;
  }
  if (kind === "glb") {
    return ascii(0, 4) === "glTF" ? "glb" : null;
  }
  return ascii(0, 2) === "PK" ? "usdz" : null;
}

/** Saves an upload and returns the URL it is served from. */
export async function saveMedia(kind: MediaKind, file: File): Promise<string> {
  if (file.size === 0 || file.size > limits[kind]) {
    throw new StoreError(`The file must be smaller than ${limits[kind] / 1024 / 1024} MB`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = detectExtension(kind, bytes);
  if (!extension) {
    throw new StoreError(kind === "photo" ? "Upload a JPG, PNG or WebP photo" : `Upload a .${kind} file`);
  }
  const name = `${crypto.randomUUID()}.${extension}`;
  await mkdir(mediaDir, { recursive: true });
  await writeFile(path.join(mediaDir, name), bytes);
  return `/api/media/${name}`;
}

export async function readMedia(name: string): Promise<{ bytes: Uint8Array; type: string }> {
  const match = /^[0-9a-f-]{36}\.(jpg|png|webp|glb|usdz)$/.exec(name);
  if (!match) {
    throw new StoreError("Not found", 404);
  }
  try {
    return { bytes: await readFile(path.join(mediaDir, name)), type: mediaTypes[match[1]] };
  } catch {
    throw new StoreError("Not found", 404);
  }
}

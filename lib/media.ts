import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { StoreError } from "./store";

/**
 * Uploaded dish photos, 3D scans, logos and prescriptions. With SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set they
 * go to a private Supabase Storage bucket (created by db/migrations/0001_init.sql) and survive restarts; otherwise
 * they are kept on the server's disk, which Render wipes on every restart.
 *
 * Either way the app links to them as /api/media/<name> and that route serves them, so the bucket stays private and
 * saved links keep working if the storage changes.
 */
const mediaDir = path.join(process.cwd(), ".data", "media");

type StorageConfig = { url: string; key: string; bucket: string };

function storageConfig(): StorageConfig | null {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  return { url, key, bucket: process.env.SUPABASE_MEDIA_BUCKET || "tawla-media" };
}

/**
 * New Supabase secret keys (sb_secret_…) go in the apikey header only, as Supabase asks; older service_role keys are
 * JWTs and also go in Authorization.
 */
function storageHeaders(config: StorageConfig): Record<string, string> {
  return config.key.startsWith("eyJ") ? { apikey: config.key, Authorization: `Bearer ${config.key}` } : { apikey: config.key };
}

const objectUrl = (config: StorageConfig, name: string) => `${config.url}/storage/v1/object/${config.bucket}/${name}`;

const globalForMedia = globalThis as unknown as { __tawlaMediaWarned?: boolean };

function warnIfDiskOnly(): void {
  if (process.env.DATABASE_URL && !globalForMedia.__tawlaMediaWarned) {
    globalForMedia.__tawlaMediaWarned = true;
    console.warn("[tawla] Uploads are saved on the server's disk and will be lost on restart: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  }
}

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
  const config = storageConfig();
  if (config) {
    const response = await fetch(objectUrl(config, name), {
      method: "POST",
      headers: { ...storageHeaders(config), "Content-Type": mediaTypes[extension], "x-upsert": "false", "Cache-Control": "max-age=31536000" },
      body: bytes,
    });
    if (!response.ok) {
      console.error(`[tawla] Upload to Supabase Storage failed: ${response.status} ${await response.text().catch(() => "")}`);
      throw new StoreError("The upload could not be saved. Try again in a moment.", 502);
    }
    return `/api/media/${name}`;
  }
  warnIfDiskOnly();
  await mkdir(mediaDir, { recursive: true });
  await writeFile(path.join(mediaDir, name), bytes);
  return `/api/media/${name}`;
}

const mediaName = (name: string): { extension: string } => {
  const match = /^[0-9a-f-]{36}\.(jpg|png|webp|glb|usdz)$/.exec(name);
  if (!match) {
    throw new StoreError("Not found", 404);
  }
  return { extension: match[1] };
};

/** Opens an upload for serving, without loading a large 3D file into memory. */
export async function openMedia(name: string): Promise<{ body: BodyInit; type: string }> {
  const { extension } = mediaName(name);
  const config = storageConfig();
  if (config) {
    const response = await fetch(objectUrl(config, name), { headers: storageHeaders(config) });
    if (!response.ok || !response.body) {
      throw new StoreError("Not found", 404);
    }
    return { body: response.body, type: mediaTypes[extension] };
  }
  const { bytes, type } = await readMedia(name);
  return { body: bytes as BodyInit, type };
}

/** Reads a whole upload, for example a logo for the brand assistant to look at. */
export async function readMedia(name: string): Promise<{ bytes: Uint8Array; type: string }> {
  const { extension } = mediaName(name);
  const config = storageConfig();
  if (config) {
    const response = await fetch(objectUrl(config, name), { headers: storageHeaders(config) });
    if (!response.ok) {
      throw new StoreError("Not found", 404);
    }
    return { bytes: new Uint8Array(await response.arrayBuffer()), type: mediaTypes[extension] };
  }
  try {
    return { bytes: await readFile(path.join(mediaDir, name)), type: mediaTypes[extension] };
  } catch {
    throw new StoreError("Not found", 404);
  }
}

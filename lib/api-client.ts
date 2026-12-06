export class ApiError extends Error {}

/** Small JSON fetch wrapper for the app's own API routes. */
export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError((data as { message?: string }).message ?? "Request failed");
  }
  return data as T;
}

/** Sends a file to the app's own API (multipart form). */
export async function upload<T>(path: string, form: FormData, method = "POST"): Promise<T> {
  const response = await fetch(path, { method, body: form, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError((data as { message?: string }).message ?? "Upload failed");
  }
  return data as T;
}

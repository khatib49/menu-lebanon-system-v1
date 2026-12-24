export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status of the failed request (503 when a service such as the AI assistant is not set up). */
    public status?: number,
  ) {
    super(message);
  }
}

/** Small JSON fetch wrapper for the app's own API routes. `keepalive`: finishes even if the guest leaves the page. */
export async function api<T>(path: string, init?: { method?: string; body?: unknown; keepalive?: boolean }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? "GET",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    keepalive: init?.keepalive,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError((data as { message?: string }).message ?? "Request failed", response.status);
  }
  return data as T;
}

/** Sends a file to the app's own API (multipart form). */
export async function upload<T>(path: string, form: FormData, method = "POST"): Promise<T> {
  const response = await fetch(path, { method, body: form, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError((data as { message?: string }).message ?? "Upload failed", response.status);
  }
  return data as T;
}

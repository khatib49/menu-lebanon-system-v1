import { StoreError } from "./store";

/** Turns store errors into JSON error responses; anything else is a real bug and is rethrown. */
export function errorResponse(error: unknown): Response {
  if (error instanceof StoreError) {
    return Response.json({ message: error.message }, { status: error.status });
  }
  if (error instanceof SyntaxError) {
    return Response.json({ message: "Invalid request body" }, { status: 400 });
  }
  throw error;
}

/** Runs a route handler body and returns its result as JSON. */
export async function handle(run: () => unknown | Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await run());
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * Reads a JSON request body. Only an object or an array is accepted, so a body such as `null`, `1` or `"x"`
 * answers 400 instead of crashing a handler that reads its fields.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson(request: Request): Promise<any> {
  const body: unknown = await request.json();
  if (typeof body !== "object" || body === null) {
    throw new StoreError("Invalid request body", 400);
  }
  return body;
}

/** Reads a multipart or URL-encoded form; any other body answers 400 instead of 500. */
export async function readForm(request: Request): Promise<FormData> {
  try {
    return await request.formData();
  } catch {
    throw new StoreError("Expected a form upload", 400);
  }
}

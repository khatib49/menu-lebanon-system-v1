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

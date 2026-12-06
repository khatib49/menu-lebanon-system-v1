import { StoreError } from "./store";

/** Runs a route handler body and turns store errors into JSON error responses. */
export async function handle(run: () => unknown | Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await run());
  } catch (error) {
    if (error instanceof StoreError) {
      return Response.json({ message: error.message }, { status: error.status });
    }
    if (error instanceof SyntaxError) {
      return Response.json({ message: "Invalid request body" }, { status: 400 });
    }
    throw error;
  }
}

/**
 * Runs once when the server starts, before it takes requests. With DATABASE_URL set, it loads the saved data
 * from Postgres (see lib/persistence.ts); the server does not start if the database cannot be reached, so it
 * never runs on fresh demo data by mistake.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.DATABASE_URL || process.env.NEXT_PHASE === "phase-production-build") {
    return;
  }
  const { startPersistence } = await import("./lib/persistence");
  await startPersistence();
}

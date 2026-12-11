/** Bad request bodies answer 400 with a message, never a server error. */
import { describe, test } from "node:test";
import { base, call, fails } from "./helpers.mjs";
import assert from "node:assert/strict";

const raw = (path, body, contentType = "application/json") =>
  fetch(path.startsWith("http") ? path : `${base}${path}`, { method: "POST", headers: { "Content-Type": contentType }, body });

describe("bad request bodies", () => {
  test("a JSON body that is not an object or array is refused", async () => {
    for (const body of [null, 7, "text", true]) {
      await fails("/tables/3/orders", { method: "POST", body, as: null });
      await fails("/settings", { method: "PATCH", body });
    }
  });

  test("sign-in with a null body is refused, not a crash", async () => {
    assert.equal((await raw("/api/auth/login", "null")).status, 400);
    assert.equal((await raw("/api/auth/admin-login", "null")).status, 400);
  });

  test("an upload sent as JSON is refused", async () => {
    const prescription = await raw("/api/restaurants/pharmacie-hamra/prescriptions", "{}");
    assert.equal(prescription.status, 400);
    const upload = await call("/uploads", { method: "POST", body: {} });
    assert.equal(upload.status, 400);
  });
});

/** Shared helpers of the API tests: a running server at BASE_URL and the demo owner's session. */
import assert from "node:assert/strict";

export const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const slug = "beit-beirut";
export const api = `${base}/api/restaurants/${slug}`;

export const demoPassword = process.env.DEMO_OWNER_PASSWORD ?? "demo1234";
export const superPassword = process.env.SUPER_ADMIN_PASSWORD;

/** Signs in and returns the session cookie ("name=value"). */
export async function signIn(path, body) {
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200, `sign in at ${path}`);
  const cookie = response.headers.get("set-cookie") ?? "";
  assert.match(cookie, /HttpOnly/);
  return cookie.split(";")[0];
}

export const ownerCookie = await signIn("/api/auth/login", { email: "owner@beitbeirut.demo", password: demoPassword });

/** `as`: whose session to send: the demo owner's (default), another cookie, or null for none. */
export async function call(path, { method = "GET", body, form, as = ownerCookie } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (as) {
    headers.Cookie = as;
  }
  const response = await fetch(path.startsWith("http") ? path : `${api}${path}`, {
    method,
    headers,
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await response.json() : await response.arrayBuffer();
  return { status: response.status, data, type };
}

export async function ok(path, options) {
  const result = await call(path, options);
  assert.equal(result.status, 200, `${options?.method ?? "GET"} ${path}: ${JSON.stringify(result.data)}`);
  return result.data;
}

export async function fails(path, options, status = 400) {
  const result = await call(path, options);
  assert.equal(result.status, status, `${options?.method ?? "GET"} ${path} should fail with ${status}`);
  assert.equal(typeof result.data.message, "string");
  return result.data.message;
}

/** Dishes with a required choice (portion) get its first option. */
export const portions = { "shish-taouk": ["regular"], "mixed-grill": ["regular"], kafta: ["regular"] };
export const order = (table, lines) =>
  ok(`/tables/${table}/orders`, {
    method: "POST",
    body: { lines: lines.map((line) => ({ optionIds: portions[line.itemId], ...line })) },
  });
export const clear = (table) => ok(`/tables/${table}/bill`, { method: "DELETE" });
export let phoneCounter = 0;
export const newPhone = () => `03 ${String(100000 + Date.now() % 800000 + phoneCounter++).slice(-6)}`;


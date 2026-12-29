/**
 * Checks that Tawla's data survives a restart when it saves to Postgres (lib/persistence.ts, DATABASE_URL).
 *
 * It starts and kills its own servers and EMPTIES the database it is given, so point it at a throwaway database,
 * never at Supabase production:
 *   npm run build
 *   TAWLA_TEST_DATABASE_URL=postgres://user:password@localhost:5432/tawla_test npm run test:persistence
 *
 * A small stand-in for Supabase Storage runs inside the test, so uploads are checked too.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import pg from "pg";

const databaseUrl = process.env.TAWLA_TEST_DATABASE_URL;
const port = Number(process.env.TEST_PORT ?? 3190);
const base = `http://localhost:${port}`;
const api = `${base}/api/restaurants/beit-beirut`;
const superPassword = "persistence-test-admin";
const storageKey = "sb_secret_persistence_test";

if (!databaseUrl) {
  console.log("Skipped: set TAWLA_TEST_DATABASE_URL to a throwaway Postgres database (it gets emptied).");
  process.exit(0);
}

/** Stand-in for Supabase Storage: keeps objects in memory and checks the service key. */
const objects = new Map();
const storage = createServer(async (request, response) => {
  const match = /^\/storage\/v1\/object\/tawla-media\/([\w.-]+)$/.exec(request.url ?? "");
  // A new-style secret key belongs in the apikey header, not in Authorization (it is not a JWT).
  const authorized = request.headers.apikey === storageKey && !request.headers.authorization;
  if (!match || !authorized) {
    response.writeHead(match ? 403 : 404).end();
    return;
  }
  if (request.method === "POST") {
    const chunks = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    objects.set(match[1], { bytes: Buffer.concat(chunks), type: request.headers["content-type"] });
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ Key: `tawla-media/${match[1]}` }));
    return;
  }
  const object = objects.get(match[1]);
  if (!object) {
    response.writeHead(400, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "not_found" }));
    return;
  }
  response.writeHead(200, { "Content-Type": object.type }).end(object.bytes);
});

let server;

async function startServer() {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      SUPER_ADMIN_PASSWORD: superPassword,
      SESSION_SECRET: "persistence-test-secret",
      SUPABASE_URL: `http://localhost:${storage.address().port}`,
      SUPABASE_SERVICE_ROLE_KEY: storageKey,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.on("data", (chunk) => (log += chunk));
  server.stderr.on("data", (chunk) => (log += chunk));
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      if ((await fetch(`${base}/api/plans`)).status === 200) {
        return log;
      }
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`server did not start:\n${log}`);
}

/** Kills the server without warning, like a crash: only what was saved before each answer survives. */
async function crashServer() {
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill("SIGKILL");
  await exited;
}

async function call(url, { method = "GET", body, form, cookie } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (cookie) {
    headers.Cookie = cookie;
  }
  const response = await fetch(url, { method, headers, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await response.json() : Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, `${method} ${url}: ${type.includes("json") ? JSON.stringify(data) : response.status}`);
  return { data, response };
}

async function signIn(path, body) {
  const { response } = await call(`${base}${path}`, { method: "POST", body });
  return response.headers.get("set-cookie").split(";")[0];
}

const owner = () => signIn("/api/auth/login", { email: "owner@beitbeirut.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" });

const png = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);

const db = new pg.Client({ connectionString: databaseUrl });

before(async () => {
  await new Promise((resolve) => storage.listen(0, resolve));
  await db.connect();
  await db.query("drop table if exists tawla_venues, tawla_platform, tawla_migrations");
});

after(async () => {
  server?.kill("SIGKILL");
  storage.close();
  await db.end();
});

describe("data saved in Postgres", () => {
  const saved = {};

  test("a first start on an empty database saves the demo businesses", async () => {
    const log = await startServer();
    assert.match(log, /Empty database: saving the demo businesses/);
    const { rows } = await db.query("select slug from tawla_venues order by slug");
    const slugs = rows.map((row) => row.slug);
    for (const slug of ["beit-beirut", "soubras", "najmeh-coffee"]) {
      assert.ok(slugs.includes(slug), `${slug} saved`);
    }
    const { rows: migrations } = await db.query("select name from tawla_migrations order by name");
    assert.deepEqual(migrations.map((row) => row.name), ["0001_init.sql", "0002_lock_migrations_table.sql"]);
  });

  test("orders, menu edits, uploads and sign-ups are saved before the answer", async () => {
    const cookie = await owner();
    const placed = await call(`${api}/tables/4/orders`, { method: "POST", body: { lines: [{ itemId: "hummus", quantity: 2 }] } });
    saved.orderId = placed.data.order.id;
    await call(`${api}/menu/items/jallab`, { method: "PATCH", body: { price: 4.25 }, cookie });

    const form = new FormData();
    form.set("kind", "photo");
    form.set("file", new Blob([png]), "jallab.png");
    const uploaded = await call(`${api}/menu/items/jallab/media`, { method: "POST", form, cookie });
    saved.photoUrl = uploaded.data.photo.url;
    assert.match(saved.photoUrl, /^\/api\/media\/[0-9a-f-]{36}\.png$/);
    assert.equal(objects.size, 1, "the photo went to Supabase Storage");

    saved.email = `persist${Date.now()}@cafe.demo`;
    const signup = await call(`${base}/api/signup`, {
      method: "POST",
      body: { name: "Cafe Saved", type: "cafe", ownerName: "Maya", email: saved.email, password: "long enough" },
    });
    saved.newSlug = signup.data.slug;

    const { data: member } = await call(`${api}/staff`, { method: "POST", body: { name: "Karim", role: "kitchen" }, cookie });
    saved.staffId = member.id;
    saved.staffLogin = (await call(`${api}/staff/${member.id}/login`, { method: "POST", cookie })).data;

    await call(`${api}/wifi`, { method: "PATCH", body: { enabled: true, network: "Beit Beirut Guests", password: "zaatar1234" }, cookie });
    await call(`${api}/wifi/join`, { method: "POST", body: { phone: "03 123 456", table: 4, offers: true } });

    await crashServer();
  });

  test("changes made by a read are saved within a few seconds", async () => {
    await startServer();
    const seeded = async () =>
      (await db.query("select (data ->> 'customersSeeded')::boolean as seeded from tawla_venues where slug = 'beit-beirut'")).rows[0].seeded;
    assert.equal(await seeded(), false);
    // The first look at the customers list makes the sample customers.
    await call(`${api}/customers`, { cookie: await owner() });
    for (let attempt = 0; attempt < 40 && !(await seeded()); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.equal(await seeded(), true);
    await crashServer();
  });

  test("after a crash and restart, everything is still there", async () => {
    const log = await startServer();
    assert.match(log, /Loaded \d+ businesses from the database/);

    const { data } = await call(`${api}/tables/4/orders`);
    assert.ok(data.orders.some((order) => order.id === saved.orderId), "the order survived");

    const restaurant = (await call(api)).data;
    const jallab = restaurant.items.find((item) => item.id === "jallab");
    assert.equal(jallab.price, 4.25);
    assert.equal(jallab.photo.url, saved.photoUrl);

    const photo = await call(`${base}${saved.photoUrl}`);
    assert.equal(photo.response.headers.get("content-type"), "image/png");
    assert.deepEqual(photo.data, png);

    await signIn("/api/auth/login", { email: saved.email, password: "long enough" });
    await call(`${base}/api/restaurants/${saved.newSlug}`);

    const wifi = (await call(`${api}/wifi`, { cookie: await owner() })).data;
    assert.deepEqual(wifi.settings, { enabled: true, network: "Beit Beirut Guests", password: "zaatar1234" });
    assert.deepEqual(wifi.guests.map(({ phone, offersAt }) => [phone, Boolean(offersAt)]), [["+9613123456", true]]);
  });

  test("a staff login survives, and staff saved before logins existed are waiters who can be given one", async () => {
    await crashServer();
    await db.query(`update tawla_venues set data = jsonb_set(data, '{staff,1}', $1::jsonb), version = version + 1 where slug = 'beit-beirut'`, [
      JSON.stringify({ id: "stf_old", name: "Hadi", tables: [2], active: true }),
    ]);
    await startServer();
    const signInStaff = ({ username, code }) => signIn("/api/auth/staff-login", { slug: "beit-beirut", name: username, code });
    const kitchen = await signInStaff(saved.staffLogin);
    assert.equal((await call(`${api}/shift`, { cookie: kitchen })).data.me.role, "kitchen");

    const cookie = await owner();
    const { staff } = (await call(`${api}/staff`, { cookie })).data;
    assert.deepEqual(staff.map(({ id, role, login }) => [id, role, Boolean(login)]), [[saved.staffId, "kitchen", true], ["stf_old", "waiter", false]]);
    const waiter = await signInStaff((await call(`${api}/staff/stf_old/login`, { method: "POST", cookie })).data);
    assert.deepEqual((await call(`${api}/shift`, { cookie: waiter })).data.floor.myTables, [2]);
  });

  test("a visitor's copy of the Soubra's demo is never saved, and its link starts over after a restart", async () => {
    const before = (await db.query("select slug, version from tawla_venues order by slug")).rows;
    const { data } = await call(`${base}/api/demo`, { method: "POST" });
    const copy = `${base}/api/restaurants/${data.slug}`;
    const sample = (await call(`${copy}/tables/5/orders`)).data.orders.length;
    await call(`${copy}/tables/5/orders`, { method: "POST", body: { lines: [{ itemId: "fries-box", quantity: 1 }] } });
    await call(`${copy}/customers`);
    // Longer than a change waits before it is saved.
    await new Promise((resolve) => setTimeout(resolve, 5000));
    assert.deepEqual((await db.query("select slug, version from tawla_venues order by slug")).rows, before);

    await crashServer();
    await startServer();
    assert.equal((await call(`${copy}/tables/5/orders`)).data.orders.length, sample);
    assert.equal((await db.query("select count(*)::int as saved from tawla_venues where slug like 'demo-%'")).rows[0].saved, 0);
  });

  test("a copy saved by another server is never overwritten: this server takes it", async () => {
    await db.query(
      `update tawla_venues set data = jsonb_set(data, '{entity,name,en}', '"Changed by another server"'), version = version + 1 where slug = 'beit-beirut'`,
    );
    const cookie = await owner();
    await call(`${api}/menu/items/jallab`, { method: "PATCH", body: { available: false }, cookie });
    assert.equal((await call(api)).data.name.en, "Changed by another server");
    const { rows } = await db.query("select data #>> '{entity,name,en}' as name from tawla_venues where slug = 'beit-beirut'");
    assert.equal(rows[0].name, "Changed by another server");
  });

  test("a menu import waiting for review survives a crash; one still being read is marked as interrupted", async () => {
    await crashServer();
    const item = { id: "imp_1", include: true, name: { ar: "عدس", en: "Lentil soup" }, description: { ar: "", en: "" }, descriptionWritten: false, emoji: "🍲", price: 4, printedPrice: "$4" };
    const current = { id: "import_1", status: "review", startedAt: new Date().toISOString(), categories: [{ id: "impcat_1", name: { ar: "شوربة", en: "Soup" }, items: [item] }] };
    const put = (slug, value) =>
      db.query("update tawla_venues set data = jsonb_set(data, '{menuImport}', $2::jsonb), version = version + 1 where slug = $1", [
        slug,
        JSON.stringify({ current: value, startedAt: [value.startedAt] }),
      ]);
    await put("beit-beirut", current);
    await put(saved.newSlug, { ...current, status: "reading", categories: [] });
    await startServer();

    const waiting = await call(`${api}/menu/import`, { cookie: await owner() });
    assert.deepEqual(waiting.data.import, current);
    const newOwner = await signIn("/api/auth/login", { email: saved.email, password: "long enough" });
    const stopped = await call(`${base}/api/restaurants/${saved.newSlug}/menu/import`, { cookie: newOwner });
    assert.deepEqual([stopped.data.import.status, stopped.data.import.error], ["failed", "interrupted"]);
  });

  test("the super admin can reset the demo businesses, and real sign-ups stay", async () => {
    const admin = await signIn("/api/auth/admin-login", { password: superPassword });
    const { data } = await call(`${base}/api/admin/reset-demo`, { method: "POST", cookie: admin });
    assert.ok(data.reset.includes("beit-beirut") && data.reset.includes("soubras"));
    assert.equal((await call(api)).data.name.en, "Beit Beirut");
    assert.equal((await call(`${api}/tables/4/orders`)).data.orders.length, 0);

    await crashServer();
    await startServer();
    assert.equal((await call(api)).data.name.en, "Beit Beirut");
    await signIn("/api/auth/login", { email: saved.email, password: "long enough" });
  });
});

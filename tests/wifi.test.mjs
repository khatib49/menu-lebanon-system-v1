/**
 * API tests of the guest Wi-Fi: the owner's settings, the number a guest leaves to get the password, and that the
 * password shows up nowhere else. Leaves the demo with its Wi-Fi off and no numbers.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { api, base, call, fails, ok, signIn, superPassword } from "./helpers.mjs";

const NETWORK = "Beit Beirut ضيوف";
const PASSWORD = "Zaatar & 7abak!";
const settings = (body) => ok("/wifi", { method: "PATCH", body });
const owner = () => ok("/wifi");
const venue = () => ok("", { as: null });
const join = (body, options) => ok("/wifi/join", { method: "POST", body: { table: 4, ...body }, as: null, ...options });
const joinFails = (body, status) => fails("/wifi/join", { method: "POST", body: { table: 4, ...body }, as: null }, status);
const clean = async () => {
  await settings({ enabled: false, network: "", password: "" });
  for (const guest of (await owner()).guests) {
    await ok(`/wifi/guests/${guest.id}`, { method: "DELETE" });
  }
};

before(clean);
after(clean);

describe("the owner's settings", () => {
  test("start off: guests see no button and get nothing", async () => {
    assert.equal((await venue()).wifi, false);
    assert.match(await joinFails({ phone: "03 123 456" }, 404), /Ask the staff/);
    assert.deepEqual((await owner()).guests, []);
  });

  test("need a network name, and a password routers accept", async () => {
    const refused = (body) => fails("/wifi", { method: "PATCH", body });
    assert.match(await refused({ enabled: true }), /network name/);
    assert.match(await refused({ enabled: true, network: "Tawla", password: "short" }), /8 to 63/);
    assert.match(await refused({ network: "x", password: "x".repeat(64) }), /8 to 63/);
    // 32 bytes, not 32 letters: Arabic letters take two each.
    await refused({ network: "ش".repeat(17) });
    await refused({ network: 5 });
    assert.deepEqual((await owner()).settings, { enabled: false, network: "", password: "" });
  });

  test("turn the button on, and a change to one field keeps the others", async () => {
    const { settings: saved } = await settings({ enabled: true, network: ` ${NETWORK} `, password: PASSWORD });
    assert.deepEqual(saved, { enabled: true, network: NETWORK, password: PASSWORD });
    assert.equal((await venue()).wifi, true);
    await settings({ enabled: false });
    assert.equal((await venue()).wifi, false);
    await joinFails({ phone: "03 123 456" }, 404);
    assert.deepEqual((await settings({ enabled: true })).settings, { enabled: true, network: NETWORK, password: PASSWORD });
  });

  test("are the owner's only: not a guest's, a waiter's or another owner's", async () => {
    const other = await signIn("/api/auth/login", { email: "owner@soubras.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" });
    const { id } = await ok("/staff", { method: "POST", body: { name: "Wifi Waiter", tables: [] } }).then((data) => (Array.isArray(data) ? data : (data.staff ?? [data])).find((member) => member.name === "Wifi Waiter"));
    try {
      const { username, code } = await ok(`/staff/${id}/login`, { method: "POST", body: {} });
      const waiter = await signIn("/api/auth/staff-login", { slug: "beit-beirut", name: username, code });
      for (const [as, status] of [[null, 401], [other, 403], [waiter, 403]]) {
        assert.equal((await call("/wifi", { as })).status, status);
        assert.equal((await call("/wifi", { method: "PATCH", body: { enabled: false }, as })).status, status);
        assert.equal((await call("/wifi/guests/x", { method: "DELETE", as })).status, status);
      }
    } finally {
      await ok(`/staff/${id}`, { method: "DELETE" });
    }
  });
});

describe("a guest's number", () => {
  test("gets the network and password, and lands on the owner's list", async () => {
    const access = await join({ phone: "03 111 222", locale: "ar" });
    assert.deepEqual(access, { kind: "password", network: NETWORK, password: PASSWORD });
    const [guest] = (await owner()).guests;
    assert.equal(guest.phone, "+9613111222");
    assert.equal(guest.table, 4);
    assert.equal(guest.visits, 1);
    assert.equal(guest.offersAt, undefined);
  });

  test("a wrong number or table gets nothing", async () => {
    const { length } = (await owner()).guests;
    for (const phone of [undefined, "", "12", "hello", 3111222, "+961 1"]) {
      assert.match(await joinFails({ phone }), /valid phone number/);
    }
    await joinFails({ phone: "03 111 222", table: 999 }, 404);
    await joinFails({ phone: "03 111 222", table: null }, 404);
    assert.equal((await owner()).guests.length, length);
  });

  test("typed another way is the same guest, and coming back within the visit counts once", async () => {
    await join({ phone: "+961 3 111 222", table: 6 });
    await join({ phone: "٠٣١١١٢٢٢" });
    const mine = (await owner()).guests.filter((guest) => guest.phone === "+9613111222");
    assert.equal(mine.length, 1);
    assert.equal(mine[0].visits, 1);
  });

  test("offers are a separate choice: only an explicit yes counts, and it stays", async () => {
    const entry = async () => (await owner()).guests.find((guest) => guest.phone === "+96170333444");
    await join({ phone: "70 333 444", offers: "yes" });
    assert.equal((await entry()).offersAt, undefined);
    await join({ phone: "70 333 444", offers: true });
    const { offersAt } = await entry();
    assert.ok(offersAt);
    await join({ phone: "70 333 444", offers: false });
    assert.equal((await entry()).offersAt, offersAt);
  });

  test("joins no rewards programme and queues no message", async () => {
    const before = await ok("/customers");
    await join({ phone: "70 555 666", offers: true });
    const now = await ok("/customers");
    assert.equal(now.customers.length, before.customers.length);
    assert.equal(now.messages.length, before.messages.length);
    assert.ok(!now.customers.some((customer) => customer.phone === "+96170555666"));
  });

  test("a rewards member is named to the owner, and the guest's answer gives nothing away", async () => {
    const [member] = (await ok("/customers")).customers;
    const answer = await join({ phone: member.phone });
    assert.deepEqual(Object.keys(answer).sort(), ["kind", "network", "password"]);
    assert.equal((await owner()).guests.find((guest) => guest.phone === member.phone).name, member.name);
  });

  test("can be taken off the list", async () => {
    const { id } = (await owner()).guests.find((guest) => guest.phone === "+96170555666");
    const { guests } = await ok(`/wifi/guests/${id}`, { method: "DELETE" });
    assert.ok(!guests.some((guest) => guest.id === id));
    await fails(`/wifi/guests/${id}`, { method: "DELETE" }, 404);
  });

  test("an open network needs no password", async () => {
    await settings({ password: "" });
    assert.deepEqual(await join({ phone: "03 111 222" }), { kind: "password", network: NETWORK, password: "" });
    await settings({ password: PASSWORD });
  });
});

describe("where the password must not be", () => {
  test("public data, guest pages, and what the owner's other screens load", async () => {
    const pages = [`${base}/beit-beirut`, `${base}/r/beit-beirut/t/4`, `${base}/r/beit-beirut/t/4/menu`, `${base}/login/beit-beirut`, api, `${api}/tables/4/requests`, `${api}/tables/4/bill`, `${base}/api/discover`];
    for (const url of pages) {
      const text = await (await fetch(url)).text();
      for (const secret of [PASSWORD, JSON.stringify(PASSWORD).slice(1, -1), "7abak", "+9613111222"]) {
        assert.ok(!text.includes(secret), `${url} holds ${secret}`);
      }
    }
    assert.ok(!JSON.stringify(await ok("/dashboard")).includes("7abak"));
    assert.ok(!JSON.stringify(await call("/wifi/join", { as: null })).includes("7abak"));
  });

  test("the super admin's lists", { skip: !superPassword }, async () => {
    const admin = await signIn("/api/auth/admin-login", { password: superPassword });
    for (const path of ["/api/admin/overview", "/api/admin/entities", "/api/admin/entities/beit-beirut"]) {
      const { data } = await call(`${base}${path}`, { as: admin });
      assert.ok(!JSON.stringify(data).includes("7abak"), path);
    }
  });
});

describe("limits", () => {
  test("a script can't fill the list from one address", async () => {
    const headers = { "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${Date.now() % 250}` };
    const statuses = [];
    for (let index = 0; index < 62; index++) {
      const phone = `76 ${String(100000 + index)}`;
      statuses.push((await fetch(`${api}/wifi/join`, { method: "POST", headers, body: JSON.stringify({ phone, table: 4 }) })).status);
    }
    assert.deepEqual([...new Set(statuses.slice(0, 60))], [200]);
    assert.deepEqual(statuses.slice(60), [429, 429]);
    // Others at the restaurant are not held up.
    await join({ phone: "03 777 888" });
  });
});

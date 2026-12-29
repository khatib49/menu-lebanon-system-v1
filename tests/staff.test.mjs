/**
 * Staff logins (lib/staff-login.ts, lib/staff-board.ts, lib/auth.ts): giving one, signing in, what waiters and the
 * kitchen see and do, everything they are refused, and logins that stop working at once.
 */
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, test } from "node:test";
import { api, base, call, clear, fails, newPhone, ok, order, ownerCookie, signIn } from "./helpers.mjs";

const PATCH = (body, as) => ({ method: "PATCH", body, as });
const staffSignIn = (login, slug = "beit-beirut") => signIn("/api/auth/staff-login", { slug, name: login.username, code: login.code });
const tryCode = (name, code, headers = {}) =>
  fetch(`${base}/api/auth/staff-login`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ slug: "beit-beirut", name, code }) });

/** Adds someone, gives them a login and signs them in. */
async function hire(name, role, tables = []) {
  const member = await ok("/staff", { method: "POST", body: { name, role, tables } });
  const login = await ok(`/staff/${member.id}/login`, { method: "POST" });
  return { ...member, ...login, cookie: await staffSignIn(login) };
}

let waiter;
let kitchen;
before(async () => {
  waiter = await hire("Karim Test", "waiter", [6, 7]);
  kitchen = await hire("مطبخ أحمد", "kitchen");
});
after(async () => {
  for (const { id } of [waiter, kitchen]) {
    await call(`/staff/${id}`, { method: "DELETE" });
  }
});

const board = (who) => ok("/shift", { as: who.cookie });

describe("giving a login and signing in", () => {
  test("a login is a short name and an 8-digit code, and the owner never gets the code or its hash again", async () => {
    assert.match(waiter.code, /^\d{8}$/);
    assert.equal(waiter.username, "karim");
    const { staff } = await ok("/staff");
    const listed = staff.find((member) => member.id === waiter.id);
    assert.deepEqual(Object.keys(listed.login).sort(), ["enabled", "lastSignInAt", "username"]);
    assert.ok(listed.login.lastSignInAt);
    assert.doesNotMatch(JSON.stringify(staff), /codeHash|sessionKey/);
  });

  test("two people with the same first name get different sign-in names", async () => {
    const second = await hire("Karim Other", "waiter");
    assert.equal(second.username, "karim2");
    await ok(`/staff/${second.id}`, { method: "DELETE" });
  });

  test("capitals, spaces, Arabic spelling and Arabic digits don't matter", async () => {
    assert.equal((await tryCode(" KARIM ", `${waiter.code.slice(0, 4)} ${waiter.code.slice(4)}`)).status, 200);
    const arabicDigits = kitchen.code.replace(/\d/g, (digit) => String.fromCharCode(0x0660 + Number(digit)));
    assert.equal(kitchen.username, "مطبخ");
    assert.equal((await tryCode("مطبخ", arabicDigits)).status, 200);
  });

  test("a wrong name, a wrong code and another business's link all get the same answer", async () => {
    const answers = [await tryCode("nobody", "12345678"), await tryCode("karim", "00000000"), await tryCode("karim", "")];
    assert.deepEqual(answers.map((answer) => answer.status), [401, 401, 401]);
    assert.equal(new Set(await Promise.all(answers.map(async (answer) => (await answer.json()).message))).size, 1);
    const elsewhere = await fetch(`${base}/api/auth/staff-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: "soubras", name: "karim", code: waiter.code }) });
    assert.equal(elsewhere.status, 401);
  });

  test("guessing codes locks the login, also from changing addresses, and a new code unlocks it", async () => {
    const target = await hire("Lockme", "waiter");
    const guess = (index) => tryCode("lockme", String(10000000 + index), { "X-Forwarded-For": `10.0.${index >> 8}.${index & 255}` });
    for (let index = 0; index < 30; index++) {
      assert.equal((await guess(index)).status, 401);
    }
    assert.equal((await guess(31)).status, 429);
    assert.equal((await tryCode("lockme", target.code)).status, 429, "even the right code waits");
    await board(target); // whoever is signed in keeps working
    const { code } = await ok(`/staff/${target.id}/login`, { method: "POST" });
    assert.equal((await tryCode("lockme", code)).status, 200);
    await ok(`/staff/${target.id}`, { method: "DELETE" });
  });

  test("5 wrong codes from one address lock it there", async () => {
    const target = await hire("Fivetries", "waiter");
    for (let index = 0; index < 5; index++) {
      assert.equal((await tryCode("fivetries", "00000000")).status, 401);
    }
    assert.equal((await tryCode("fivetries", target.code)).status, 429);
    assert.equal((await tryCode("fivetries", target.code, { "X-Forwarded-For": "10.9.9.9" })).status, 200);
    await ok(`/staff/${target.id}`, { method: "DELETE" });
  });

  test("a changed or made-up session is refused", async () => {
    const [name, value] = kitchen.cookie.split("=");
    const parts = value.split(".");
    const forged = [
      [...parts.slice(0, 2), waiter.id, ...parts.slice(3)], // someone else's id
      [parts[0], "soubras", ...parts.slice(2)], // another business
      [...parts.slice(0, 4), String(Date.now() + 1e12), parts[5]], // a longer session
      ["owner", parts[1], ...parts.slice(4)], // the owner
    ];
    for (const attempt of forged) {
      assert.equal((await call("/shift", { as: `${name}=${attempt.join(".")}` })).status, 401);
      assert.equal((await call("/dashboard", { as: `${name}=${attempt.join(".")}` })).status, 401);
    }
  });

  test("roles are checked, and only people on the list get a login", async () => {
    await fails("/staff", { method: "POST", body: { name: "Chef", role: "owner" } });
    await fails("/staff/stf_none/login", { method: "POST" }, 404);
    const plain = await ok("/staff", { method: "POST", body: { name: "Nologin" } });
    assert.equal(plain.role, "waiter");
    assert.equal(plain.login, null);
    await fails(`/staff/${plain.id}/login`, PATCH({ enabled: true }), 404);
    await ok(`/staff/${plain.id}`, { method: "DELETE" });
  });
});

describe("the kitchen", () => {
  test("sees orders without prices or customer details, takes them to ready, and nothing more", async () => {
    await clear(6);
    const placed = (await order(6, [{ itemId: "hummus", quantity: 2, note: "no garlic" }])).order;
    const phone = newPhone();
    const pickup = (await ok("/pickup", { method: "POST", body: { name: "Secret Customer", phone, lines: [{ itemId: "hummus", quantity: 1 }], payWith: "cash" }, as: null })).order;

    const seen = await board(kitchen);
    assert.deepEqual(Object.keys(seen).sort(), ["me", "orders", "place"]);
    const mine = seen.orders.find((entry) => entry.number === placed.number);
    assert.deepEqual(Object.keys(mine).sort(), ["createdAt", "lines", "number", "status", "table"]);
    assert.deepEqual(Object.keys(mine.lines[0]).sort(), ["modifiers", "name", "note", "quantity"]);
    assert.equal(mine.lines[0].note, "no garlic");
    const takeaway = seen.orders.find((entry) => entry.number === pickup.number);
    assert.equal(takeaway.takeaway.code, pickup.pickup.code);
    const text = JSON.stringify(seen);
    assert.doesNotMatch(text, /unitPrice|"total"|payment|phone|tips|lbpRate/i);
    assert.ok(!text.includes("Secret Customer") && !text.includes(phone.replace(/\D/g, "").slice(-6)));
    // The guest's pick-up page opens with the order's id and shows the phone number: staff don't get the id.
    assert.ok(!text.includes(pickup.id) && !text.includes(placed.id));

    const path = `/shift/orders/${placed.number}`;
    await fails(path, PATCH({ status: "cancelled" }, kitchen.cookie), 403);
    await fails(path, PATCH({ status: "served" }, kitchen.cookie), 403);
    const moved = await ok(path, PATCH({ status: "preparing" }, kitchen.cookie));
    assert.deepEqual(moved, { number: placed.number, status: "preparing" });
    await ok(path, PATCH({ status: "ready" }, kitchen.cookie));
    await fails(path, PATCH({ status: "served" }, kitchen.cookie), 403);
    // Handing over takeaway records the cash: the kitchen stops at ready, and a waiter doesn't see it at all.
    await ok(`/shift/orders/${pickup.number}`, PATCH({ status: "preparing" }, kitchen.cookie));
    await ok(`/shift/orders/${pickup.number}`, PATCH({ status: "ready" }, kitchen.cookie));
    await fails(`/shift/orders/${pickup.number}`, PATCH({ status: "served" }, kitchen.cookie), 403);
    assert.ok(!(await board(waiter)).orders.some((entry) => entry.number === pickup.number));
    await fails(`/shift/orders/${pickup.number}`, PATCH({ status: "served" }, waiter.cookie), 404);
    await ok(`/orders/${pickup.id}`, PATCH({ status: "served" }));
    await ok(`/orders/${placed.id}`, PATCH({ status: "served" }));
    await clear(6);
  });

  test("can't use the waiter's part", async () => {
    await fails("/shift/requests/any", PATCH(undefined, kitchen.cookie), 403);
    await fails("/shift/tables/3", { method: "DELETE", as: kitchen.cookie }, 403);
  });
});

describe("a waiter", () => {
  test("sees calls, ready orders and bills, serves, and clears a table only once it is paid", async () => {
    await clear(7);
    const placed = (await order(7, [{ itemId: "hummus", quantity: 1 }])).order;
    const request = await ok("/tables/7/requests", { method: "POST", body: { type: "waiter" }, as: null });
    const { floor, orders } = await board(waiter);
    assert.deepEqual(floor.myTables, [6, 7]);
    assert.ok(floor.calls.some((entry) => entry.id === request.id && entry.table === 7));
    assert.ok(orders.some((entry) => entry.number === placed.number));
    const { bill } = floor.tables.find((entry) => entry.table === 7);
    assert.equal(bill.remaining, placed.total);
    // Tips are on payments: the bill shows amounts only, and staff see no list of payments.
    assert.doesNotMatch(JSON.stringify(floor.tables), /"tip|"payments"|"method"/);

    await ok(`/shift/requests/${request.id}`, PATCH(undefined, waiter.cookie));
    assert.ok(!(await board(waiter)).floor.calls.some((entry) => entry.id === request.id));
    const path = `/shift/orders/${placed.number}`;
    for (const status of ["preparing", "ready", "cancelled"]) {
      await fails(path, PATCH({ status }, waiter.cookie), 403);
    }
    await fails(path, PATCH({ status: "served" }, waiter.cookie), 400); // not cooked yet
    await ok(`/orders/${placed.id}`, PATCH({ status: "preparing" }));
    await ok(`/orders/${placed.id}`, PATCH({ status: "ready" }));
    await ok(path, PATCH({ status: "served" }, waiter.cookie));

    await fails("/shift/tables/7", { method: "DELETE", as: waiter.cookie }, 403);
    await ok("/tables/7/bill/payments", { method: "POST", body: { splitMode: "full", method: "cash", tip: 1, cash: { usd: 50 } }, as: null });
    const paid = (await board(waiter)).floor;
    const [cash] = paid.tables.find((entry) => entry.table === 7).bill.cash;
    assert.equal(cash.total, placed.total + 1);
    assert.equal(cash.change, 50 - placed.total - 1);
    assert.equal(paid.tipsToday, floor.tipsToday + 1);
    await ok("/shift/tables/7", { method: "DELETE", as: waiter.cookie });
    assert.equal((await board(waiter)).floor.tables.find((entry) => entry.table === 7).bill, null);
  });

  test("a waiter sees only their own tips", async () => {
    const other = await hire("Othertips", "waiter", [9]);
    await clear(9);
    await order(9, [{ itemId: "hummus", quantity: 1 }]);
    await ok("/tables/9/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 2 }, as: null });
    const before = (await board(waiter)).floor.tipsToday;
    assert.equal((await board(other)).floor.tipsToday, 2);
    assert.equal((await board(waiter)).floor.tipsToday, before);
    await clear(9);
    await ok(`/staff/${other.id}`, { method: "DELETE" });
  });

  test("WhatsApp orders nobody confirmed stay with the owner", async () => {
    const { restaurant } = await ok("/dashboard");
    await ok("/settings", { method: "PATCH", body: { options: { whatsapp: restaurant.options.whatsapp ?? "+96170000001", whatsappOrders: true } } });
    const { order: sent } = await ok("/tables/6/orders", { method: "POST", body: { lines: [{ itemId: "hummus", quantity: 1 }], via: "whatsapp", clientId: crypto.randomUUID() }, as: null });
    for (const who of [waiter, kitchen]) {
      assert.ok(!(await board(who)).orders.some((entry) => entry.number === sent.number));
      await fails(`/shift/orders/${sent.number}`, PATCH({ status: "preparing" }, who.cookie), 404);
    }
    await ok(`/orders/${sent.id}`, PATCH({ status: "preparing" }));
    assert.ok((await board(kitchen)).orders.some((entry) => entry.number === sent.number));
    await ok(`/orders/${sent.id}`, PATCH({ status: "ready" }));
    await ok(`/orders/${sent.id}`, PATCH({ status: "served" }));
    await ok("/settings", { method: "PATCH", body: { options: { whatsapp: restaurant.options.whatsapp, whatsappOrders: false } } });
    await clear(6);
  });
});

describe("what staff are refused", () => {
  /** Every handler under app/api with its source, e.g. { path: "restaurants/[slug]/dashboard", method: "GET", body }. */
  const handlers = async () => {
    const root = fileURLToPath(new URL("../app/api/", import.meta.url));
    const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith("route.ts"));
    const found = [];
    for (const file of files) {
      const source = await readFile(join(root, file), "utf8");
      for (const part of source.split(/^export async function /m).slice(1)) {
        found.push({ path: file.replaceAll("\\", "/").replace(/\/route\.ts$/, ""), method: part.match(/^\w+/)[0], body: part });
      }
    }
    return found;
  };

  test("both roles get 403 from every owner and super admin route", async () => {
    const guarded = (await handlers()).filter(({ body }) => /require(Owner|Super)\(/.test(body));
    assert.ok(guarded.length >= 50, `found ${guarded.length}`);
    for (const { path, method } of guarded) {
      const url = `${base}/api/${path.replace("[slug]", "beit-beirut").replace(/\[\w+\]/g, "1")}`;
      for (const who of [waiter, kitchen]) {
        const { status } = await call(url, { method, as: who.cookie, body: method === "GET" ? undefined : {} });
        assert.equal(status, 403, `${method} ${path} as ${who.role}`);
      }
    }
  });

  test("a route without a sign-in check is one that guests are meant to use", async () => {
    // A new route fails here until it checks who is asking, or is added on purpose.
    const forGuests = `auth/admin-login POST, auth/login POST, auth/logout POST, auth/me GET, auth/staff-login POST, demo POST, discover GET, media/[file] GET,
      plans GET, signup POST, restaurants/[slug] GET, ab POST, assistant/guest POST, bookings/[code] GET, bookings/[code] DELETE, events GET,
      games/stamp POST, gifts/[code] GET, gifts POST, invites/[code] GET, pickup/[orderId]/arrived POST, pickup/[orderId] GET,
      pickup/[orderId]/whish POST, pickup POST, prescriptions POST, reservations POST, rewards/join POST, rewards/lookup POST, stamps POST,
      stock-alerts POST, surprise POST, tables/[table]/bill/gift POST, tables/[table]/bill/payments POST, tables/[table]/bill/pending/[id] GET,
      tables/[table]/bill/pending/[id] POST, tables/[table]/bill GET, tables/[table]/cart GET, tables/[table]/cart POST, tables/[table]/cart DELETE,
      tables/[table]/cart/send POST, tables/[table]/orders GET, tables/[table]/orders POST, tables/[table]/requests GET,
      tables/[table]/requests POST, tables/[table]/reviews POST, tables/[table]/vouchers POST, tables/[table]/waiter GET, usual GET, usual POST,
      usual PUT, usual DELETE, views POST, wifi/join POST`.split(",").map((entry) => entry.trim());
    const open = (await handlers())
      .filter(({ body }) => !/require(Owner|Super|Staff)\(/.test(body))
      .map(({ path, method }) => `${path.replace(/^restaurants\/\[slug\]\//, "")} ${method}`);
    assert.deepEqual(open.filter((entry) => !forGuests.includes(entry)), []);
  });

  test("staff can't reach another business, and the owner isn't staff", async () => {
    await fails(`${base}/api/restaurants/soubras/shift`, { as: waiter.cookie }, 403);
    await fails(`${base}/api/restaurants/soubras/dashboard`, { as: waiter.cookie }, 403);
    await fails("/shift", { as: ownerCookie }, 403);
    await fails("/shift", { as: null }, 401);
    const { session } = await ok(`${base}/api/auth/me`, { as: waiter.cookie });
    assert.deepEqual(session, { role: "staff", slug: "beit-beirut", staffId: waiter.id, staffRole: "waiter", name: "Karim Test" });
  });
});

describe("a login stops working at once", () => {
  const signedOut = async (cookie) => assert.equal((await call("/shift", { as: cookie })).status, 401);

  test("when it is switched off; switching it on again doesn't bring old sessions back", async () => {
    const person = await hire("Offswitch", "waiter");
    await ok(`/staff/${person.id}/login`, PATCH({ enabled: false }));
    await signedOut(person.cookie);
    assert.equal((await tryCode("offswitch", person.code)).status, 403);
    await ok(`/staff/${person.id}/login`, PATCH({ enabled: true }));
    await signedOut(person.cookie);
    await board({ cookie: await staffSignIn(person) });
    await ok(`/staff/${person.id}`, { method: "DELETE" });
  });

  test("with a new code, a sign-out everywhere, a changed role, and when the person is removed", async () => {
    const person = await hire("Leaver", "kitchen");
    const next = await ok(`/staff/${person.id}/login`, { method: "POST" });
    assert.equal(next.username, person.username);
    await signedOut(person.cookie);
    assert.equal((await tryCode("leaver", person.code)).status, 401, "the old code");

    let cookie = await staffSignIn(next);
    await ok(`/staff/${person.id}/login`, PATCH({ signOut: true }));
    await signedOut(cookie);

    cookie = await staffSignIn(next);
    await ok(`/staff/${person.id}`, PATCH({ role: "waiter" }));
    await signedOut(cookie);

    cookie = await staffSignIn(next);
    await ok(`/staff/${person.id}`, PATCH({ active: false })); // off shift: tips only
    await board({ cookie });
    await ok(`/staff/${person.id}`, { method: "DELETE" });
    await signedOut(cookie);
    assert.equal((await tryCode("leaver", next.code)).status, 401);
  });
});

test("the sign-in and staff pages open, and a wrong business link doesn't", async () => {
  for (const path of ["/login/beit-beirut", "/staff/beit-beirut"]) {
    const page = await fetch(`${base}${path}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /noindex/);
  }
  assert.match(await (await fetch(`${base}/login/no-such-place`)).text(), /could not be found/);
  assert.ok(api.endsWith("beit-beirut"));
});

/**
 * API tests of the full Soubra's demo (lib/demo.ts): each visitor's private copy, every side open in it without signing
 * in, and that this opens nothing of a real business, reaches nobody and keeps nothing.
 */
import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { base, call, demoPassword, ownerCookie, signIn, superPassword } from "./helpers.mjs";

const at = (slug, path = "") => `${base}/api/restaurants/${slug}${path}`;
const send = async (slug, path, options) => {
  const { status, data } = await call(at(slug, path), { as: null, ...options });
  assert.equal(status, 200, `${options?.method ?? "GET"} ${path}: ${JSON.stringify(data)}`);
  return data;
};
/** From an address of its own, so the limit on new copies is only met by its own test. */
const start = async (address = `10.0.0.${Math.floor(Math.random() * 250)}`) => {
  const response = await fetch(`${base}/api/demo`, { method: "POST", headers: { "X-Forwarded-For": address } });
  return { status: response.status, ...(await response.json()) };
};

let demo;
before(async () => {
  demo = (await start()).slug;
});

describe("a visitor's copy", () => {
  test("is Soubra's menu with every feature on, except the AI", async () => {
    const entity = await send(demo, "");
    assert.equal(entity.slug, demo);
    assert.equal(entity.name.en, "Soubra's");
    assert.equal(entity.wifi, true);
    assert.deepEqual(
      [...entity.access.features].sort(),
      ["custom_branding", "gift_cards", "menu_3d", "ordering", "payments", "pickup", "promotions", "reservations", "rewards", "table_service"],
    );
    assert.equal((await fetch(`${base}/${demo}`)).status, 200);
  });

  test("has something waiting on every side", async () => {
    const dashboard = await send(demo, "/dashboard");
    assert.ok(dashboard.stats.pendingBookings > 0 && dashboard.stats.whishToConfirm === 2 && dashboard.stats.pendingMessages > 0 && dashboard.stats.inbox > 0);
    const kitchen = await send(demo, "/shift?as=kitchen");
    assert.equal(kitchen.me.role, "kitchen");
    assert.ok(kitchen.orders.some((order) => order.status === "new") && !kitchen.floor);
    const { floor } = await send(demo, "/shift?as=waiter");
    assert.ok(floor.calls.length > 0);
    assert.ok(floor.tables.some(({ bill }) => bill?.cash.length));
    assert.equal(floor.tables[4].bill, null, "the tour's table starts empty");
    const insights = await send(demo, "/insights?period=30");
    assert.ok(insights.slow.dishes.length && insights.opened.dishes.length && insights.previous && insights.busiestHour !== null);
    const growth = await send(demo, "/growth");
    assert.ok(growth.promotions.length && growth.giftCards.length && growth.abTests.length && growth.stamps.members);
    assert.ok((await send(demo, "/customers")).customers.length >= 30);
    assert.ok((await send(demo, "/wifi")).guests.length);
  });

  test("a guest's order reaches the kitchen, the waiter and the bill", async () => {
    const { order } = await send(demo, "/tables/5/orders", { method: "POST", body: { lines: [{ itemId: "franchise", quantity: 1 }] } });
    const move = (role, status) => send(demo, `/shift/orders/${order.number}?as=${role}`, { method: "PATCH", body: { status } });
    await move("kitchen", "preparing");
    await move("kitchen", "ready");
    await move("waiter", "served");
    const refused = await call(at(demo, `/shift/orders/${order.number}?as=kitchen`), { method: "PATCH", body: { status: "served" }, as: null });
    assert.notEqual(refused.status, 200, "the kitchen still can't serve");
    assert.equal((await send(demo, "/tables/5/bill")).bill.summary.total, 9.5);
  });

  test("its codes work on a bill", async () => {
    const { bill } = await send(demo, "/tables/2/bill/gift", { method: "POST", body: { code: "GIFTDEMO25" } });
    assert.equal(bill.discounts[0].amount, 25);
    await send(demo, "/tables/2/vouchers", { method: "POST", body: { code: "WELCOME" } });
  });

  test("an opened dish shows on the insights page at once", async () => {
    const before = (await send(demo, "/insights?period=30")).opened.total;
    await send(demo, "/views", { method: "POST", body: { itemId: "franchise" } });
    assert.equal((await send(demo, "/insights?period=30")).opened.total, before + 1);
  });

  test("is apart from the next visitor's, and from Soubra's own page", async () => {
    const other = (await start()).slug;
    assert.notEqual(other, demo);
    await send(demo, "/menu/items/franchise", { method: "PATCH", body: { price: 99 } });
    const price = async (slug) => (await send(slug, "")).items.find((item) => item.id === "franchise").price;
    assert.equal(await price(demo), 99);
    assert.equal(await price(other), 9.5);
    assert.equal(await price("soubras"), 9.5);
    const orders = async (slug) => (await send(slug, "/shift?as=kitchen")).orders.length;
    const count = await orders(other);
    await send(demo, "/tables/3/orders", { method: "POST", body: { lines: [{ itemId: "water", quantity: 1 }] } });
    assert.equal(await orders(other), count);
  });
});

describe("the demo opens nothing else", () => {
  test("a made-up link name is no business", async () => {
    const forged = `${demo.slice(0, -4)}${demo.endsWith("0000") ? "1111" : "0000"}`;
    for (const slug of [forged, "demo-soubras-", "demo-soubras-0123456789abcdef01", "demo"]) {
      for (const path of ["", "/dashboard", "/shift?as=waiter"]) {
        const { status } = await call(at(slug, path), { as: null });
        assert.ok([401, 404].includes(status), `${slug}${path}: ${status}`);
      }
    }
  });

  test("real businesses still ask to sign in, whatever is added to the address", async () => {
    for (const slug of ["soubras", "beit-beirut"]) {
      for (const path of ["/dashboard", "/dashboard?as=owner", "/shift?as=waiter", "/shift?as=kitchen", "/staff", "/wifi", "/customers"]) {
        assert.equal((await call(at(slug, path), { as: null })).status, 401, `${slug}${path}`);
      }
    }
  });

  test("opening a copy signs nobody in or out", async () => {
    const response = await fetch(at(demo, "/dashboard"), { headers: { Cookie: ownerCookie } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.equal((await call(at("soubras", "/dashboard"), { as: ownerCookie })).status, 403);
  });

  test("copies are on no list, and nobody can take a name like theirs", async () => {
    const { data } = await call(`${base}/api/discover`, { as: null });
    assert.ok(!JSON.stringify(data).includes("demo-soubras"));
    const admin = await signIn("/api/auth/admin-login", { password: superPassword });
    const overview = await call(`${base}/api/admin/overview`, { as: admin });
    assert.ok(!JSON.stringify(overview.data).includes("demo-soubras"));
    for (const slug of ["demo", "demo-soubras-copy"]) {
      const { status, data: answer } = await call(`${base}/api/admin/entities`, {
        method: "POST",
        as: admin,
        body: { type: "cafe", nameEn: "Demo Cafe", slug, ownerName: "Nobody", ownerEmail: "nobody@example.com", planId: "pro" },
      });
      assert.equal(status, 400);
      assert.match(answer.message, /taken/);
    }
  });
});

describe("the demo reaches nobody and keeps nothing", () => {
  test("its phone numbers are the ones set aside for fiction", async () => {
    const everything = await Promise.all(["", "/dashboard", "/customers", "/reservations", "/inbox", "/growth", "/wifi"].map((path) => send(demo, path)));
    const numbers = JSON.stringify(everything).match(/\+\d{8,15}/g);
    assert.ok(numbers.length > 40);
    for (const number of numbers) {
      assert.match(number, /^\+120255501\d\d$/);
    }
  });

  test("what isn't Soubra's own says it is a sample", async () => {
    const { reviews } = await send(demo, "/dashboard");
    const comments = reviews.filter((review) => review.comment);
    assert.ok(comments.length > 0);
    assert.ok(comments.every((review) => /^(Sample comment|تعليق تجريبي)/.test(review.comment)));
    const { promotions } = await send(demo, "/growth");
    assert.ok(promotions.every((promotion) => /sample/i.test(promotion.name.en)));
  });

  test("uploads, prescriptions, the menu import and the AI are off", async () => {
    const form = () => {
      const data = new FormData();
      data.set("file", new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "x.png", { type: "image/png" }));
      data.set("kind", "photo");
      return data;
    };
    await send(demo, "/settings", { method: "PATCH", body: { options: { prescriptions: true } } });
    for (const path of ["/uploads", "/menu/items/franchise/media", "/menu/import", "/prescriptions"]) {
      const { status, data } = await call(at(demo, path), { method: "POST", form: form(), as: null });
      assert.equal(status, 403, path);
      assert.match(data.message, /demo/, path);
    }
    assert.equal((await send(demo, "/menu/import")).available, false);
    for (const path of ["/assistant/guest", "/assistant/owner"]) {
      assert.equal((await call(at(demo, path), { method: "POST", body: { messages: [{ role: "user", content: "hi" }] }, as: null })).status, 403, path);
    }
    assert.notEqual((await send(demo, "/brand/suggest", { method: "POST", body: { locale: "en", colors: ["#123456"] } })).source, "ai");
  });

  test("one address can start 30 copies an hour, and an old copy still opens after many new ones", async () => {
    // New addresses each run, so the suite can run twice against one server.
    const [address, other] = [2, 100].map((prefix) => `198.51.${prefix}.${Math.floor(Math.random() * 65536).toString(36)}`);
    for (let count = 0; count < 30; count++) {
      assert.equal((await start(address)).status, 200);
    }
    assert.equal((await start(address)).status, 429);
    const others = await Promise.all(Array.from({ length: 15 }, () => start(other)));
    assert.ok(others.every(({ status }) => status === 200));
    // Dropped to make room or not, its link works: it starts over when it was.
    assert.equal((await send(demo, "")).name.en, "Soubra's");
  });

  test("the live Soubra's page has none of the sample extras", async () => {
    const entity = await send("soubras", "");
    assert.equal(entity.options.whatsapp, undefined);
    assert.equal(entity.options.whish, undefined);
    assert.equal(entity.wifi, false);
    const cookie = await signIn("/api/auth/login", { email: "owner@soubras.demo", password: demoPassword });
    assert.deepEqual((await call(at("soubras", "/staff"), { as: cookie })).data.staff ?? [], []);
  });
});

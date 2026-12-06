/**
 * End-to-end tests of the HTTP API against a running server (state is in memory, so start a fresh one):
 *   npm run build && npm start   # in one terminal
 *   npm test                     # in another; BASE_URL defaults to http://localhost:3000
 * Uses tables 1, 2, 10, 11 and 12, which the demo data leaves empty.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

const base = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const slug = "beit-beirut";
const api = `${base}/api/restaurants/${slug}`;

async function call(path, { method = "GET", body, form } = {}) {
  const response = await fetch(path.startsWith("http") ? path : `${api}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await response.json() : await response.arrayBuffer();
  return { status: response.status, data, type };
}

async function ok(path, options) {
  const result = await call(path, options);
  assert.equal(result.status, 200, `${options?.method ?? "GET"} ${path}: ${JSON.stringify(result.data)}`);
  return result.data;
}

async function fails(path, options, status = 400) {
  const result = await call(path, options);
  assert.equal(result.status, status, `${options?.method ?? "GET"} ${path} should fail with ${status}`);
  assert.equal(typeof result.data.message, "string");
  return result.data.message;
}

/** Dishes with a required choice (portion) get its first option. */
const portions = { "shish-taouk": ["regular"], "mixed-grill": ["regular"], kafta: ["regular"] };
const order = (table, lines) =>
  ok(`/tables/${table}/orders`, {
    method: "POST",
    body: { lines: lines.map((line) => ({ optionIds: portions[line.itemId], ...line })) },
  });
const clear = (table) => ok(`/tables/${table}/bill`, { method: "DELETE" });
let phoneCounter = 0;
const newPhone = () => `03 ${String(100000 + Date.now() % 800000 + phoneCounter++).slice(-6)}`;

describe("restaurant and menu", () => {
  test("serves the restaurant with its menu, photos and 3D plates", async () => {
    const restaurant = await ok("");
    assert.equal(restaurant.slug, slug);
    assert.equal(restaurant.tableCount, 12);
    assert.ok(restaurant.lbpRate > 0);
    assert.ok(restaurant.items.length >= 20);
    const withPhoto = restaurant.items.filter((item) => item.photo?.url);
    assert.ok(withPhoto.length >= 20, "every sample dish but one has a photo");
    for (const item of withPhoto) {
      assert.ok(item.photo.credit?.license, `${item.id} photo is credited`);
    }
    const with3d = restaurant.items.filter((item) => item.model3d?.glb);
    assert.ok(with3d.length >= 8);
  });

  test("the photo and 3D files exist", async () => {
    const restaurant = await ok("");
    for (const item of restaurant.items) {
      for (const url of [item.photo?.url, item.model3d?.glb].filter(Boolean)) {
        const response = await fetch(`${base}${url}`, { method: "HEAD" });
        assert.equal(response.status, 200, url);
      }
    }
  });

  test("unknown restaurant is a 404", async () => {
    await fails(`${base}/api/restaurants/nope`, {}, 404);
  });

  test("an item can be marked unavailable, and then cannot be ordered", async () => {
    await ok("/menu/items/jallab", { method: "PATCH", body: { available: false } });
    assert.match(await fails("/tables/12/orders", { method: "POST", body: { lines: [{ itemId: "jallab", quantity: 1 }] } }), /not available/);
    const restaurant = await ok("/menu/items/jallab", { method: "PATCH", body: { available: true } });
    assert.equal(restaurant.items.find((item) => item.id === "jallab").available, true);
  });
});

describe("ordering and the kitchen", () => {
  test("rejects empty orders, unknown items and tables that do not exist", async () => {
    await fails("/tables/10/orders", { method: "POST", body: { lines: [] } });
    await fails("/tables/10/orders", { method: "POST", body: { lines: [{ itemId: "pizza", quantity: 1 }] } });
    await fails("/tables/99/orders", { method: "POST", body: { lines: [{ itemId: "hummus", quantity: 1 }] } }, 404);
    await fails("/tables/10/orders", { method: "POST", body: "{bad json" });
  });

  test("an order goes to the bill and moves new → preparing → ready → served", async () => {
    await clear(10);
    const { bill, order: placed } = await order(10, [
      { itemId: "hummus", quantity: 2 },
      { itemId: "shish-taouk", quantity: 1 },
    ]);
    assert.equal(placed.status, "new");
    assert.equal(bill.lines.length, 2);
    assert.equal(bill.summary.total, bill.summary.subtotal);
    const expected = bill.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    assert.equal(bill.summary.remaining, Math.round(expected * 100) / 100);

    const dashboard = await ok("/dashboard");
    assert.ok(dashboard.orders.some((candidate) => candidate.id === placed.id), "the kitchen sees the order");

    await fails(`/orders/${placed.id}`, { method: "PATCH", body: { status: "served" } });
    for (const status of ["preparing", "ready", "served"]) {
      assert.equal((await ok(`/orders/${placed.id}`, { method: "PATCH", body: { status } })).status, status);
    }
    const { orders } = await ok("/tables/10/orders");
    assert.equal(orders[0].status, "served");
  });

  test("cancelling a new order takes it off the bill", async () => {
    await clear(11);
    await order(11, [{ itemId: "fattoush", quantity: 1 }]);
    const { order: second } = await order(11, [{ itemId: "knefeh", quantity: 1 }]);
    await ok(`/orders/${second.id}`, { method: "PATCH", body: { status: "cancelled" } });
    const { bill } = await ok("/tables/11/bill");
    assert.deepEqual(bill.lines.map((line) => line.itemId), ["fattoush"]);
    await fails(`/orders/no-such-order`, { method: "PATCH", body: { status: "preparing" } }, 404);
  });
});

describe("paying", () => {
  test("split by items, then equal share, then the rest, with tips", async () => {
    await clear(10);
    const { bill } = await order(10, [
      { itemId: "kafta", quantity: 1 },
      { itemId: "lemonade", quantity: 2 },
    ]);
    const kafta = bill.lines.find((line) => line.itemId === "kafta");

    const byItems = await ok("/tables/10/bill/payments", {
      method: "POST",
      body: { splitMode: "items", method: "card", tip: 1, lines: [{ lineId: kafta.id, quantity: 1 }] },
    });
    assert.equal(byItems.payment.amount, kafta.unitPrice);
    assert.equal(byItems.payment.total, kafta.unitPrice + 1);
    await fails("/tables/10/bill/payments", {
      method: "POST",
      body: { splitMode: "items", method: "card", tip: 0, lines: [{ lineId: kafta.id, quantity: 1 }] },
    });

    const left = byItems.bill.summary.remaining;
    await fails("/tables/10/bill/payments", { method: "POST", body: { splitMode: "custom", method: "card", tip: 0, amount: left + 1 } });
    await fails("/tables/10/bill/payments", { method: "POST", body: { splitMode: "full", method: "cash", tip: 0 } });
    const half = await ok("/tables/10/bill/payments", {
      method: "POST",
      body: { splitMode: "equal", method: "apple_pay", tip: 0, amount: left / 2 },
    });
    assert.equal(half.bill.status, "open");

    const rest = await ok("/tables/10/bill/payments", { method: "POST", body: { splitMode: "full", method: "wallet", tip: 0.5 } });
    assert.equal(rest.bill.status, "paid");
    assert.equal(rest.bill.summary.remaining, 0);
    assert.equal(rest.bill.summary.tips, 1.5);
    await fails("/tables/10/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 0 } }, 404);

    const review = await ok("/tables/10/reviews", { method: "POST", body: { rating: 5, comment: "Great hummus" } });
    assert.equal(review.rating, 5);
    await fails("/tables/10/reviews", { method: "POST", body: { rating: 9 } });

    await clear(10);
    assert.equal((await ok("/tables/10/bill")).bill, null);
  });
});

describe("rewards", () => {
  test("joining gives a welcome code that works from the next visit", async () => {
    await fails("/rewards/join", { method: "POST", body: { name: "R", phone: newPhone(), marketingConsent: true } });
    await fails("/rewards/join", { method: "POST", body: { name: "Rami", phone: "123", marketingConsent: true } });
    await fails("/rewards/join", { method: "POST", body: { name: "Rami", phone: newPhone(), marketingConsent: false } });

    const phone = newPhone();
    const joined = await ok("/rewards/join", {
      method: "POST",
      body: { name: "Test Guest", phone, marketingConsent: true, locale: "en", table: 12 },
    });
    assert.equal(joined.status, "joined");
    assert.equal(joined.voucher.kind, "welcome");
    assert.ok(new Date(joined.voucher.validFrom) > new Date(), "the free appetizer starts on the next visit");
    const days = (new Date(joined.voucher.expiresAt) - new Date(joined.voucher.validFrom)) / 86_400_000;
    assert.ok(days >= 13 && days <= 15, `valid for 2 weeks, got ${days}`);

    // The same number again does not reveal codes to whoever typed it.
    const again = await ok("/rewards/join", { method: "POST", body: { name: "Someone", phone, marketingConsent: true } });
    assert.deepEqual(again, { status: "existing" });

    await clear(12);
    await order(12, [{ itemId: "hummus", quantity: 1 }]);
    assert.match(await fails("/tables/12/vouchers", { method: "POST", body: { code: joined.voucher.code } }), /next visit/);

    const { vouchers } = await ok("/rewards/lookup", { method: "POST", body: { codes: [joined.voucher.code] } });
    assert.equal(vouchers.length, 1);

    // Bring a friend: the invite link gives the friend 20% off right away.
    const invite = await ok(`/invites/${joined.inviteCode}`);
    assert.ok(invite);
    const friend = await ok("/rewards/join", {
      method: "POST",
      body: { name: "Friend Guest", phone: newPhone(), marketingConsent: true, inviteCode: joined.inviteCode, table: 12 },
    });
    assert.equal(friend.voucher.kind, "friend");
    const { bill } = await ok("/tables/12/vouchers", { method: "POST", body: { code: friend.voucher.code } });
    assert.equal(bill.summary.discount, Math.round(bill.summary.subtotal * 0.2 * 100) / 100);
    await clear(12);
  });

  test("demo codes: free appetizer, birthday dessert, 20% friend discount", async () => {
    await clear(2);
    await fails("/tables/2/vouchers", { method: "POST", body: { code: "HUMMUS" } }); // nothing ordered yet
    const { bill: ordered } = await order(2, [
      { itemId: "hummus", quantity: 1 },
      { itemId: "moutabal", quantity: 1 },
      { itemId: "mixed-grill", quantity: 1 },
    ]);
    assert.match(await fails("/tables/2/vouchers", { method: "POST", body: { code: "KNEFEH" } }), /dessert/);

    const free = await ok("/tables/2/vouchers", { method: "POST", body: { code: "hummus" } });
    const priciestMezze = Math.max(...ordered.lines.filter((line) => ["hummus", "moutabal"].includes(line.itemId)).map((line) => line.unitPrice));
    assert.equal(free.bill.summary.discount, priciestMezze, "the priciest appetizer is free");
    await fails("/tables/2/vouchers", { method: "POST", body: { code: "HUMMUS" } }); // used

    await order(2, [{ itemId: "knefeh", quantity: 1 }]);
    const birthday = await ok("/tables/2/vouchers", { method: "POST", body: { code: "KNEFEH" } });
    const friend = await ok("/tables/2/vouchers", { method: "POST", body: { code: "FRIEND" } });
    const free2 = birthday.bill.summary.discount;
    const subtotal = friend.bill.summary.subtotal;
    assert.equal(friend.bill.summary.discount, Math.round((free2 + (subtotal - free2) * 0.2) * 100) / 100, "20% after the free dishes");
    assert.equal(friend.bill.summary.total, Math.round((subtotal - friend.bill.summary.discount) * 100) / 100);

    await fails("/tables/2/vouchers", { method: "POST", body: { code: "NOPE42" } }, 404);
    const paid = await ok("/tables/2/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 0 } });
    assert.equal(paid.payment.amount, friend.bill.summary.total);
    await clear(2);
  });

  test("the customers page lists members, messages to send and reward rules", async () => {
    const data = await ok("/customers");
    assert.ok(data.customers.length >= 30);
    assert.ok(data.stats.customers >= 30);
    const pending = data.messages.find((message) => message.status === "pending");
    assert.ok(pending, "reminders and birthday wishes wait to be sent");
    assert.ok(pending.phone.startsWith("+961"));
    const sent = await ok(`/messages/${pending.id}`, { method: "PATCH" });
    assert.equal(sent.status, "sent");
  });
});

describe("table service", () => {
  test("call the waiter (once), ask for the bill, birthday cake, handled by staff", async () => {
    const waiter = await ok("/tables/1/requests", { method: "POST", body: { type: "waiter" } });
    const twice = await ok("/tables/1/requests", { method: "POST", body: { type: "waiter" } });
    assert.equal(twice.id, waiter.id, "pressing twice does not call twice");
    await ok("/tables/1/requests", { method: "POST", body: { type: "bill" } });
    await fails("/tables/1/requests", { method: "POST", body: { type: "dance" } });

    const people = await ok("/tables/8/requests");
    assert.ok(people.people.some((person) => person.birthdaySoon), "table 8 has a birthday");
    const cake = await ok("/tables/8/requests", {
      method: "POST",
      body: { type: "cake", personName: people.people[0].name, timing: "with_dessert" },
    });
    assert.equal(cake.type, "cake");

    const dashboard = await ok("/dashboard");
    const open = dashboard.serviceRequests.filter((request) => request.status === "open").map((request) => request.id);
    assert.ok(open.includes(waiter.id) && open.includes(cake.id));
    for (const id of open) {
      await ok(`/requests/${id}`, { method: "PATCH" });
    }
    const after = await ok("/dashboard");
    assert.equal(after.serviceRequests.filter((request) => request.status === "open").length, 0);
  });
});

describe("dish photo and 3D uploads", () => {
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
    "hex",
  );
  const upload = (kind, bytes, name) => {
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", new Blob([bytes]), name);
    return call(`/menu/items/jallab/media`, { method: "POST", form });
  };

  test("uploads a photo for the dish without one, serves it, and rejects files that are not what they claim", async () => {
    const { status, data } = await upload("photo", png, "jallab.png");
    assert.equal(status, 200, JSON.stringify(data));
    const item = data;
    assert.match(item.photo.url, /^\/api\/media\//);
    const served = await call(`${base}${item.photo.url}`);
    assert.equal(served.status, 200);
    assert.equal(served.type, "image/png");

    assert.equal((await upload("photo", Buffer.from("not an image"), "x.png")).status, 400);
    assert.equal((await upload("glb", png, "x.glb")).status, 400);
    assert.equal((await upload("usdz", png, "x.usdz")).status, 400);
    assert.equal((await upload("video", png, "x.mp4")).status, 400);
    await fails(`${base}/api/media/..%2F..%2Fpackage.json`, {}, 404);

    const reset = await ok(`/menu/items/jallab/media?kind=photo`, { method: "DELETE" });
    assert.equal(reset.photo, undefined);
  });

  test("a GLB scan adds the dish to the 3D menu; removing it takes it off", async () => {
    const glb = await (await fetch(`${base}/models/hummus.glb`)).arrayBuffer();
    const { status, data } = await upload("glb", Buffer.from(glb), "jallab.glb");
    assert.equal(status, 200, JSON.stringify(data));
    assert.match(data.model3d.glb, /^\/api\/media\//);
    const removed = await ok(`/menu/items/jallab/media?kind=glb`, { method: "DELETE" });
    assert.equal(removed.model3d, undefined);
  });
});

describe("AI assistants", () => {
  test("answer, or say clearly that the AI key is not set on the server", async () => {
    for (const [path, body] of [
      ["/assistant/guest", { table: 4, locale: "en", messages: [{ role: "user", content: "Something vegetarian?" }] }],
      ["/assistant/owner", { locale: "en", messages: [{ role: "user", content: "Best seller this week?" }] }],
    ]) {
      const { status, data } = await call(path, { method: "POST", body });
      if (process.env.ANTHROPIC_API_KEY) {
        assert.equal(status, 200, JSON.stringify(data));
        assert.ok(data.reply);
      } else {
        assert.equal(status, 503);
        assert.match(data.message, /ANTHROPIC_API_KEY/);
      }
    }
  });
});

describe("pages", () => {
  for (const path of [
    "/",
    `/r/${slug}/t/4`,
    `/r/${slug}/t/4/menu`,
    `/r/${slug}/t/3/pay`,
    `/r/${slug}/join`,
    `/dashboard/${slug}`,
    `/dashboard/${slug}/orders`,
    `/dashboard/${slug}/menu`,
    `/dashboard/${slug}/tables`,
    `/dashboard/${slug}/customers`,
  ]) {
    test(`GET ${path}`, async () => {
      const response = await fetch(`${base}${path}`);
      assert.equal(response.status, 200);
      assert.match(await response.text(), /<html/);
    });
  }

  test("dashboard pages that do not exist are a 404", async () => {
    assert.equal((await fetch(`${base}/dashboard/${slug}/nothing-here`)).status, 404);
  });
});

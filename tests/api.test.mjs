/**
 * End-to-end tests of the HTTP API against a running server (state is in memory, so start a fresh one):
 *   npm run build && npm start   # in one terminal
 *   npm test                     # in another; BASE_URL defaults to http://localhost:3000
 * Uses tables 1, 2, 10, 11 and 12, which the demo data leaves empty. Owner calls sign in with the demo
 * owner (DEMO_OWNER_PASSWORD, "demo1234" by default); the super admin tests need SUPER_ADMIN_PASSWORD
 * set to the server's value and are skipped otherwise.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { base, call, clear, demoPassword, fails, newPhone, ok, order, ownerCookie, signIn, slug, superPassword } from "./helpers.mjs";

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
    const item = await ok("/menu/items/jallab", { method: "PATCH", body: { available: true } });
    assert.equal(item.available, true);
  });
});

describe("ordering and the kitchen", () => {
  test("rejects empty orders, unknown items and tables that do not exist", async () => {
    await fails("/tables/10/orders", { method: "POST", body: { lines: [] } });
    await fails("/tables/10/orders", { method: "POST", body: { lines: [{ itemId: "pizza", quantity: 1 }] } });
    await fails("/tables/99/orders", { method: "POST", body: { lines: [{ itemId: "hummus", quantity: 1 }] } }, 404);
    await fails("/tables/10/orders", { method: "POST", body: "{bad json" });
  });

  test("an order resent with the same id is placed once", async () => {
    await clear(11);
    const body = { lines: [{ itemId: "hummus", quantity: 1 }], clientId: "resend-test-1" };
    const first = await ok("/tables/11/orders", { method: "POST", body });
    const resent = await ok("/tables/11/orders", { method: "POST", body });
    assert.equal(resent.order.id, first.order.id);
    assert.equal(resent.bill.total, first.bill.total);
    const other = await ok("/tables/11/orders", { method: "POST", body: { ...body, clientId: "resend-test-2" } });
    assert.notEqual(other.order.id, first.order.id);
    await clear(11);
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
    assert.equal(review.review.rating, 5);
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

describe("menu import without an AI key", { skip: Boolean(process.env.ANTHROPIC_API_KEY) }, () => {
  test("says it is off and leaves the menu alone (tests/menu-import.mjs covers the rest)", async () => {
    const before = (await ok("", { as: null })).items.length;
    const form = new FormData();
    form.append("files", new Blob(["%PDF-1.4"]), "menu.pdf");
    assert.equal((await ok("/menu/import", { method: "POST", form })).import.status, "reading");
    let current;
    for (let attempt = 0; attempt < 50 && (!current || current.status === "reading"); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      current = (await ok("/menu/import")).import;
    }
    assert.deepEqual([current.status, current.error], ["failed", "off"]);
    await ok("/menu/import", { method: "DELETE" });
    assert.equal((await ok("", { as: null })).items.length, before);
  });
});

describe("sign-in and access", () => {
  test("owner APIs need the owner's session; guest APIs stay public", async () => {
    await fails("/dashboard", { as: null }, 401);
    await fails("/menu/items/jallab", { method: "PATCH", body: { available: true }, as: null }, 401);
    await fails("/orders/x", { method: "PATCH", body: { status: "ready" }, as: null }, 401);
    await fails("/tables/12/bill", { method: "DELETE", as: null }, 401);
    await fails("/customers", { as: null }, 401);
    await fails("/assistant/owner", { method: "POST", body: { messages: [] }, as: null }, 401);
    await fails("/brand", { method: "PUT", body: { primary: "#000000" }, as: null }, 401);
    assert.equal((await ok("", { as: null })).slug, slug);
    assert.equal((await ok("/tables/12/bill", { as: null })).bill, null);
  });

  test("wrong passwords and forged cookies are refused", async () => {
    await fails(`${base}/api/auth/login`, { method: "POST", body: { email: "owner@beitbeirut.demo", password: "wrong" }, as: null }, 401);
    await fails("/dashboard", { as: `${ownerCookie.slice(0, -3)}abc` }, 401);
    await fails("/dashboard", { as: ownerCookie.replace("owner.beit-beirut", "owner.najmeh-coffee") }, 401);
    await fails("/dashboard", { as: ownerCookie.replace("owner.beit-beirut", "super.-") }, 401);
  });

  test("an owner only manages their own business", async () => {
    const nour = await signIn("/api/auth/login", { email: "nour@najmeh.demo", password: demoPassword });
    await fails("/dashboard", { as: nour }, 403);
    const dashboard = await ok(`${base}/api/restaurants/najmeh-coffee/dashboard`, { as: nour });
    assert.equal(dashboard.restaurant.slug, "najmeh-coffee");
    assert.deepEqual((await ok(`${base}/api/auth/me`, { as: nour })).session, { role: "owner", slug: "najmeh-coffee" });
    await fails(`${base}/api/admin/overview`, { as: nour }, 403);
  });

  test("signing out clears the cookie", async () => {
    const response = await fetch(`${base}/api/auth/logout`, { method: "POST" });
    assert.match(response.headers.get("set-cookie") ?? "", /Max-Age=0/);
  });
});

describe("hot offers", () => {
  test("guests pay the offer price and see the regular one", async () => {
    const restaurant = await ok("", { as: null });
    const grill = restaurant.items.find((item) => item.id === "mixed-grill");
    assert.ok(grill.offerPrice < grill.price);
    await clear(11);
    const { bill } = await order(11, [{ itemId: "mixed-grill", quantity: 2 }]);
    assert.equal(bill.lines[0].unitPrice, grill.offerPrice);
    assert.equal(bill.summary.subtotal, grill.offerPrice * 2);
    await clear(11);
  });
});

describe("menu editing", () => {
  test("categories with banners, items with offers, and their checks", async () => {
    await fails("/menu/categories", { method: "POST", body: { name: { ar: "", en: "" } } });
    await fails("/menu/categories", { method: "POST", body: { name: { en: "Brunch" }, banner: "javascript:alert(1)" } });
    const category = await ok("/menu/categories", {
      method: "POST",
      body: { name: { en: "Brunch" }, tagline: { en: "Weekends 9 to 1" }, banner: "/photos/knefeh.jpg" },
    });
    assert.equal(category.name.ar, "Brunch", "a missing language falls back to the other");

    await fails("/menu/items", { method: "POST", body: { name: { en: "Eggs" }, price: 5, categoryId: "nope" } });
    await fails("/menu/items", { method: "POST", body: { name: { en: "Eggs" }, price: 5, offerPrice: 6, categoryId: category.id } });
    const item = await ok("/menu/items", {
      method: "POST",
      body: { name: { en: "Eggs awarma", ar: "بيض بالقاورما" }, price: 7, offerPrice: 5.5, categoryId: category.id, popular: true, tags: ["spicy", "bogus"], photo: "/photos/fattoush.jpg" },
    });
    assert.deepEqual(item.tags, ["spicy"]);

    const guestView = await ok("", { as: null });
    assert.equal(guestView.categories.at(-1).banner, "/photos/knefeh.jpg");
    assert.equal(guestView.items.find((candidate) => candidate.id === item.id).offerPrice, 5.5);

    const moved = await ok(`/menu/categories/${category.id}`, { method: "PATCH", body: { position: 0 } });
    assert.equal(moved.id, category.id);
    assert.equal((await ok("", { as: null })).categories[0].id, category.id);

    const noOffer = await ok(`/menu/items/${item.id}`, { method: "PATCH", body: { offerPrice: null, price: 8 } });
    assert.equal(noOffer.offerPrice, undefined);
    await fails(`/menu/items/${item.id}`, { method: "PATCH", body: { price: -1 } });
    assert.equal((await ok("", { as: null })).items.find((candidate) => candidate.id === item.id).price, 8, "a bad change leaves the item as it was");

    assert.match(await fails(`/menu/categories/${category.id}`, { method: "DELETE" }), /Move or delete/);
    await ok(`/menu/items/${item.id}`, { method: "DELETE" });
    await ok(`/menu/categories/${category.id}`, { method: "DELETE" });
    await fails(`/menu/categories/${category.id}`, { method: "DELETE" }, 404);
  });

  test("business settings", async () => {
    await fails("/settings", { method: "PATCH", body: { tableCount: 0 } });
    const updated = await ok("/settings", { method: "PATCH", body: { tagline: { en: "Lebanese kitchen", ar: "مطبخ لبناني" } } });
    assert.equal(updated.tagline.en, "Lebanese kitchen");
  });
});

describe("brand", () => {
  test("the owner sets colours and font; guests get them", async () => {
    const before = (await ok("", { as: null })).brand;
    await fails("/brand", { method: "PUT", body: { primary: "red" } });
    await fails("/brand", { method: "PUT", body: { font: "comic" } });
    const brand = await ok("/brand", { method: "PUT", body: { primary: "#7A1F3D", accent: "#f2b84b", surface: "#fff8f0", font: "elegant", logo: "/photos/zaatar.jpg" } });
    assert.equal(brand.primary, "#7a1f3d");
    assert.deepEqual((await ok("", { as: null })).brand, brand);
    await ok("/brand", { method: "PUT", body: { ...before, logo: before.logo ?? null, cover: before.cover ?? null } });
  });

  test("the owner picks the opening screen's dishes and speciality; a cut-out photo goes on a dish", async () => {
    const before = (await ok("", { as: null })).brand;
    await fails("/brand", { method: "PUT", body: { showcase: { itemIds: ["no-such-dish"] } } });
    await fails("/brand", { method: "PUT", body: { showcase: { itemIds: [], signatureId: "no-such-dish" } } });
    const menu = (await ok("", { as: null })).items;
    await fails("/brand", { method: "PUT", body: { showcase: { itemIds: menu.slice(0, 9).map((item) => item.id) } } });
    const itemIds = menu.slice(0, 4).map((item) => item.id);
    const brand = await ok("/brand", { method: "PUT", body: { showcase: { itemIds, signatureId: itemIds[0] } } });
    assert.deepEqual(brand.showcase, { itemIds, signatureId: itemIds[0] });
    assert.deepEqual((await ok("", { as: null })).brand.showcase, brand.showcase);

    const dish = itemIds[1];
    await fails(`/menu/items/${dish}`, { method: "PATCH", body: { cutout: "javascript:alert(1)" } });
    await fails(`/menu/items/${dish}`, { method: "PATCH", body: { cutout: "/images/../secret.png" } });
    const withCutout = await ok(`/menu/items/${dish}`, { method: "PATCH", body: { cutout: "/images/soubras/cutouts/fries-box.png" } });
    assert.equal((withCutout.item ?? withCutout).cutout, "/images/soubras/cutouts/fries-box.png");
    await ok(`/menu/items/${dish}`, { method: "PATCH", body: { cutout: null } });
    assert.equal((await ok("", { as: null })).items.find((item) => item.id === dish).cutout, undefined);

    await ok("/brand", { method: "PUT", body: { showcase: before.showcase ?? null } });
    assert.deepEqual((await ok("", { as: null })).brand.showcase, before.showcase);
  });

  test("the design helper suggests a readable palette, with or without the AI", async () => {
    const suggestion = await ok("/brand/suggest", { method: "POST", body: { locale: "en", colors: ["#f5d76e", "#2b6cb0", "#ffffff"] } });
    for (const key of ["primary", "accent", "surface"]) {
      assert.match(suggestion[key], /^#[0-9a-f]{6}$/);
    }
    assert.ok(["ai", "colors"].includes(suggestion.source));
    assert.ok(["modern", "rounded", "elegant"].includes(suggestion.font));
  });
});

describe("plans and features", () => {
  test("a plan without a feature blocks it", async () => {
    const cafe = await ok(`${base}/api/restaurants/najmeh-coffee`, { as: null });
    assert.equal(cafe.access.status, "trial");
    assert.ok(!cafe.access.features.includes("ai_menu_assistant"));
    await fails(`${base}/api/restaurants/najmeh-coffee/assistant/guest`, { method: "POST", body: { table: 1, messages: [{ role: "user", content: "hi" }] }, as: null }, 403);

    const pharmacy = await ok(`${base}/api/restaurants/pharmacie-hamra`, { as: null });
    assert.equal(pharmacy.type, "pharmacy");
    assert.ok(!pharmacy.access.features.includes("payments"));
    await ok(`${base}/api/restaurants/pharmacie-hamra/tables/1/orders`, { method: "POST", body: { lines: [{ itemId: "vitamin-d", quantity: 1 }] }, as: null });
    await fails(`${base}/api/restaurants/pharmacie-hamra/tables/1/bill/payments`, { method: "POST", body: { splitMode: "full", method: "card", tip: 0 }, as: null }, 403);
    await fails(`${base}/api/restaurants/pharmacie-hamra/rewards/join`, { method: "POST", body: {}, as: null }, 403);
  });

  test("an expired trial keeps the menu visible but stops ordering", async () => {
    const bakery = await ok(`${base}/api/restaurants/furn-el-saha`, { as: null });
    assert.equal(bakery.access.status, "expired");
    assert.deepEqual(bakery.access.features, []);
    assert.ok(bakery.items.length > 0);
    assert.match(
      await fails(`${base}/api/restaurants/furn-el-saha/tables/1/orders`, { method: "POST", body: { lines: [{ itemId: "maamoul", quantity: 1 }] }, as: null }, 403),
      /subscription has ended/,
    );
  });

  test("public pricing lists the plans", async () => {
    const { plans } = await ok(`${base}/api/plans`, { as: null });
    assert.deepEqual(plans.map((plan) => plan.id), ["starter", "pro", "premium"]);
  });
});

describe("super admin", { skip: superPassword ? false : "set SUPER_ADMIN_PASSWORD to the server's value" }, () => {
  test("needs the super admin session", async () => {
    await fails(`${base}/api/admin/overview`, { as: null }, 401);
    await fails(`${base}/api/admin/overview`, {}, 403);
    await fails(`${base}/api/auth/admin-login`, { method: "POST", body: { password: "nope" }, as: null }, 401);
  });

  test("adds a business with a trial, takes payments, suspends and deletes it", async () => {
    const admin = await signIn("/api/auth/admin-login", { password: superPassword });
    const overview = await ok(`${base}/api/admin/overview`, { as: admin });
    assert.ok(overview.entities.length >= 4);
    assert.ok(overview.stats.mrr > 0);

    const body = { type: "cafe", nameEn: `Test Cafe ${Date.now()}`, ownerName: "Test Owner", ownerEmail: `owner${Date.now()}@test.demo`, planId: "starter", cycle: "monthly", trialDays: 14, tableCount: 50 };
    await fails(`${base}/api/admin/entities`, { method: "POST", body: { ...body, type: "spaceship" }, as: admin });
    await fails(`${base}/api/admin/entities`, { method: "POST", body: { ...body, ownerEmail: "owner@beitbeirut.demo" }, as: admin });
    const { entity, ownerPassword } = await ok(`${base}/api/admin/entities`, { method: "POST", body, as: admin });
    assert.equal(entity.access.status, "trial");
    assert.equal(entity.access.daysLeft, 14);
    assert.equal(entity.tableCount, 10, "capped at the plan's tables");
    const entityApi = `${base}/api/restaurants/${entity.slug}`;
    assert.equal((await ok(entityApi, { as: null })).categories.length, 3, "starts with the type's categories");

    const owner = await signIn("/api/auth/login", { email: body.ownerEmail, password: ownerPassword });
    await ok(`${entityApi}/dashboard`, { as: owner });
    await ok(`${entityApi}/dashboard`, { as: admin });

    const paid = await ok(`${base}/api/admin/entities/${entity.slug}/payments`, { method: "POST", body: { planId: "pro", cycle: "yearly", note: "Bank transfer" }, as: admin });
    assert.equal(paid.access.status, "active");
    assert.equal(paid.subscription.payments[0].amount, 490);
    assert.ok(paid.access.features.includes("payments"));
    assert.ok(paid.access.daysLeft >= 364);

    const extended = await ok(`${base}/api/admin/entities/${entity.slug}/payments`, { method: "POST", body: { amount: 400 }, as: admin });
    assert.ok(extended.access.daysLeft >= 729, "a second payment starts when the first period ends");

    await ok(`${base}/api/admin/entities/${entity.slug}`, { method: "PATCH", body: { action: "suspend" }, as: admin });
    assert.equal((await ok(entityApi, { as: null })).access.status, "suspended");
    await fails(`${entityApi}/tables/1/orders`, { method: "POST", body: { lines: [] }, as: null }, 403);
    await ok(`${base}/api/admin/entities/${entity.slug}`, { method: "PATCH", body: { action: "resume" }, as: admin });

    const { ownerPassword: newPassword } = await ok(`${base}/api/admin/entities/${entity.slug}/password`, { method: "POST", as: admin });
    await fails(`${base}/api/auth/login`, { method: "POST", body: { email: body.ownerEmail, password: ownerPassword }, as: null }, 401);
    await signIn("/api/auth/login", { email: body.ownerEmail, password: newPassword });

    await ok(`${base}/api/admin/entities/${entity.slug}`, { method: "DELETE", as: admin });
    await fails(entityApi, { as: null }, 404);
  });

  test("plan changes apply to every business on the plan", async () => {
    const admin = await signIn("/api/auth/admin-login", { password: superPassword });
    const { plans } = await ok(`${base}/api/plans`, { as: null });
    const pro = plans.find((plan) => plan.id === "pro");
    await ok(`${base}/api/admin/plans/pro`, { method: "PATCH", body: { features: [...pro.features, "ai_menu_assistant"] }, as: admin });
    assert.ok((await ok(`${base}/api/restaurants/najmeh-coffee`, { as: null })).access.features.includes("ai_menu_assistant"));
    await ok(`${base}/api/admin/plans/pro`, { method: "PATCH", body: { features: pro.features }, as: admin });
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
    `/dashboard/${slug}/menu/import`,
    `/dashboard/${slug}/tables`,
    `/dashboard/${slug}/customers`,
    `/dashboard/${slug}/brand`,
    `/dashboard/${slug}/plan`,
    `/r/${slug}/t/4/menu/grills`,
    "/login",
    "/admin",
    "/admin/login",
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

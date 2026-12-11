/**
 * API tests of the guest and owner extras: group ordering, surprise me, allergens and stories, wait
 * times, coal service, staff tips and ratings, cash / Whish / OMT, gift cards, stamp card, review
 * booster, promotions, photo A/B tests, bookings and events, pick-up, prescriptions, back-in-stock
 * alerts, Discover, self sign-up and business referrals. Uses tables 4, 6, 7 and 9 of the demo.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { base, call, clear, fails, newPhone, ok, order, signIn, superPassword } from "./helpers.mjs";

const guestId = (name) => `guest-${name}-${Date.now()}`;

describe("menu details", () => {
  test("dishes carry allergens, kitchen times, stories and combos", async () => {
    const restaurant = await ok("", { as: null });
    const hummus = restaurant.items.find((item) => item.id === "hummus");
    assert.deepEqual(hummus.allergens, ["sesame"]);
    assert.ok(hummus.prepMinutes > 0);
    assert.ok(hummus.story.en.length > 10 && hummus.story.ar.length > 10);
    const combo = restaurant.items.find((item) => item.id === "mezze-for-two");
    assert.deepEqual(combo.comboItemIds, ["hummus", "tabbouleh", "kibbeh", "batata-harra"]);
    assert.equal(restaurant.options.coalService, true);
    assert.equal(restaurant.options.stampCard.enabled, true);
  });

  test("the owner edits allergens, story, video, kitchen time, combo and barcode, with checks", async () => {
    const item = await ok("/menu/items/falafel", {
      method: "PATCH",
      body: {
        allergens: ["gluten", "sesame", "not-an-allergen"],
        story: { ar: "", en: "Made fresh every morning." },
        videoUrl: "https://example.com/falafel.mp4",
        prepMinutes: 6,
        barcode: "1234567890",
      },
    });
    assert.deepEqual(item.allergens, ["gluten", "sesame"]);
    assert.equal(item.story.ar, "Made fresh every morning.");
    assert.equal(item.prepMinutes, 6);
    await fails("/menu/items/falafel", { method: "PATCH", body: { videoUrl: "javascript:alert(1)" } });
    await fails("/menu/items/falafel", { method: "PATCH", body: { prepMinutes: 0 } });
    await fails("/menu/items/falafel", { method: "PATCH", body: { comboItemIds: ["falafel"] } });
    await fails("/menu/items/falafel", { method: "PATCH", body: { comboItemIds: ["no-such-dish"] } });
    await fails("/menu/items/falafel", { method: "PATCH", body: { barcode: "12ab" } });
    const cleared = await ok("/menu/items/falafel", { method: "PATCH", body: { story: null, videoUrl: null, barcode: null } });
    assert.equal(cleared.story, undefined);
    assert.equal(cleared.videoUrl, undefined);
    assert.equal(cleared.barcode, undefined);
  });
});

describe("guests ordering together", () => {
  test("each phone adds to the table cart, anyone sends it, the bill knows who ordered what", async () => {
    const maya = guestId("maya");
    const karim = guestId("karim");
    await fails("/tables/4/cart", { method: "POST", body: { guestId: maya, lines: [{ itemId: "hummus", quantity: 1 }] }, as: null });
    await ok("/tables/4/cart", { method: "POST", body: { guestId: maya, guestName: "Maya", lines: [{ itemId: "hummus", quantity: 1 }] }, as: null });
    await fails("/tables/4/cart", { method: "POST", body: { guestId: karim, guestName: "Karim", lines: [{ itemId: "no-such-dish", quantity: 1 }] }, as: null });
    const cart = await ok("/tables/4/cart", {
      method: "POST",
      body: { guestId: karim, guestName: "Karim", lines: [{ itemId: "kafta", quantity: 1, optionIds: ["regular"] }, { itemId: "lemonade", quantity: 2 }] },
      as: null,
    });
    assert.equal(cart.lines.length, 3);
    assert.equal(cart.total, 5 + 14 + 2.5 * 2);

    const karimsLemonade = cart.lines.find((line) => line.itemId === "lemonade");
    await fails(`/tables/4/cart?line=${karimsLemonade.id}&guest=${maya}`, { method: "DELETE", as: null }, 403);
    const afterRemove = await ok(`/tables/4/cart?line=${karimsLemonade.id}&guest=${karim}`, { method: "DELETE", as: null });
    assert.equal(afterRemove.lines.length, 2);

    const { bill, order: sent } = await ok("/tables/4/cart/send", { method: "POST", as: null });
    assert.ok(sent.etaMinutes >= 15, "the kafta takes at least 15 minutes");
    assert.deepEqual(bill.lines.map((line) => line.guestName).sort(), ["Karim", "Maya"]);
    assert.equal((await ok("/tables/4/cart", { as: null })).lines.length, 0);
    await fails("/tables/4/cart/send", { method: "POST", as: null });

    // Karim pays only his dishes.
    const mine = bill.lines.filter((line) => line.guestId === karim).map((line) => ({ lineId: line.id, quantity: line.quantity }));
    const paid = await ok("/tables/4/bill/payments", { method: "POST", body: { splitMode: "items", method: "card", tip: 0, lines: mine }, as: null });
    assert.equal(paid.payment.amount, 14);
    await clear(4);
  });

  test("surprise me builds an order within the budget and avoids allergens", async () => {
    const result = await ok("/surprise", { method: "POST", body: { budget: 40, people: 2, avoid: ["nuts", "dairy"] }, as: null });
    assert.ok(result.lines.length >= 2);
    assert.ok(result.total <= 42, `total ${result.total}`);
    const { items } = await ok("", { as: null });
    for (const line of result.lines) {
      const item = items.find((candidate) => candidate.id === line.itemId);
      assert.ok(item, line.itemId);
      assert.ok(!(item.allergens ?? []).some((allergen) => ["nuts", "dairy"].includes(allergen)), `${item.id} has no nuts or dairy`);
    }
    assert.ok(result.note.en && result.note.ar);
    await fails("/surprise", { method: "POST", body: { budget: 1, people: 2 }, as: null });
    await fails("/surprise", { method: "POST", body: { budget: 20, people: 0 }, as: null });
  });

  test("arguileh tables can call for coal; businesses without it cannot", async () => {
    const coal = await ok("/tables/6/requests", { method: "POST", body: { type: "coal" }, as: null });
    assert.equal(coal.type, "coal");
    await ok(`/requests/${coal.id}`, { method: "PATCH" });
    await fails(`${base}/api/restaurants/najmeh-coffee/tables/1/requests`, { method: "POST", body: { type: "coal" }, as: null });
  });
});

describe("staff, tips and paying in Lebanon", () => {
  test("a waiter is assigned to tables; tips and ratings go to them", async () => {
    await fails("/staff", { method: "POST", body: { name: "Ali", tables: [99] } });
    const ali = await ok("/staff", { method: "POST", body: { name: "Ali", tables: [6, 7] } });
    const rita = await ok("/staff", { method: "POST", body: { name: "Rita", tables: [7] } });
    const { staff } = await ok("/staff");
    assert.deepEqual(staff.find((member) => member.id === ali.id).tables, [6], "a table has one waiter");
    assert.deepEqual(rita.tables, [7]);
    assert.deepEqual((await ok("/tables/6/waiter", { as: null })).waiter, { name: "Ali" });
    await fails("/staff", { as: null }, 401);

    await order(6, [{ itemId: "hummus", quantity: 2 }]);
    // The demo business set its own Whish number: the guest sends by hand, the owner confirms.
    const started = await ok("/tables/6/bill/payments", { method: "POST", body: { splitMode: "full", method: "whish", tip: 2 }, as: null });
    assert.equal(started.payment, undefined);
    await ok(`/tables/6/bill/pending/${started.pending.id}`, { method: "POST", as: null });
    await ok(`/whish/${started.pending.id}`, { method: "POST", body: { decision: "confirm" } });
    const { bill: paidBill } = await ok("/tables/6/bill", { as: null });
    const payment = paidBill.payments.at(-1);
    assert.equal(payment.method, "whish");
    assert.equal(paidBill.status, "paid");
    const { review, googleReviewUrl } = await ok("/tables/6/reviews", { method: "POST", body: { rating: 5, staffRating: 4 }, as: null });
    assert.equal(review.staffRating, 4);
    assert.match(googleReviewUrl, /^https:\/\//, "happy guests are invited to Google");
    const unhappy = await ok("/tables/6/reviews", { method: "POST", body: { rating: 2, comment: "Slow" }, as: null });
    assert.equal(unhappy.googleReviewUrl, undefined, "unhappy guests stay private");
    await fails("/tables/6/reviews", { method: "POST", body: { rating: 4, staffRating: 7 }, as: null });

    const after = (await ok("/staff")).staff.find((member) => member.id === ali.id);
    assert.equal(after.tipsToday, 2);
    assert.equal(after.averageRating, 4);
    await clear(6);
    await ok(`/staff/${ali.id}`, { method: "DELETE" });
    await ok(`/staff/${rita.id}`, { method: "PATCH", body: { active: false } });
    assert.equal((await ok("/tables/7/waiter", { as: null })).waiter, null);
    await ok(`/staff/${rita.id}`, { method: "DELETE" });
  });

  test("cash in dollars and pounds works out the change; too little is refused", async () => {
    const { lbpRate } = await ok("", { as: null });
    await order(7, [{ itemId: "hummus", quantity: 1 }]);
    await fails("/tables/7/bill/payments", { method: "POST", body: { splitMode: "full", method: "cash", tip: 0, cash: { usd: 2, lbp: 0 } }, as: null });
    const { payment, bill } = await ok("/tables/7/bill/payments", {
      method: "POST",
      body: { splitMode: "full", method: "cash", tip: 0, cash: { usd: 4, lbp: lbpRate * 2 } },
      as: null,
    });
    assert.equal(payment.cash.changeUsd, 1);
    assert.equal(payment.cash.changeLbp, Math.floor(lbpRate / 1000) * 1000);
    assert.equal(bill.status, "paid");
    await clear(7);
    await fails("/tables/7/bill/payments", { method: "POST", body: { splitMode: "full", method: "bitcoin", tip: 0 }, as: null }, 404);
  });

  test("OMT is accepted", async () => {
    await order(7, [{ itemId: "lemonade", quantity: 1 }]);
    const { payment } = await ok("/tables/7/bill/payments", { method: "POST", body: { splitMode: "full", method: "omt", tip: 0 }, as: null });
    assert.equal(payment.method, "omt");
    await clear(7);
  });
});

describe("gift cards and stamp card", () => {
  test("family abroad buys a gift card; it pays part of a bill and keeps the rest", async () => {
    await fails("/gifts", { method: "POST", body: { amount: 2, method: "card", fromName: "Sami", toName: "Mama" }, as: null });
    await fails("/gifts", { method: "POST", body: { amount: 20, method: "cash", fromName: "Sami", toName: "Mama" }, as: null });
    const { gift, whatsapp } = await ok("/gifts", {
      method: "POST",
      body: { amount: 20, method: "card", fromName: "Sami", toName: "Mama", toPhone: "03 123 456", message: "Love from Montreal" },
      as: null,
    });
    assert.match(gift.code, /^GIFT[A-Z0-9]{6}$/);
    assert.match(whatsapp, /^https:\/\/wa\.me\/9613123456\?text=/);

    await order(9, [{ itemId: "hummus", quantity: 1 }]);
    const { bill } = await ok("/tables/9/bill/gift", { method: "POST", body: { code: gift.code.toLowerCase() }, as: null });
    assert.equal(bill.summary.discount, 5);
    assert.equal(bill.status, "paid", "the gift paid the whole bill");
    assert.equal((await ok(`/gifts/${gift.code}`, { as: null })).gift.balance, 15);
    await clear(9);

    await order(9, [{ itemId: "mixed-grill", quantity: 1 }, { itemId: "lemonade", quantity: 1 }]);
    const second = await ok("/tables/9/bill/gift", { method: "POST", body: { code: gift.code }, as: null });
    assert.equal(second.bill.summary.remaining, 2.5);
    assert.equal((await ok(`/gifts/${gift.code}`, { as: null })).gift.balance, 0);
    await fails("/tables/9/bill/gift", { method: "POST", body: { code: gift.code }, as: null });
    await fails("/gifts/NOPE", { as: null }, 404);
    await ok("/tables/9/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 0 }, as: null });
    await clear(9);
  });

  test("one stamp per paid visit; a full card gives a free dessert code", async () => {
    const phone = newPhone();
    let status;
    for (let visit = 1; visit <= 6; visit++) {
      await order(9, [{ itemId: "lemonade", quantity: 1 }]);
      const { payment } = await ok("/tables/9/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 0 }, as: null });
      if (visit === 1) {
        await fails("/stamps", { method: "POST", body: { phone, paymentId: payment.id }, as: null });
      }
      status = await ok("/stamps", { method: "POST", body: { phone, name: "Lea", paymentId: payment.id }, as: null });
      await fails("/stamps", { method: "POST", body: { phone, paymentId: payment.id }, as: null });
      await clear(9);
    }
    assert.equal(status.stamps, 0);
    assert.match(status.rewardCode, /^[A-Z0-9]{6}$/);

    await order(9, [{ itemId: "knefeh", quantity: 1 }, { itemId: "lemonade", quantity: 1 }]);
    const { bill } = await ok("/tables/9/vouchers", { method: "POST", body: { code: status.rewardCode }, as: null });
    assert.equal(bill.summary.discount, 4, "the knefeh (on offer at $4) is free");
    await clear(9);
  });
});

describe("growth tools", () => {
  test("a promotion running now lowers prices for guests and the kitchen bill", async () => {
    await fails("/promotions", { method: "POST", body: { name: { en: "Bad" }, percent: 2, days: [0], startHour: 1, endHour: 2 } });
    await fails("/promotions", { method: "POST", body: { name: { en: "Bad" }, percent: 20, days: [], startHour: 1, endHour: 2 } });
    const promo = await ok("/promotions", {
      method: "POST",
      body: { name: { en: "All-day test", ar: "تجربة" }, percent: 50, days: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 24, target: { kind: "items", ids: ["fattoush"] } },
    });
    const { items } = await ok("", { as: null });
    const fattoush = items.find((item) => item.id === "fattoush");
    assert.equal(fattoush.offerPrice, Math.round(fattoush.price * 50) / 100);
    assert.equal(fattoush.promoLabel.en, "All-day test");
    const { order: placed } = await order(9, [{ itemId: "fattoush", quantity: 1 }]);
    assert.equal(placed.total, fattoush.offerPrice);
    await clear(9);

    const growth = await ok("/growth");
    assert.ok(growth.activePromotionIds.includes(promo.id));
    const discover = await ok(`${base}/api/discover`, { as: null });
    assert.ok(discover.entries.find((entry) => entry.slug === "beit-beirut").offers.some((offer) => offer.itemId === "fattoush"));

    await ok(`/promotions/${promo.id}`, { method: "PATCH", body: { active: false } });
    assert.equal((await ok("", { as: null })).items.find((item) => item.id === "fattoush").offerPrice, undefined);
    await ok(`/promotions/${promo.id}`, { method: "DELETE" });
  });

  test("the smart suggestion picks slow hours from the order history", async () => {
    const suggestion = await ok("/promotions/suggest", { method: "POST" });
    assert.ok(suggestion.days.length > 0);
    assert.ok(suggestion.endHour > suggestion.startHour || suggestion.endHour < suggestion.startHour);
    assert.ok(suggestion.percent >= 10 && suggestion.percent <= 30);
    assert.ok(suggestion.reason.en.length > 10);
  });

  test("photo A/B tests count views and orders per photo", async () => {
    await fails("/ab", { method: "POST", body: { itemId: "tabbouleh", variant: "a", event: "view" }, as: null });
    await ok("/menu/items/tabbouleh", { method: "PATCH", body: { photoB: "/photos/fattoush.jpg" } });
    await ok("/ab", { method: "POST", body: { itemId: "tabbouleh", variant: "b", event: "view" }, as: null });
    await ok("/ab", { method: "POST", body: { itemId: "tabbouleh", variant: "b", event: "order" }, as: null });
    await ok("/ab", { method: "POST", body: { itemId: "tabbouleh", variant: "a", event: "view" }, as: null });
    const test_ = (await ok("/growth")).abTests.find((entry) => entry.itemId === "tabbouleh");
    assert.deepEqual(test_.stats, { a: { views: 1, orders: 0 }, b: { views: 1, orders: 1 } });
    await ok("/menu/items/tabbouleh", { method: "PATCH", body: { photoB: null } });
  });

  test("owner settings for the extra services", async () => {
    await fails("/settings", { method: "PATCH", body: { options: { googleReviewUrl: "http://insecure.example" } } });
    await fails("/settings", { method: "PATCH", body: { options: { stampCard: { stampsNeeded: 1 } } } });
    await fails("/settings", { method: "PATCH", body: { options: { whatsapp: "hello" } } });
    const entity = await ok("/settings", { method: "PATCH", body: { options: { whatsapp: "70 000 001", stampCard: { stampsNeeded: 6, categoryIds: ["desserts", "nope"] } } } });
    assert.equal(entity.options.whatsapp, "+96170000001");
    assert.deepEqual(entity.options.stampCard.categoryIds, ["desserts"]);
  });
});

describe("bookings and events", () => {
  test("guests book a table and an event; the owner confirms; places run out", async () => {
    const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const event = await ok("/events", {
      method: "POST",
      body: { title: { en: "Live oud night", ar: "سهرة عود" }, startsAt: inTwoDays, capacity: 4, price: 10 },
    });
    await fails("/events", { method: "POST", body: { title: { en: "x" }, startsAt: inTwoDays }, as: null }, 401);
    assert.ok((await ok("/events", { as: null })).events.some((entry) => entry.id === event.id));

    const { reservation } = await ok("/reservations", { method: "POST", body: { name: "Hadi", phone: newPhone(), people: 3, eventId: event.id }, as: null });
    assert.equal(reservation.status, "pending");
    assert.equal(reservation.event.en, "Live oud night");
    await fails("/reservations", { method: "POST", body: { name: "Yara", phone: newPhone(), people: 2, eventId: event.id }, as: null });

    const table = await ok("/reservations", {
      method: "POST",
      body: { name: "Yara", phone: newPhone(), people: 2, at: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(), note: "Window please" },
      as: null,
    });
    await fails("/reservations", { method: "POST", body: { name: "Yara", phone: newPhone(), people: 2, at: new Date(Date.now() - 1000).toISOString() }, as: null });

    const bookings = await ok("/reservations");
    const mine = bookings.reservations.find((entry) => entry.code === table.reservation.code);
    assert.match(mine.whatsapp, /^https:\/\/wa\.me\//);
    await ok(`/reservations/${mine.id}`, { method: "PATCH", body: { status: "confirmed" } });
    assert.equal((await ok(`/bookings/${table.reservation.code}`, { as: null })).reservation.status, "confirmed");
    assert.equal((await ok(`/bookings/${table.reservation.code}`, { method: "DELETE", as: null })).reservation.status, "cancelled");
    await fails(`/bookings/${table.reservation.code}`, { method: "DELETE", as: null });

    await ok(`/events/${event.id}`, { method: "DELETE" });
    assert.equal((await ok(`/bookings/${reservation.code}`, { as: null })).reservation.status, "cancelled");
  });

  test("bookings need the plan feature", async () => {
    await fails(`${base}/api/restaurants/pharmacie-hamra/reservations`, { method: "POST", body: { name: "A", phone: newPhone(), people: 2 }, as: null }, 403);
  });
});

describe("shops and pharmacies", () => {
  test("order ahead and pick up: the kitchen sees it, the guest tracks it, collected = paid", async () => {
    await fails("/pickup", { method: "POST", body: { name: "Omar", phone: "nope", lines: [{ itemId: "hummus", quantity: 1 }] }, as: null });
    const { order: pickup } = await ok("/pickup", {
      method: "POST",
      body: { name: "Omar", phone: newPhone(), lines: [{ itemId: "falafel", quantity: 2 }] },
      as: null,
    });
    assert.equal(pickup.table, 0);
    assert.match(pickup.pickup.code, /^[A-Z0-9]{4}$/);
    const dashboard = await ok("/dashboard");
    assert.ok(dashboard.orders.some((entry) => entry.id === pickup.id));
    for (const status of ["preparing", "ready", "served"]) {
      await ok(`/orders/${pickup.id}`, { method: "PATCH", body: { status } });
    }
    assert.equal((await ok(`/pickup/${pickup.id}`, { as: null })).order.status, "served");
    const after = await ok("/dashboard");
    assert.ok(after.payments.some((payment) => payment.table === 0 && payment.amount === pickup.total));
    await fails(`/pickup/ord_nothing`, { as: null }, 404);
  });

  test("a pharmacy receives prescription photos; others refuse them", async () => {
    const pharmacy = `${base}/api/restaurants/pharmacie-hamra`;
    const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])], { type: "image/jpeg" });
    const form = (fields) => {
      const data = new FormData();
      for (const [key, value] of Object.entries(fields)) {
        data.set(key, value);
      }
      return data;
    };
    await fails(`${pharmacy}/prescriptions`, { method: "POST", form: form({ name: "Nour", phone: newPhone() }), as: null });
    const sent = await ok(`${pharmacy}/prescriptions`, { method: "POST", form: form({ name: "Nour", phone: newPhone(), note: "Generic is fine", file: jpeg }), as: null });
    assert.equal(sent.request.status, "new");
    await fails("/prescriptions", { method: "POST", form: form({ name: "Nour", phone: newPhone(), file: jpeg }), as: null }, 403);

    const pharmacist = await signIn("/api/auth/login", { email: "maya@pharmaciehamra.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" });
    const inbox = await ok(`${pharmacy}/inbox`, { as: pharmacist });
    const request = inbox.prescriptions.find((entry) => entry.id === sent.request.id);
    assert.match(request.whatsapp, /^https:\/\/wa\.me\//);
    assert.match(request.photo, /^\/api\/media\//);
    await ok(`${pharmacy}/prescriptions/${request.id}`, { method: "PATCH", body: { status: "ready" }, as: pharmacist });
    await fails(`${pharmacy}/inbox`, {}, 403);
  });

  test("back in stock: guests ask, the owner restocks, the WhatsApp message is ready", async () => {
    await fails("/stock-alerts", { method: "POST", body: { itemId: "ayran", name: "Dana", phone: newPhone() }, as: null });
    await ok("/menu/items/ayran", { method: "PATCH", body: { available: false } });
    const phone = newPhone();
    await ok("/stock-alerts", { method: "POST", body: { itemId: "ayran", name: "Dana", phone, locale: "en" }, as: null });
    assert.ok((await ok("/inbox")).stockAlerts.some((alert) => alert.itemId === "ayran"));
    await ok("/menu/items/ayran", { method: "PATCH", body: { available: true } });
    const { messages } = await ok("/customers");
    const message = messages.find((entry) => entry.kind === "back_in_stock" && entry.customerName === "Dana");
    assert.ok(message, "the message is in the outbox");
    assert.match(message.body, /back in stock/);
    assert.ok(!(await ok("/inbox")).stockAlerts.some((alert) => alert.itemId === "ayran"));
  });

  test("products have barcodes", async () => {
    const pharmacy = await ok(`${base}/api/restaurants/pharmacie-hamra`, { as: null });
    assert.equal(pharmacy.items.find((item) => item.id === "vitamin-d").barcode, "5000158100657");
  });
});

describe("platform", () => {
  test("Discover lists open businesses with their offers, not expired ones", async () => {
    const { entries } = await ok(`${base}/api/discover`, { as: null });
    const slugs = entries.map((entry) => entry.slug);
    assert.ok(slugs.includes("beit-beirut") && slugs.includes("pharmacie-hamra"));
    assert.ok(!slugs.includes("furn-el-saha"), "expired trials are hidden");
    assert.equal(entries[0].offers.length > 0, true, "best deals first");
    const pharmacies = await ok(`${base}/api/discover?type=pharmacy`, { as: null });
    assert.deepEqual(pharmacies.entries.map((entry) => entry.slug), ["pharmacie-hamra"]);
    assert.equal((await ok(`${base}/api/discover?q=gemmayze`, { as: null })).entries[0].slug, "najmeh-coffee");
  });

  test("a business signs up on its own with a referral code; the referrer gets a free month when it pays", async () => {
    const name = `Test Cafe ${Date.now()}`;
    await fails(`${base}/api/signup`, { method: "POST", body: { name, type: "cafe", ownerName: "Tony", email: `t${Date.now()}@x.demo`, password: "short" }, as: null });
    await fails(`${base}/api/signup`, { method: "POST", body: { name, type: "cafe", ownerName: "Tony", email: `t${Date.now()}@x.demo`, password: "long enough", referralCode: "NOPE00" }, as: null });
    const response = await fetch(`${base}/api/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type: "cafe", ownerName: "Tony", email: `tony${Date.now()}@cafe.demo`, password: "long enough", referralCode: "beirut" }),
    });
    assert.equal(response.status, 200);
    const { slug: newSlug } = await response.json();
    const cookie = response.headers.get("set-cookie").split(";")[0];
    const dashboard = await ok(`${base}/api/restaurants/${newSlug}/dashboard`, { as: cookie });
    assert.equal(dashboard.restaurant.access.status, "trial");
    assert.equal(dashboard.restaurant.access.planId, "pro");
    assert.equal((await ok("/growth")).referral.referred.some((entry) => entry.name.en === name), true);

    if (superPassword) {
      const admin = await signIn("/api/auth/admin-login", { password: superPassword });
      const before = (await ok(`${base}/api/admin/entities/beit-beirut`, { as: admin })).subscription.currentPeriodEnd;
      await ok(`${base}/api/admin/entities/${newSlug}/payments`, { method: "POST", body: { planId: "pro", cycle: "monthly" }, as: admin });
      const after = (await ok(`${base}/api/admin/entities/beit-beirut`, { as: admin })).subscription.currentPeriodEnd;
      const days = (new Date(after) - new Date(before)) / 86400000;
      assert.ok(days >= 28 && days <= 31, `free month added (${days} days)`);
      await ok(`${base}/api/admin/entities/${newSlug}/payments`, { method: "POST", body: { planId: "pro", cycle: "monthly" }, as: admin });
      assert.equal((await ok(`${base}/api/admin/entities/beit-beirut`, { as: admin })).subscription.currentPeriodEnd, after, "only once");
      await ok(`${base}/api/admin/entities/${newSlug}`, { method: "DELETE", as: admin });
    }
  });

  test("plans include the new features", async () => {
    const { plans } = await ok(`${base}/api/plans`, { as: null });
    const features = Object.fromEntries(plans.map((plan) => [plan.id, plan.features]));
    assert.ok(features.starter.includes("pickup"));
    assert.ok(features.pro.includes("reservations") && features.pro.includes("promotions"));
    assert.ok(!features.pro.includes("gift_cards") && features.premium.includes("gift_cards"));
  });
});

test("new pages load", async () => {
  for (const path of [
    "/discover",
    "/wallet",
    "/signup",
    "/r/beit-beirut/book",
    "/r/beit-beirut/gift",
    "/r/beit-beirut/pickup",
    "/r/pharmacie-hamra/prescription",
    "/dashboard/beit-beirut/staff",
    "/dashboard/beit-beirut/growth",
    "/dashboard/beit-beirut/bookings",
    "/dashboard/beit-beirut/inbox",
  ]) {
    const response = await call(`${base}${path}`, { as: null });
    assert.equal(response.status, 200, path);
  }
});

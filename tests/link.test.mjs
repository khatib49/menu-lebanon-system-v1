/**
 * API tests of the public menu link (Instagram / WhatsApp), takeaway from it, paying with Whish by
 * hand (the owner confirms) and the "while you wait" mini games. Uses tables 3 and 5 of the demo.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { base, call, clear, fails, newPhone, ok, order } from "./helpers.mjs";

const takeaway = (body) => ok("/pickup", { method: "POST", body: { name: "Rana", phone: newPhone(), lines: [{ itemId: "hummus", quantity: 2 }], ...body }, as: null });

describe("public menu link", () => {
  test("tawla.app/<slug> serves the menu with a share preview; a wrong link shows not found", async () => {
    const page = await fetch(`${base}/beit-beirut`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Beit Beirut/);
    assert.match(html, /property="og:image"[^>]+opengraph-image/);
    assert.match(html, /property="og:title"/);
    const image = await fetch(`${base}/beit-beirut/opengraph-image`);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");
    // Streamed pages start with 200: a wrong link shows the not-found page, kept out of search results.
    const missing = await (await fetch(`${base}/no-such-business-here`)).text();
    assert.match(missing, /could not be found/);
    assert.match(missing, /name="robots" content="noindex"/);
  });

  test("a business cannot take the name of an app page as its link", async () => {
    await fails(`${base}/api/signup`, {
      method: "POST",
      body: { name: "Dashboard", type: "cafe", ownerName: "Tony", email: `dash${Date.now()}@x.demo`, password: "long enough" },
      as: null,
    });
  });
});

describe("takeaway from the link", () => {
  test("a cash takeaway is tagged, has its pick-up time and is paid in cash when collected", async () => {
    const at = new Date(Date.now() + 45 * 60 * 1000).toISOString();
    const { order: placed, whish } = await takeaway({ payWith: "cash", fromLink: true, at });
    assert.equal(whish, undefined);
    assert.equal(placed.table, 0);
    assert.equal(placed.fromLink, true);
    assert.equal(placed.pickup.at, at);
    assert.deepEqual({ method: placed.payment.method, status: placed.payment.status }, { method: "cash", status: "unpaid" });

    const dashboard = await ok("/dashboard");
    assert.ok(dashboard.orders.some((entry) => entry.id === placed.id && entry.pickup && entry.fromLink));
    assert.ok((await ok("/inbox")).pickups.some((entry) => entry.id === placed.id));

    for (const status of ["preparing", "ready", "served"]) {
      await ok(`/orders/${placed.id}`, { method: "PATCH", body: { status } });
    }
    const { payments } = await ok("/dashboard");
    assert.equal(payments.find((payment) => payment.table === 0 && payment.amount === placed.total)?.method, "cash");
  });

  test("bad payment choices and Whish at a business without a Whish number are refused", async () => {
    await fails("/pickup", { method: "POST", body: { name: "Rana", phone: newPhone(), lines: [{ itemId: "hummus", quantity: 1 }], payWith: "bitcoin" }, as: null });
    await fails(`${base}/api/restaurants/najmeh-coffee/pickup`, {
      method: "POST",
      body: { name: "Rana", phone: newPhone(), lines: [{ itemId: (await ok(`${base}/api/restaurants/najmeh-coffee`, { as: null })).items[0].id, quantity: 1 }], payWith: "whish" },
      as: null,
    });
  });
});

describe("paying with Whish by hand", () => {
  test("takeaway: the guest sees where to send, says they sent it, the owner confirms or rejects", async () => {
    const { order: placed, whish } = await takeaway({ payWith: "whish", fromLink: true });
    assert.equal(whish.mode, "manual");
    assert.equal(whish.number, "+96170000001");
    assert.equal(whish.amount, placed.total);
    assert.match(whish.reference, new RegExp(`^P${placed.number}-[A-Z0-9]{4}$`));
    assert.equal((await ok(`/pickup/${placed.id}`, { as: null })).whish.reference, whish.reference);

    await fails(`/whish/${placed.id}`, { method: "POST", body: { decision: "confirm" } }, 400);
    const sent = await ok(`/pickup/${placed.id}/whish`, { method: "POST", as: null });
    assert.equal(sent.order.payment.status, "awaiting");

    const dashboard = await ok("/dashboard");
    const entry = dashboard.whish.find((candidate) => candidate.id === placed.id);
    assert.deepEqual({ kind: entry.kind, reference: entry.reference, total: entry.total }, { kind: "order", reference: whish.reference, total: placed.total });
    assert.ok(dashboard.stats.whishToConfirm >= 1);

    await fails(`/whish/${placed.id}`, { method: "POST", body: { decision: "confirm" }, as: null }, 401);
    await fails(`/whish/${placed.id}`, { method: "POST", body: { decision: "maybe" } });
    const confirmed = await ok(`/whish/${placed.id}`, { method: "POST", body: { decision: "confirm" } });
    assert.equal(confirmed.order.payment.status, "confirmed");
    await fails(`/whish/${placed.id}`, { method: "POST", body: { decision: "reject" } });
    assert.ok(!(await ok("/dashboard")).whish.some((candidate) => candidate.id === placed.id));

    for (const status of ["preparing", "ready", "served"]) {
      await ok(`/orders/${placed.id}`, { method: "PATCH", body: { status } });
    }
    const { payments } = await ok("/dashboard");
    assert.equal(payments[0].method, "whish", "collected and paid by the confirmed Whish transfer");

    const other = (await takeaway({ payWith: "whish" })).order;
    await ok(`/pickup/${other.id}/whish`, { method: "POST", as: null });
    const rejected = await ok(`/whish/${other.id}`, { method: "POST", body: { decision: "reject" } });
    assert.equal(rejected.order.payment.status, "rejected");
    await ok(`/orders/${other.id}`, { method: "PATCH", body: { status: "cancelled" } });
  });

  test("table: a Whish share is held back until confirmed, and only counts once the owner confirms", async () => {
    await clear(3);
    await order(3, [{ itemId: "hummus", quantity: 4 }]);
    const { bill } = await ok("/tables/3/bill", { as: null });
    const total = bill.summary.total;
    const share = Math.round((total / 2) * 100) / 100;

    const started = await ok("/tables/3/bill/payments", { method: "POST", body: { splitMode: "custom", amount: share, method: "whish", tip: 1 }, as: null });
    assert.equal(started.pending.status, "unsent");
    assert.equal(started.whish.amount, Math.round((share + 1) * 100) / 100, "the guest sends the share and the tip");
    assert.match(started.whish.reference, /^T3-/);
    assert.equal(started.bill.summary.awaiting, 0, "not held until sent");
    assert.ok(!(await ok("/dashboard")).whish.some((entry) => entry.id === started.pending.id), "the owner only sees sent ones");

    const sent = await ok(`/tables/3/bill/pending/${started.pending.id}`, { method: "POST", as: null });
    assert.equal(sent.pending.status, "awaiting");
    assert.equal(sent.bill.summary.awaiting, share);
    assert.equal(sent.bill.summary.paid, 0);

    // Someone else at the table can only pay what is not held back.
    await fails("/tables/3/bill/payments", { method: "POST", body: { splitMode: "custom", amount: total, method: "card", tip: 0 }, as: null });
    const second = await ok("/tables/3/bill/payments", { method: "POST", body: { splitMode: "full", method: "whish", tip: 0 }, as: null });
    assert.equal(second.pending.amount, Math.round((total - share) * 100) / 100);
    const third = await ok("/tables/3/bill/payments", { method: "POST", body: { splitMode: "full", method: "whish", tip: 0 }, as: null });
    await ok(`/tables/3/bill/pending/${second.pending.id}`, { method: "POST", as: null });
    await fails(`/tables/3/bill/pending/${third.pending.id}`, { method: "POST", as: null });

    await fails(`/whish/${third.pending.id}`, { method: "POST", body: { decision: "confirm" } });
    const rejected = await ok(`/whish/${second.pending.id}`, { method: "POST", body: { decision: "reject" } });
    assert.equal(rejected.bill.summary.awaiting, share);
    const confirmed = await ok(`/whish/${started.pending.id}`, { method: "POST", body: { decision: "confirm" } });
    assert.equal(confirmed.pending.status, "confirmed");
    assert.equal(confirmed.bill.summary.paid, share);
    assert.equal(confirmed.bill.summary.tips, 1);
    assert.equal(confirmed.bill.status, "open");
    const pending = (await ok(`/tables/3/bill/pending/${started.pending.id}`, { as: null })).pending;
    assert.equal(confirmed.bill.payments.find((payment) => payment.id === pending.paymentId).method, "whish");

    const rest = await ok("/tables/3/bill/payments", { method: "POST", body: { splitMode: "full", method: "card", tip: 0 }, as: null });
    assert.equal(rest.bill.status, "paid");
    await clear(3);
  });

  test("paying for chosen dishes with Whish holds those dishes", async () => {
    await clear(5);
    await order(5, [{ itemId: "hummus", quantity: 1 }, { itemId: "tabbouleh", quantity: 1 }]);
    const { bill } = await ok("/tables/5/bill", { as: null });
    const hummus = bill.lines.find((line) => line.itemId === "hummus");
    const started = await ok("/tables/5/bill/payments", { method: "POST", body: { splitMode: "items", lines: [{ lineId: hummus.id, quantity: 1 }], method: "whish", tip: 0 }, as: null });
    await ok(`/tables/5/bill/pending/${started.pending.id}`, { method: "POST", as: null });
    await fails("/tables/5/bill/payments", { method: "POST", body: { splitMode: "items", lines: [{ lineId: hummus.id, quantity: 1 }], method: "card", tip: 0 }, as: null });
    const confirmed = await ok(`/whish/${started.pending.id}`, { method: "POST", body: { decision: "confirm" } });
    assert.equal(confirmed.bill.lines.find((line) => line.id === hummus.id).paidQuantity, 1);
    await clear(5);
  });

  test("the owner sets the Whish number, name and QR code; a wrong number is refused", async () => {
    await fails("/settings", { method: "PATCH", body: { options: { whish: { number: "12" } } } });
    await fails("/settings", { method: "PATCH", body: { options: { whish: { number: "70 111 222", qr: "javascript:alert(1)" } } } });
    const saved = await ok("/settings", { method: "PATCH", body: { options: { whish: { number: "70 111 222", name: "Beit Beirut SAL", qr: "/photos/hummus.jpg" } } } });
    assert.deepEqual(saved.options.whish, { number: "+96170111222", name: "Beit Beirut SAL", qr: "/photos/hummus.jpg" });
    const cleared = await ok("/settings", { method: "PATCH", body: { options: { whish: "" } } });
    assert.equal(cleared.options.whish, undefined);
    // Without a number, Whish at the table is the simulated payment again.
    await clear(5);
    await order(5, [{ itemId: "hummus", quantity: 1 }]);
    const direct = await ok("/tables/5/bill/payments", { method: "POST", body: { splitMode: "full", method: "whish", tip: 0 }, as: null });
    assert.equal(direct.payment.method, "whish");
    await clear(5);
    await ok("/settings", { method: "PATCH", body: { options: { whish: { number: "+96170000001", name: "Beit Beirut" } } } });
  });
});

describe("mini games", () => {
  test("the owner turns the games on or off and sets the winning score", async () => {
    await fails("/settings", { method: "PATCH", body: { options: { games: { stampScore: 3 } } } });
    const off = await ok("/settings", { method: "PATCH", body: { options: { games: { enabled: false } } } });
    assert.equal(off.options.games.enabled, false);
    assert.equal(off.options.games.stampScore, 15, "the score is kept");
    assert.equal((await ok("", { as: null })).options.games.enabled, false);
    const on = await ok("/settings", { method: "PATCH", body: { options: { games: { enabled: true, stampScore: 20 } } } });
    assert.deepEqual(on.options.games, { enabled: true, stampScore: 20 });
    const noPrize = await ok("/settings", { method: "PATCH", body: { options: { games: { stampScore: null } } } });
    assert.equal(noPrize.options.games.stampScore, undefined);
    await ok("/settings", { method: "PATCH", body: { options: { games: { enabled: true, stampScore: 15 } } } });
  });

  test("a winning score while waiting for an order gives one stamp per order", async () => {
    const { order: placed } = await takeaway({ payWith: "cash" });
    const phone = newPhone();
    const claim = (body) => call("/games/stamp", { method: "POST", body: { orderId: placed.id, game: "kaak-stack", score: 15, phone, name: "Rana", locale: "en", ...body }, as: null });
    assert.equal((await claim({ score: 14 })).status, 400);
    assert.equal((await claim({ game: "space-blaster" })).status, 400);
    assert.equal((await claim({ orderId: "ord_nope" })).status, 400);
    assert.equal((await claim({ phone: "12" })).status, 400);
    const won = await claim({});
    assert.equal(won.status, 200, JSON.stringify(won.data));
    assert.equal(won.data.stamps, 1);
    assert.equal((await claim({ game: "olive-trail", score: 40 })).status, 400, "once per order");
    await ok(`/orders/${placed.id}`, { method: "PATCH", body: { status: "cancelled" } });
  });

  test("the games page loads; it is closed when the owner turned the games off", async () => {
    assert.equal((await fetch(`${base}/r/beit-beirut/play`)).status, 200);
    const pharmacy = await ok(`${base}/api/restaurants/pharmacie-hamra`, { as: null });
    assert.equal(pharmacy.options.games.enabled, false, "off by default for pharmacies");
  });
});

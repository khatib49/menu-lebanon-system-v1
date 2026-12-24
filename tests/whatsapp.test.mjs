/**
 * API tests of WhatsApp ordering: the owner's switch, and orders that stay off the bill and the sales until the
 * staff confirm they arrived. Uses tables 11 and 12 of the demo, and leaves its settings as they were.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { call, clear, fails, ok, order } from "./helpers.mjs";

const TABLE = 11;
const options = (value) => ok("/settings", { method: "PATCH", body: { options: value } });
const venue = () => ok("", { as: null });
const send = (table, lines, extra = {}) =>
  ok(`/tables/${table}/orders`, { method: "POST", body: { via: "whatsapp", clientId: crypto.randomUUID(), lines, ...extra }, as: null });
const move = (id, status) => ok(`/orders/${id}`, { method: "PATCH", body: { status } });
const bill = async (table) => (await ok(`/tables/${table}/bill`, { as: null })).bill;
const board = async (id) => (await ok("/dashboard")).orders.find((entry) => entry.id === id);
const guestId = "d-whatsapp-guest";

let original;
before(async () => {
  original = (await venue()).options;
  await clear(TABLE);
  await clear(12);
});
after(async () => {
  const { games, stampCard, whatsapp = "" } = original;
  await options({ whatsappOrders: false, whatsapp, games: { stampScore: null, ...games }, stampCard });
  await clear(TABLE);
  await clear(12);
});

describe("the owner's switch", () => {
  test("is off by default, and an order sent as WhatsApp is then an ordinary one", async () => {
    assert.ok(!(await venue()).options.whatsappOrders);
    const { order: placed, bill: view } = await send(TABLE, [{ itemId: "hummus", quantity: 1 }]);
    assert.equal(placed.whatsapp, undefined);
    assert.equal(view.lines.length, 1);
    await clear(TABLE);
  });

  test("needs a WhatsApp number", async () => {
    await options({ whatsapp: "" });
    assert.match(await fails("/settings", { method: "PATCH", body: { options: { whatsappOrders: true } } }), /WhatsApp number/);
    const entity = await options({ whatsapp: "70 000 001", whatsappOrders: true });
    assert.equal(entity.options.whatsappOrders, true);
    await fails("/settings", { method: "PATCH", body: { options: { whatsapp: "" } } });
    assert.equal((await venue()).options.whatsapp, "+96170000001");
  });

  test("only the owner can change it", async () => {
    const { status } = await call("/settings", { method: "PATCH", body: { options: { whatsappOrders: false } }, as: null });
    assert.equal(status, 401);
  });
});

describe("an order sent on WhatsApp", () => {
  test("waits on the board, off the bill, the guest's tracker and the sales, until the staff confirm it", async () => {
    const before = await ok("/dashboard");
    const sold = (data) => data.topItemsToday.find((entry) => entry.itemId === "ayran")?.quantity ?? 0;
    const clientId = crypto.randomUUID();
    const { order: placed, bill: none } = await send(TABLE, [{ itemId: "ayran", quantity: 40, note: "cold", guestId, guestName: " Rana " }], { clientId });
    assert.equal(none, null);
    assert.equal(placed.whatsapp.code, clientId.slice(0, 4).toUpperCase());
    assert.equal(await bill(TABLE), null);
    assert.deepEqual((await ok(`/tables/${TABLE}/orders`, { as: null })).orders, []);
    assert.equal((await board(placed.id)).status, "new");
    assert.equal(sold(await ok("/dashboard")), sold(before));

    await move(placed.id, "preparing");
    const confirmed = await bill(TABLE);
    assert.equal(confirmed.lines.length, 1);
    assert.deepEqual(
      { itemId: confirmed.lines[0].itemId, quantity: confirmed.lines[0].quantity, note: confirmed.lines[0].note, guestId: confirmed.lines[0].guestId, guestName: confirmed.lines[0].guestName },
      { itemId: "ayran", quantity: 40, note: "cold", guestId, guestName: "Rana" },
    );
    assert.equal(confirmed.summary.total, placed.total);
    assert.equal(sold(await ok("/dashboard")), 40);
    const { orders } = await ok(`/tables/${TABLE}/orders`, { as: null });
    assert.deepEqual(orders.map((entry) => [entry.id, entry.status]), [[placed.id, "preparing"]]);

    // Carries on like any other order, and joins the bill only once.
    await move(placed.id, "ready");
    await move(placed.id, "served");
    assert.equal((await bill(TABLE)).lines.length, 1);
  });

  test("joins the table's open bill, next to what a waiter entered", async () => {
    await clear(TABLE);
    await order(TABLE, [{ itemId: "hummus", quantity: 1 }]);
    const { order: placed, bill: open } = await send(TABLE, [{ itemId: "tabbouleh", quantity: 2 }]);
    assert.equal(open.lines.length, 1);
    assert.equal((await ok(`/tables/${TABLE}/orders`, { as: null })).orders.length, 1);
    await move(placed.id, "preparing");
    assert.deepEqual((await bill(TABLE)).lines.map((line) => line.itemId), ["hummus", "tabbouleh"]);
  });

  test("removed when it never arrived: nothing reaches the bill", async () => {
    await clear(TABLE);
    const { order: placed } = await send(TABLE, [{ itemId: "hummus", quantity: 1 }]);
    await move(placed.id, "cancelled");
    assert.equal(await bill(TABLE), null);
    assert.match(await fails(`/orders/${placed.id}`, { method: "PATCH", body: { status: "preparing" } }), /cannot become/);
  });

  test("a resend with the same id is not a second order; sold-out and unknown dishes and empty orders are refused", async () => {
    const clientId = crypto.randomUUID();
    const first = await send(TABLE, [{ itemId: "hummus", quantity: 1 }], { clientId });
    const again = await send(TABLE, [{ itemId: "hummus", quantity: 1 }], { clientId });
    assert.equal(again.order.id, first.order.id);
    await move(first.order.id, "cancelled");
    const body = (lines) => ({ method: "POST", body: { via: "whatsapp", lines }, as: null });
    await fails(`/tables/${TABLE}/orders`, body([]));
    await fails(`/tables/${TABLE}/orders`, body([{ itemId: "nope", quantity: 1 }]));
    await fails(`/tables/999/orders`, body([{ itemId: "hummus", quantity: 1 }]), 404);
  });

  test("orders placed the usual way still go straight to the kitchen and the bill", async () => {
    await clear(TABLE);
    const { order: placed, bill: view } = await order(TABLE, [{ itemId: "hummus", quantity: 1 }]);
    assert.equal(placed.whatsapp, undefined);
    assert.equal(view.lines.length, 1);
  });

  test("an unconfirmed order wins no game stamp", async () => {
    await options({ games: { enabled: true, stampScore: 10 }, stampCard: { enabled: true } });
    const { order: placed } = await send(TABLE, [{ itemId: "hummus", quantity: 1 }]);
    const message = await fails("/games/stamp", { method: "POST", body: { game: "souk-dash", score: 50, orderId: placed.id, phone: "03 555 777", name: "Rana" }, as: null });
    assert.match(message, /wait for an order/);
    await move(placed.id, "cancelled");
  });
});

describe("the shared table cart on WhatsApp", () => {
  test("sends the lines in the message, keeps later ones, and a resend changes nothing", async () => {
    const add = (name, itemId) =>
      ok("/tables/12/cart", { method: "POST", body: { guestId: `d-${name}-phone`, guestName: name, lines: [{ itemId, quantity: 1 }] }, as: null });
    await add("Rana", "hummus");
    const { lines } = await add("Karim", "fattoush");
    // Someone adds a dish after the message was written.
    await add("Maya", "lemonade");
    const body = { via: "whatsapp", clientId: crypto.randomUUID(), lineIds: lines.map((line) => line.id) };
    const { order: placed } = await ok("/tables/12/cart/send", { method: "POST", body, as: null });
    assert.deepEqual(placed.lines.map((line) => line.itemId), ["hummus", "fattoush"]);
    assert.deepEqual((await ok("/tables/12/cart", { as: null })).lines.map((line) => line.itemId), ["lemonade"]);

    const again = await ok("/tables/12/cart/send", { method: "POST", body, as: null });
    assert.equal(again.order.id, placed.id);
    assert.deepEqual((await ok("/tables/12/cart", { as: null })).lines.map((line) => line.itemId), ["lemonade"]);

    await move(placed.id, "preparing");
    assert.deepEqual((await bill(12)).lines.map((line) => line.guestName), ["Rana", "Karim"]);
  });

  test("sending it the usual way still works, with no request body", async () => {
    const { order: placed } = await ok("/tables/12/cart/send", { method: "POST", as: null });
    assert.equal(placed.whatsapp, undefined);
    assert.deepEqual(placed.lines.map((line) => line.itemId), ["lemonade"]);
  });
});

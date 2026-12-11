/**
 * API tests of takeaway choices (options and kitchen notes on every line) and the owner's takeaway rules:
 * kitchen time, hours, pause, minimum order, pick-up instructions and car pick-up. Each test puts the
 * settings back as it found them.
 */
import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { call, fails, newPhone, ok } from "./helpers.mjs";

const pickup = (body, as = null) =>
  call("/pickup", { method: "POST", body: { name: "Rana", phone: newPhone(), lines: [{ itemId: "hummus", quantity: 2 }], ...body }, as });
const setTakeaway = (takeaway) => ok("/settings", { method: "PATCH", body: { options: { takeaway } } });
const defaults = { prepMinutes: 20, slotMinutes: 15, hours: null, paused: false, minOrder: null, instructions: "", curbside: false };
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60 * 1000).toISOString();

/** Beirut hour now, to build takeaway hours that are certainly closed (or open) right now. */
function beirutHour() {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
}
const clock = (hour) => `${String((hour + 24) % 24).padStart(2, "0")}:00`;

afterEach(() => setTakeaway(defaults));

describe("takeaway choices", () => {
  test("options, extras and kitchen notes reach the kitchen and are priced", async () => {
    const { status, data } = await pickup({
      lines: [
        { itemId: "mixed-grill", quantity: 1, optionIds: ["large"], note: "well done" },
        { itemId: "falafel", quantity: 2, optionIds: ["garlic", "fries"], note: "no tomato" },
        { itemId: "batata-harra", quantity: 1, optionIds: ["hot"] },
      ],
    });
    assert.equal(status, 200, JSON.stringify(data));
    const [grill, falafel, batata] = data.order.lines;
    assert.deepEqual(grill.modifiers.map((name) => name.en), ["Large"]);
    assert.equal(grill.note, "well done");
    assert.deepEqual(falafel.modifiers.map((name) => name.en), ["Extra garlic", "Fries inside"]);
    assert.equal(falafel.note, "no tomato");
    assert.equal(falafel.unitPrice, 3.5 + 1.5);
    assert.deepEqual(batata.modifiers.map((name) => name.en), ["Hot"]);
    const dashboard = await ok("/dashboard");
    const onBoard = dashboard.orders.find((entry) => entry.id === data.order.id);
    assert.equal(onBoard.lines[1].note, "no tomato");
  });

  test("a dish that needs a choice can't be ordered without it", async () => {
    const { status, data } = await pickup({ lines: [{ itemId: "mixed-grill", quantity: 1 }] });
    assert.equal(status, 400);
    assert.match(data.message, /Choose Portion/);
  });
});

describe("the owner's takeaway rules", () => {
  test("settings are checked, saved and shown to guests", async () => {
    await fails("/settings", { method: "PATCH", body: { options: { takeaway: { prepMinutes: 2 } } } });
    await fails("/settings", { method: "PATCH", body: { options: { takeaway: { slotMinutes: 20 } } } });
    await fails("/settings", { method: "PATCH", body: { options: { takeaway: { hours: { from: "25:00", to: "23:00" } } } } });
    await fails("/settings", { method: "PATCH", body: { options: { takeaway: { minOrder: -5 } } } });
    const saved = await setTakeaway({ prepMinutes: 30, slotMinutes: 30, hours: { from: "11:00", to: "02:00" }, minOrder: 12, instructions: "Side door", curbside: true });
    assert.deepEqual(saved.options.takeaway, { prepMinutes: 30, slotMinutes: 30, hours: { from: "11:00", to: "02:00" }, paused: false, minOrder: 12, instructions: "Side door", curbside: true });
    const guestView = await ok("", { as: null });
    assert.equal(guestView.options.takeaway.instructions, "Side door");
    // Saving another part of the settings leaves takeaway alone.
    const other = await ok("/settings", { method: "PATCH", body: { options: { coalService: true } } });
    assert.equal(other.options.takeaway.minOrder, 12);
    const cleared = await setTakeaway({ hours: null, minOrder: null, instructions: "" });
    assert.equal(cleared.options.takeaway.hours, undefined);
    assert.equal(cleared.options.takeaway.minOrder, undefined);
    assert.equal(cleared.options.takeaway.instructions, undefined);
  });

  test("only the owner changes them", async () => {
    const { status } = await call("/settings", { method: "PATCH", body: { options: { takeaway: { paused: true } } }, as: null });
    assert.equal(status, 401);
  });

  test("a paused takeaway refuses orders until it is resumed", async () => {
    await setTakeaway({ paused: true });
    const paused = await pickup({});
    assert.equal(paused.status, 409);
    assert.match(paused.data.message, /paused/);
    await setTakeaway({ paused: false });
    assert.equal((await pickup({})).status, 200);
  });

  test("the pick-up time respects the kitchen time", async () => {
    await setTakeaway({ prepMinutes: 45 });
    const tooSoon = await pickup({ at: inMinutes(20) });
    assert.equal(tooSoon.status, 400);
    assert.match(tooSoon.data.message, /45 minutes/);
    const fine = await pickup({ at: inMinutes(50) });
    assert.equal(fine.status, 200);
    const asap = await pickup({});
    assert.ok(asap.data.order.etaMinutes >= 45, "ASAP waits at least the kitchen time");
  });

  test("outside the takeaway hours, ASAP is refused but a time within the hours works", async () => {
    const hour = beirutHour();
    await setTakeaway({ hours: { from: clock(hour + 2), to: clock(hour + 5) } });
    const asap = await pickup({});
    assert.equal(asap.status, 400);
    assert.match(asap.data.message, /closed now/);
    const outside = await pickup({ at: inMinutes(60) });
    assert.equal(outside.status, 400);
    assert.match(outside.data.message, /within the takeaway hours/);
    const inside = await pickup({ at: inMinutes(3 * 60) });
    assert.equal(inside.status, 200, JSON.stringify(inside.data));
  });

  test("the minimum order", async () => {
    await setTakeaway({ minOrder: 25 });
    const small = await pickup({});
    assert.equal(small.status, 400);
    assert.match(small.data.message, /minimum takeaway order is \$25\.00/);
    const big = await pickup({ lines: [{ itemId: "mezze-for-two", quantity: 2 }] });
    assert.equal(big.status, 200, JSON.stringify(big.data));
  });

  test("car pick-up: only where offered, and the guest can say they are outside", async () => {
    const refused = await pickup({ car: "White Kia" });
    assert.equal(refused.status, 400);
    await setTakeaway({ curbside: true });
    assert.equal((await pickup({ car: "x" })).status, 400);
    const { data } = await pickup({ car: "White Kia, 123456" });
    assert.equal(data.order.pickup.car, "White Kia, 123456");
    const arrived = await ok(`/pickup/${data.order.id}/arrived`, { method: "POST", as: null });
    assert.ok(arrived.order.pickup.arrivedAt);
    const dashboard = await ok("/dashboard");
    assert.ok(dashboard.orders.find((entry) => entry.id === data.order.id).pickup.arrivedAt);
    // At the counter there is no car to come out to.
    const counter = await pickup({});
    await fails(`/pickup/${counter.data.order.id}/arrived`, { method: "POST", as: null });
  });
});

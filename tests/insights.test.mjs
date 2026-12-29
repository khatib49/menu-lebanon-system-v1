/**
 * Tests of the owner's insights page: its figures (lib/insights.ts), Beirut days and hours (lib/beirut.ts, and the
 * owner assistant's snapshot in lib/analytics.ts), and how opened dishes are counted (lib/dish-views.ts). These run
 * the files directly, some with a small stand-in for lib/store.ts. The last part needs the running server.
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { base, call, fails, ok, ownerCookie } from "./helpers.mjs";

// The live server's clock is UTC: Beirut's hours must come out right there.
process.env.TZ = "UTC";

const folder = await mkdtemp(join(tmpdir(), "tawla-insights-"));
after(() => rm(folder, { recursive: true, force: true }));
for (const name of ["beirut", "menu", "insights", "analytics", "demo-slug", "dish-views"]) {
  const source = await readFile(new URL(`../lib/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  await writeFile(join(folder, `${name}.mjs`), outputText.replace(/from "\.\/([\w-]+)"/g, 'from "./$1.mjs"'));
}
await writeFile(
  join(folder, "store.mjs"),
  `export const venues = new Map();
   export const features = new Set(["ordering"]);
   export class StoreError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
   export const getPlatform = () => ({ venues });
   export const getStore = (slug) => venues.get(slug);
   export const getRestaurant = (slug) => venues.get(slug).entity;
   export const getAccess = () => ({ features: [...features] });
   export const roundMoney = (value) => Math.round(value * 100) / 100;
   export const summarizeItemSales = () => [];`,
);
const load = (name) => import(pathToFileURL(join(folder, `${name}.mjs`)).href);
const { addDaysTo, beirutDate, beirutTime, startOfBeirutDay } = await load("beirut");
const { buildInsights } = await load("insights");
const { buildBusinessSnapshot } = await load("analytics");
const { dishViews, recordDishView, saveDueViews } = await load("dish-views");
const stub = await load("store");

const text = (en) => ({ ar: `${en} بالعربي`, en });
const dish = (id, more = {}) => ({ id, name: text(id), emoji: "🍽️", price: 10, available: true, categoryId: "all", ...more });
const menu = (...items) => ({ items });
/** An order at a Beirut day and hour (winter, 2 hours ahead of UTC). */
const orderAt = (date, hour, dishes = { hummus: 1 }, more = {}) => {
  const lines = Object.entries(dishes).map(([itemId, quantity]) => ({ itemId, name: text(itemId), modifiers: [], unitPrice: 10, quantity }));
  return { status: "served", lines, total: lines.reduce((sum, line) => sum + line.quantity * 10, 0), createdAt: new Date(startOfBeirutDay(date).getTime() + hour * 3600_000).toISOString(), ...more };
};
const now = new Date("2026-12-24T16:00:00Z"); // 18:00 on a Thursday in Beirut
const today = "2026-12-24";
const daysAgo = (days) => addDaysTo(today, -days);
const insights = (orders, { items = [dish("hummus")], period = 30, views, unconfirmedAt = [], at = now } = {}) => buildInsights({ restaurant: menu(...items), orders, unconfirmedAt, views }, period, at);
const many = (count, date, hour, dishes) => Array.from({ length: count }, () => orderAt(date, hour, dishes));

describe("Beirut days and hours", () => {
  test("an evening order in UTC belongs to the next Beirut day, in winter and in summer", () => {
    assert.deepEqual(beirutTime(new Date("2026-12-24T22:30:00Z")), { date: "2026-12-25", hour: 0, day: 5 });
    assert.deepEqual(beirutTime(new Date("2026-07-01T21:30:00Z")), { date: "2026-07-02", hour: 0, day: 4 });
  });

  test("a day starts at its first moment, also when the clocks change at midnight", () => {
    for (const date of ["2026-12-24", "2026-07-01", "2026-03-28", "2026-03-29", "2026-03-30", "2026-10-24", "2026-10-25", "2026-10-26"]) {
      const start = startOfBeirutDay(date);
      assert.equal(beirutDate(start), date);
      assert.equal(beirutDate(new Date(start.getTime() - 1)), addDaysTo(date, -1));
    }
  });

  test("the owner assistant reads the same Beirut hours and days", () => {
    const restaurant = { name: text("Place"), lbpRate: 89500, categories: [], items: [dish("hummus")] };
    const snapshot = buildBusinessSnapshot(restaurant, [orderAt(today, 0.5), orderAt(daysAgo(1), 20), orderAt(daysAgo(1), 23.5)], [], [], now);
    assert.deepEqual(snapshot.ordersByHourLast30Days, { "00:00": 1, "20:00": 1, "23:00": 1 });
    assert.deepEqual(snapshot.ordersByWeekdayLast30Days, { Thu: 1, Wed: 2 });
    assert.equal(snapshot.totals.today.orders, 1);
    assert.equal(snapshot.totals.yesterday.orders, 2);
    assert.deepEqual(snapshot.dailySales.slice(-2).map(({ date, weekday, orders }) => [date, weekday, orders]), [["2026-12-23", "Wed", 2], ["2026-12-24", "Thu", 1]]);
  });
});

describe("the figures", () => {
  test("cancelled orders are left out, and averages per day leave out today", () => {
    const data = insights([...many(4, daysAgo(2), 13), ...many(2, daysAgo(1), 20, { hummus: 3 }), orderAt(today, 12), orderAt(today, 13, { hummus: 9 }, { status: "cancelled" })]);
    assert.deepEqual(data.totals, { orders: 7, sales: 110, averageOrder: 15.71, ordersPerDay: 3 });
    assert.equal(data.from, daysAgo(2));
    assert.equal(data.hours[13], 4);
    assert.equal(data.hours[20], 2);
    assert.equal(data.hours.reduce((sum, count) => sum + count, 0), 7);
  });

  test("a place with no orders, and one on its first day", () => {
    const empty = insights([]);
    assert.deepEqual(empty.totals, { orders: 0, sales: 0, averageOrder: 0, ordersPerDay: null });
    assert.equal(empty.from, today);
    assert.deepEqual([empty.previous, empty.weekdays, empty.busiestHour, empty.slow, empty.best], [null, null, null, null, []]);
    assert.equal(empty.chart.length, 7);
    const first = insights([orderAt(today, 9)]);
    assert.equal(first.totals.ordersPerDay, null);
    assert.equal(first.chart.at(-1).orders, 1);
    assert.equal(first.busiestHour, null);
  });

  test("only old orders: the period is empty but the place isn't new", () => {
    const data = insights([orderAt(daysAgo(60), 13)], { period: 7 });
    assert.equal(data.totals.orders, 0);
    assert.equal(data.from, daysAgo(6));
  });

  test("the period before is cut at the same time of day, and needs orders that old", () => {
    // 7 days ago at 13:00 is before now's 18:00; at 20:00 it is after, so it isn't compared.
    const orders = [orderAt(daysAgo(13), 9), orderAt(daysAgo(7), 13), orderAt(daysAgo(7), 20), orderAt(today, 12)];
    assert.deepEqual(insights(orders, { period: 7 }).previous, { orders: 2, sales: 20, averageOrder: 10 });
    assert.equal(insights(orders.slice(1), { period: 7 }).previous, null);
  });

  test("a bar per day, or per week over 13 weeks, and every order is in one", () => {
    const orders = Array.from({ length: 100 }, (_, index) => orderAt(daysAgo(index), 12));
    for (const [period, bars] of [[7, 7], [30, 30], [91, 13]]) {
      const { chart, totals } = insights(orders, { period });
      assert.equal(chart.length, bars);
      assert.equal(chart.at(-1).to, today);
      assert.equal(chart.reduce((sum, bar) => sum + bar.orders, 0), period);
      assert.equal(totals.orders, period);
    }
    const young = insights(orders.slice(0, 10), { period: 91 }).chart;
    assert.equal(young.length, 4);
    assert.equal(young.reduce((sum, bar) => sum + bar.orders, 0), 10);
  });

  test("the busiest hour needs 20 orders; weekdays are averaged over the days there were", () => {
    const orders = [...many(12, daysAgo(20), 21), ...many(7, daysAgo(5), 13)];
    assert.equal(insights(orders).busiestHour, null);
    const data = insights([...orders, orderAt(daysAgo(4), 13)]);
    assert.equal(data.busiestHour, 21);
    // Dec 4 to 23: Dec 4 (12 orders), 11 and 18 are Fridays; Dec 19 (7) is one of 3 Saturdays; Dec 20 (1) one of 3 Sundays.
    assert.deepEqual(data.weekdays, [0.3, 0, 0, 0, 0, 4, 2.3]);
    assert.equal(insights([...orders, orderAt(daysAgo(4), 13)], { period: 7 }).weekdays, null);
  });

  test("WhatsApp orders nobody confirmed are only counted as such, within the period", () => {
    const at = (days) => orderAt(daysAgo(days), 12).createdAt;
    assert.equal(insights([], { unconfirmedAt: [at(1), at(3), at(40)] }).unconfirmed, 2);
  });
});

describe("best and slow dishes", () => {
  const items = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => dish(id));
  const month = [...many(20, daysAgo(20), 13, { a: 5, b: 4, c: 4, d: 3, e: 3 }), orderAt(daysAgo(2), 13, { f: 2, g: 1, gone: 9 })];

  test("best by portions sold, with dishes since taken off the menu", () => {
    const { best } = insights([...month, ...many(30, daysAgo(2), 13, { gone: 9 })], { items });
    assert.deepEqual(best.map((entry) => entry.itemId), ["gone", "a", "b", "c", "d"]);
    assert.equal(best[0].onMenu, false);
    assert.deepEqual([best[1].quantity, best[1].revenue, best[1].orders], [100, 1000, 20]);
  });

  test("slowest first, never-ordered ones included, and never a best seller", () => {
    const { slow } = insights(month, { items });
    assert.deepEqual(slow.dishes.map((entry) => [entry.itemId, entry.quantity]), [["h", 0], ["g", 1], ["f", 2]]);
  });

  test("new and sold-out dishes are left out, and said so", () => {
    const changed = items.map((item) => (item.id === "h" ? { ...item, addedAt: orderAt(daysAgo(3), 10).createdAt } : item.id === "g" ? { ...item, available: false } : { ...item, addedAt: "2026-08-01T10:00:00.000Z" }));
    const { slow } = insights(month, { items: changed });
    assert.deepEqual(slow.dishes.map((entry) => entry.itemId), ["f"]);
    assert.deepEqual([slow.newDishes, slow.soldOut], [1, 1]);
  });

  test("nothing is called slow in the first week or before 20 orders", () => {
    assert.equal(insights(many(50, daysAgo(3), 13, { a: 1 }), { items }).slow, null);
    assert.equal(insights(many(19, daysAgo(20), 13, { a: 1 }), { items }).slow, null);
    assert.notEqual(insights(many(20, daysAgo(6), 13, { a: 1 }), { items, period: 7 }).slow, null);
  });
});

describe("opened but rarely ordered", () => {
  const since = orderAt(daysAgo(3), 12).createdAt;
  const items = [dish("looked"), dish("liked"), dish("few"), dish("out", { available: false }), dish("quiet")];

  test("5 opens or more with at most 1 order in 5, counted from when counting started", () => {
    const views = { since, days: { [daysAgo(3)]: { looked: 6, liked: 10, few: 4, out: 20 }, [daysAgo(1)]: { looked: 4, liked: 1 }, [daysAgo(40)]: { few: 90 } } };
    const orders = [...many(30, daysAgo(10), 13, { looked: 1 }), orderAt(daysAgo(2), 13, { looked: 4 }), orderAt(daysAgo(1), 13, { looked: 1, liked: 2 }), ...many(3, daysAgo(1), 14, { liked: 1 })];
    const { opened } = insights(orders, { items, views });
    assert.deepEqual(opened.dishes.map(({ itemId, opened: count, orders: ordered }) => [itemId, count, ordered]), [["looked", 10, 2]]);
    assert.equal(opened.total, 45);
    assert.equal(opened.since, since);
  });

  test("before the first opened dish there is nothing to say", () => {
    assert.deepEqual(insights(many(30, daysAgo(10), 13), { items }).opened, { since: null, total: 0, dishes: [] });
  });

  test("views wait, are shown at once, and join the business together after 5 minutes", () => {
    const store = { entity: menu(dish("hummus"), dish("out", { available: false })) };
    stub.venues.set("cafe", store);
    const at = (minutes) => new Date(now.getTime() + minutes * 60_000);
    for (const minute of [0, 1, 2]) {
      recordDishView("cafe", { itemId: "hummus" }, at(minute));
    }
    recordDishView("cafe", { itemId: "out" }, at(2));
    assert.throws(() => recordDishView("cafe", { itemId: "__proto__" }, at(2)), /not found/);
    assert.equal(store.dishViews, undefined);
    assert.deepEqual(dishViews("cafe", at(2)), { since: now.toISOString(), days: { [today]: { hummus: 3 } } });
    saveDueViews(at(4));
    assert.equal(store.dishViews, undefined);
    saveDueViews(at(5));
    assert.deepEqual(store.dishViews, { since: now.toISOString(), days: { [today]: { hummus: 3 } } });

    // 13 weeks later the first day drops out; counting still started then.
    recordDishView("cafe", { itemId: "hummus" }, at(91 * 24 * 60));
    saveDueViews(at(91 * 24 * 60 + 5));
    assert.deepEqual(store.dishViews, { since: now.toISOString(), days: { [addDaysTo(today, 91)]: { hummus: 1 } } });
  });

  test("nothing counts while guests can't order", () => {
    stub.venues.set("closed", { entity: menu(dish("hummus")) });
    stub.features.clear();
    recordDishView("closed", { itemId: "hummus" }, now);
    stub.features.add("ordering");
    assert.equal(dishViews("closed", now), undefined);
  });
});

describe("over the API", () => {
  test("only the owner sees the figures, for the periods there are", async () => {
    await fails("/insights", { as: null }, 401);
    await fails("/insights?period=12");
    assert.equal((await ok("/insights")).period, 30);
    assert.equal((await ok("/insights?period=91")).chart.length <= 13, true);
  });

  test("the sample history peaks at lunch and dinner, in Beirut", async () => {
    const { hours, busiestHour } = await ok("/insights");
    assert.equal([12, 13, 14, 19, 20, 21, 22].includes(busiestHour), true);
    assert.equal(hours[5], 0);
  });

  test("a locked plan has no insights", async () => {
    const login = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "georges@furnelsaha.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" }) });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    await fails(`${base}/api/restaurants/furn-el-saha/insights`, { as: cookie }, 403);
    // Its guests still see the menu, but can't order: nothing to count.
    const { items } = await ok(`${base}/api/restaurants/furn-el-saha`, { as: null });
    await ok(`${base}/api/restaurants/furn-el-saha/views`, { method: "POST", body: { itemId: items[0].id }, as: null });
  });

  test("a guest's opened dish counts, the signed-in owner's doesn't, and nothing about them is kept", async () => {
    const before = (await ok("/insights")).opened.total;
    const open = (itemId, as) => call("/views", { method: "POST", body: { itemId }, as });
    assert.deepEqual((await open("moutabal", null)).data, { ok: true });
    assert.deepEqual((await open("moutabal", ownerCookie)).data, { ok: true });
    await fails("/views", { method: "POST", body: { itemId: "nothing" }, as: null }, 404);
    await fails("/views", { method: "POST", body: null, as: null });
    const { opened } = await ok("/insights");
    assert.equal(opened.total, before + 1);
    assert.equal(typeof opened.since, "string");
  });

  test("a new dish is dated, and an edit keeps the date", async () => {
    const [{ id: categoryId }] = (await ok("")).categories;
    const item = await ok("/menu/items", { method: "POST", body: { name: text("Insights soup"), price: 6, categoryId } });
    assert.equal(Math.abs(Date.now() - Date.parse(item.addedAt)) < 60_000, true);
    await ok(`/menu/items/${item.id}`, { method: "PATCH", body: { price: 7, addedAt: "2020-01-01" } });
    const saved = (await ok("")).items.find((candidate) => candidate.id === item.id);
    assert.deepEqual([saved.price, saved.addedAt], [7, item.addedAt]);
    assert.equal((await ok("/insights")).slow.dishes.some((entry) => entry.itemId === item.id), false);
    await ok(`/menu/items/${item.id}`, { method: "DELETE" });
  });
});

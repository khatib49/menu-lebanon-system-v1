import { addDaysTo, beirutDate, beirutTime, daysBetween, startOfBeirutDay, weekdayOf } from "./beirut";
import type { DishViews, InsightsData, InsightsDish, InsightsPeriod, Order, Restaurant } from "./types";

/**
 * The figures of the owner's insights page. Orders count when they are placed, at their menu value; cancelled ones
 * and WhatsApp orders nobody confirmed don't. Days, weekdays and hours are Beirut's.
 *
 * A list that names dishes as slow can cost a dish its place, so it says nothing until there is enough to go on,
 * and leaves out dishes that didn't have the same chance: new ones and those sold out now.
 */

export const insightsPeriods: InsightsPeriod[] = [7, 30, 91];

const DISHES = 5;
/** Below this, a busiest hour or a slow dish is chance. */
const ENOUGH_ORDERS = 20;
const ENOUGH_DAYS = 7;
/** A dish is "opened but rarely ordered" from 5 opens, when at most 1 in 5 ends in an order. */
const ENOUGH_OPENS = 5;
const OPENS_PER_ORDER = 5;

const money = (value: number): number => Math.round(value * 100) / 100;
const later = (first: string, second: string): string => (first > second ? first : second);

export type InsightsInput = {
  restaurant: Pick<Restaurant, "items">;
  /** Every order ever, without the unconfirmed WhatsApp ones. */
  orders: Order[];
  /** When each unconfirmed WhatsApp order was sent. */
  unconfirmedAt: string[];
  views: DishViews | undefined;
};

export function buildInsights({ restaurant, orders, unconfirmedAt, views }: InsightsInput, period: InsightsPeriod, now = new Date()): InsightsData {
  const today = beirutDate(now);
  const periodStart = addDaysTo(today, 1 - period);
  const startsAt = startOfBeirutDay(periodStart).toISOString();

  const placed = orders.filter((order) => order.status !== "cancelled" && order.createdAt <= now.toISOString());
  const firstAt = placed.reduce<string | null>((first, order) => (first === null || order.createdAt < first ? order.createdAt : first), null);
  const firstDay = firstAt ? beirutDate(new Date(firstAt)) : today;
  const from = later(periodStart, firstDay);
  const current = placed.filter((order) => order.createdAt >= startsAt).map((order) => ({ order, ...beirutTime(new Date(order.createdAt)) }));

  const sum = (list: Order[]) => {
    const sales = money(list.reduce((total, order) => total + order.total, 0));
    return { orders: list.length, sales, averageOrder: list.length ? money(sales / list.length) : 0 };
  };

  // Today isn't over, so averages per day leave it out.
  const fullDays = daysBetween(from, today);
  const onFullDays = current.filter((entry) => entry.date < today);

  // The period before, cut at the same time of day as now: a morning is not compared with a whole day.
  const previousStart = startOfBeirutDay(addDaysTo(periodStart, -period)).toISOString();
  const previousEnd = new Date(now.getTime() - period * 24 * 60 * 60 * 1000).toISOString();
  const previous =
    firstAt && firstAt < startOfBeirutDay(addDaysTo(periodStart, 1 - period)).toISOString()
      ? sum(placed.filter((order) => order.createdAt >= previousStart && order.createdAt < previousEnd))
      : null;

  const hours = Array<number>(24).fill(0);
  for (const { hour } of current) {
    hours[hour] += 1;
  }
  const enoughOrders = current.length >= ENOUGH_ORDERS;

  const dishes = countDishes(current.map((entry) => entry.order), restaurant);
  const best = [...dishes.values()].sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, DISHES);

  return {
    period,
    updatedAt: now.toISOString(),
    today,
    from,
    totals: { ...sum(current.map((entry) => entry.order)), ordersPerDay: fullDays > 0 ? Math.round((onFullDays.length / fullDays) * 10) / 10 : null },
    previous,
    chart: chartOf(current, periodStart, firstDay, today, period),
    hours,
    weekdays: period > 7 && fullDays >= 14 ? averageWeekdays(onFullDays, from, fullDays) : null,
    busiestHour: enoughOrders ? hours.indexOf(Math.max(...hours)) : null,
    best,
    slow: enoughOrders && fullDays + 1 >= ENOUGH_DAYS ? slowDishes(restaurant, dishes, best, from) : null,
    needed: { orders: ENOUGH_ORDERS, days: ENOUGH_DAYS },
    opened: openedDishes(restaurant, current.map((entry) => entry.order), views, periodStart),
    unconfirmed: unconfirmedAt.filter((at) => at >= startsAt).length,
  };
}

function countDishes(orders: Order[], restaurant: InsightsInput["restaurant"]): Map<string, InsightsDish> {
  const items = new Map(restaurant.items.map((item) => [item.id, item]));
  const dishes = new Map<string, InsightsDish>();
  for (const order of orders) {
    const counted = new Set<string>();
    for (const line of order.lines) {
      const item = items.get(line.itemId);
      const dish = dishes.get(line.itemId) ?? { ...noSales(line.itemId, item?.name ?? line.name, item?.emoji ?? "🍽️"), onMenu: Boolean(item) };
      dish.quantity += line.quantity;
      dish.revenue = money(dish.revenue + line.unitPrice * line.quantity);
      if (!counted.has(line.itemId)) {
        dish.orders += 1;
        counted.add(line.itemId);
      }
      dishes.set(line.itemId, dish);
    }
  }
  return dishes;
}

const noSales = (itemId: string, name: InsightsDish["name"], emoji: string): InsightsDish => ({ itemId, name, emoji, quantity: 0, revenue: 0, orders: 0, onMenu: true });

/** The dishes that sold least, never-ordered ones included. */
function slowDishes(restaurant: InsightsInput["restaurant"], dishes: Map<string, InsightsDish>, best: InsightsDish[], from: string): NonNullable<InsightsData["slow"]> {
  const isNew = (addedAt?: string) => addedAt !== undefined && beirutDate(new Date(addedAt)) > from;
  const bestIds = new Set(best.map((dish) => dish.itemId));
  const available = restaurant.items.filter((item) => item.available);
  return {
    dishes: available
      .filter((item) => !isNew(item.addedAt) && !bestIds.has(item.id))
      .map((item) => dishes.get(item.id) ?? noSales(item.id, item.name, item.emoji))
      .sort((a, b) => a.quantity - b.quantity || a.revenue - b.revenue)
      .slice(0, DISHES),
    newDishes: available.filter((item) => isNew(item.addedAt)).length,
    soldOut: restaurant.items.length - available.length,
  };
}

/** Dishes guests look at and leave. Orders from before counting started are not held against the count. */
function openedDishes(restaurant: InsightsInput["restaurant"], orders: Order[], views: DishViews | undefined, periodStart: string): InsightsData["opened"] {
  if (!views) {
    return { since: null, total: 0, dishes: [] };
  }
  const opened = new Map<string, number>();
  for (const [date, counts] of Object.entries(views.days)) {
    if (date >= periodStart) {
      for (const [itemId, count] of Object.entries(counts)) {
        opened.set(itemId, (opened.get(itemId) ?? 0) + count);
      }
    }
  }
  const sold = countDishes(orders.filter((order) => order.createdAt >= views.since), restaurant);
  return {
    since: views.since,
    total: [...opened.values()].reduce((sum, count) => sum + count, 0),
    dishes: restaurant.items
      .filter((item) => item.available)
      .map((item) => ({ itemId: item.id, name: item.name, emoji: item.emoji, opened: opened.get(item.id) ?? 0, orders: sold.get(item.id)?.orders ?? 0 }))
      .filter((dish) => dish.opened >= ENOUGH_OPENS && dish.orders * OPENS_PER_ORDER <= dish.opened)
      .sort((a, b) => b.opened - a.opened || a.orders - b.orders)
      .slice(0, DISHES),
  };
}

type Dated = { order: Order; date: string };

/** A bar per day, or per week for 13 weeks. Starts near the first order, so a new business isn't shown empty months. */
function chartOf(entries: Dated[], periodStart: string, firstDay: string, today: string, period: InsightsPeriod): InsightsData["chart"] {
  const step = period > 31 ? 7 : 1;
  const shortest = addDaysTo(today, 1 - 7 * (step === 7 ? 4 : 1));
  const start = later(periodStart, firstDay < shortest ? firstDay : shortest);
  const bars: InsightsData["chart"] = [];
  for (let index = Math.floor(daysBetween(periodStart, start) / step); index * step < period; index++) {
    bars.push({ from: addDaysTo(periodStart, index * step), to: addDaysTo(periodStart, index * step + step - 1), orders: 0, sales: 0 });
  }
  const offset = daysBetween(periodStart, bars[0].from);
  for (const { order, date } of entries) {
    const bar = bars[Math.floor((daysBetween(periodStart, date) - offset) / step)];
    bar.orders += 1;
    bar.sales = money(bar.sales + order.total);
  }
  return bars;
}

function averageWeekdays(entries: Dated[], from: string, fullDays: number): number[] {
  const days = Array<number>(7).fill(0);
  for (let index = 0; index < fullDays; index++) {
    days[weekdayOf(addDaysTo(from, index))] += 1;
  }
  const orders = Array<number>(7).fill(0);
  for (const { date } of entries) {
    orders[weekdayOf(date)] += 1;
  }
  return orders.map((count, day) => Math.round((count / days[day]) * 10) / 10);
}

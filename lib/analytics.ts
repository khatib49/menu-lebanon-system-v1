import { addDaysTo, beirutDate, beirutTime, startOfBeirutDay } from "./beirut";
import { basePrice } from "./menu";
import { roundMoney, summarizeItemSales } from "./store";
import type { Order, Payment, Restaurant, Review } from "./types";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Midnight in Beirut, some days ago: the server's own clock is not the owner's. */
const startOfDay = (daysAgo: number, now: Date): Date => startOfBeirutDay(addDaysTo(beirutDate(now), -daysAgo));

type PeriodTotals = {
  sales: number;
  orders: number;
  averageOrder: number;
  tips: number;
  payments: number;
};

function periodTotals(orders: Order[], payments: Payment[], from: Date, to: Date): PeriodTotals {
  const periodOrders = orders.filter((order) => {
    const created = new Date(order.createdAt);
    return order.status !== "cancelled" && created >= from && created < to;
  });
  const periodPayments = payments.filter((payment) => {
    const created = new Date(payment.createdAt);
    return created >= from && created < to;
  });
  const sales = roundMoney(periodOrders.reduce((sum, order) => sum + order.total, 0));
  return {
    sales,
    orders: periodOrders.length,
    averageOrder: periodOrders.length ? roundMoney(sales / periodOrders.length) : 0,
    tips: roundMoney(periodPayments.reduce((sum, payment) => sum + payment.tip, 0)),
    payments: periodPayments.length,
  };
}

function countBy<T>(list: T[], key: (entry: T) => string): Record<string, number> {
  return list.reduce<Record<string, number>>((counts, entry) => {
    const name = key(entry);
    counts[name] = (counts[name] ?? 0) + 1;
    return counts;
  }, {});
}

/**
 * Compact, model-friendly summary of the restaurant's business: sales by day,
 * best and worst sellers, categories, busy hours, payments and reviews.
 */
export function buildBusinessSnapshot(
  restaurant: Restaurant,
  orders: Order[],
  payments: Payment[],
  reviews: Review[],
  now: Date = new Date(),
) {
  const today = startOfDay(0, now);
  const tomorrow = startOfDay(-1, now);
  const last30Start = startOfDay(29, now);
  const recentOrders = orders.filter((order) => new Date(order.createdAt) >= last30Start);

  const dailySales = Array.from({ length: 30 }, (_, index) => {
    const from = startOfDay(29 - index, now);
    const to = startOfDay(28 - index, now);
    const totals = periodTotals(orders, payments, from, to);
    const { date, day } = beirutTime(from);
    return { date, weekday: weekdays[day], sales: totals.sales, orders: totals.orders, tips: totals.tips };
  });

  const itemSales = (since: Date) =>
    summarizeItemSales(orders, restaurant, since).map((entry) => ({
      item: entry.name.en,
      units: entry.quantity,
      revenue: entry.revenue,
    }));

  const last30Items = summarizeItemSales(orders, restaurant, last30Start);
  const soldIds = new Set(last30Items.map((entry) => entry.itemId));
  const categorySales = restaurant.categories.map((category) => {
    const entries = last30Items.filter(
      (entry) => restaurant.items.find((item) => item.id === entry.itemId)?.categoryId === category.id,
    );
    return {
      category: category.name.en,
      units: entries.reduce((sum, entry) => sum + entry.quantity, 0),
      revenue: roundMoney(entries.reduce((sum, entry) => sum + entry.revenue, 0)),
    };
  });

  const ordersByHour = countBy(recentOrders, (order) => `${String(beirutTime(new Date(order.createdAt)).hour).padStart(2, "0")}:00`);
  const ordersByWeekday = countBy(recentOrders, (order) => weekdays[beirutTime(new Date(order.createdAt)).day]);
  const recentPayments = payments.filter((payment) => new Date(payment.createdAt) >= last30Start);
  const recentReviews = reviews.filter((review) => new Date(review.createdAt) >= last30Start);
  const averageRating = recentReviews.length
    ? Math.round((recentReviews.reduce((sum, review) => sum + review.rating, 0) / recentReviews.length) * 10) / 10
    : null;

  return {
    restaurant: restaurant.name.en,
    currency: "USD",
    lbpPerUsd: restaurant.lbpRate,
    generatedAt: `${now.toLocaleString("en-GB", { timeZone: "Asia/Beirut", dateStyle: "full", timeStyle: "short" })} (Beirut)`,
    note: "Sales are counted when an order is placed (cancelled orders excluded). Tips come from payments. Days and hours are Beirut time.",
    totals: {
      today: periodTotals(orders, payments, today, tomorrow),
      yesterday: periodTotals(orders, payments, startOfDay(1, now), today),
      last7Days: periodTotals(orders, payments, startOfDay(6, now), tomorrow),
      previous7Days: periodTotals(orders, payments, startOfDay(13, now), startOfDay(6, now)),
      last30Days: periodTotals(orders, payments, last30Start, tomorrow),
    },
    dailySales,
    itemSalesToday: itemSales(today),
    itemSalesLast7Days: itemSales(startOfDay(6, now)),
    itemSalesLast30Days: itemSales(last30Start),
    itemsNotSoldInLast30Days: restaurant.items.filter((item) => !soldIds.has(item.id)).map((item) => item.name.en),
    categorySalesLast30Days: categorySales,
    ordersByHourLast30Days: ordersByHour,
    ordersByWeekdayLast30Days: ordersByWeekday,
    paymentMethodsLast30Days: countBy(recentPayments, (payment) => payment.method),
    billSplitModesLast30Days: countBy(recentPayments, (payment) => payment.splitMode),
    reviewsLast30Days: {
      count: recentReviews.length,
      averageRating,
      ratingCounts: countBy(recentReviews, (review) => `${review.rating} stars`),
      latestComments: recentReviews
        .filter((review) => review.comment)
        .slice(0, 10)
        .map((review) => ({ rating: review.rating, comment: review.comment })),
    },
    kitchenNow: countBy(
      orders.filter((order) => ["new", "preparing", "ready"].includes(order.status)),
      (order) => order.status,
    ),
    menu: restaurant.items.map((item) => ({
      item: item.name.en,
      category: restaurant.categories.find((category) => category.id === item.categoryId)?.name.en,
      price: basePrice(item),
      ...(basePrice(item) < item.price ? { regularPrice: item.price } : {}),
      available: item.available,
    })),
  };
}

export type BusinessSnapshot = ReturnType<typeof buildBusinessSnapshot>;

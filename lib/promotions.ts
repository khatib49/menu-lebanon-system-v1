import type { MenuItem, Promotion, Restaurant } from "./types";

/**
 * Scheduled promotions (happy hour, end-of-day sale). They only change the prices guests see and pay,
 * by setting each dish's offer price while the promotion runs. Times are Beirut time.
 */

const TIME_ZONE = "Asia/Beirut";

/** Day of the week (0 = Sunday) and hour in Beirut. */
export function beirutClock(now: Date): { day: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(now);
  const weekday = parts.find((part) => part.type === "weekday")?.value ?? "Sun";
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday), hour: hour % 24 };
}

export function isPromotionRunning(promotion: Promotion, now: Date): boolean {
  if (!promotion.active) {
    return false;
  }
  const { day, hour } = beirutClock(now);
  if (!promotion.days.includes(day)) {
    return false;
  }
  // A window like 22 → 2 runs past midnight.
  return promotion.startHour <= promotion.endHour
    ? hour >= promotion.startHour && hour < promotion.endHour
    : hour >= promotion.startHour || hour < promotion.endHour;
}

function covers(promotion: Promotion, item: MenuItem): boolean {
  const target = promotion.target;
  if (target.kind === "all") {
    return true;
  }
  return target.kind === "categories" ? target.ids.includes(item.categoryId) : target.ids.includes(item.id);
}

/** The menu with the best running promotion applied to each dish (never above an existing hot offer). */
export function applyPromotions(entity: Restaurant, promotions: Promotion[], now: Date): Restaurant {
  const running = promotions.filter((promotion) => isPromotionRunning(promotion, now));
  if (running.length === 0) {
    return entity;
  }
  return {
    ...entity,
    items: entity.items.map((item) => {
      const best = running
        .filter((promotion) => covers(promotion, item))
        .sort((first, second) => second.percent - first.percent)[0];
      if (!best) {
        return item;
      }
      const promoPrice = Math.round(item.price * (1 - best.percent / 100) * 100) / 100;
      const current = item.offerPrice !== undefined && item.offerPrice < item.price ? item.offerPrice : item.price;
      return promoPrice < current ? { ...item, offerPrice: promoPrice, promoLabel: best.name } : item;
    }),
  };
}

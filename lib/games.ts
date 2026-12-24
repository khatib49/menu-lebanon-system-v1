import { addStamp } from "./growth";
import { normalizePhone } from "./rewards";
import { getStore, requireFeature, StoreError } from "./store";
import { games } from "./games-catalog";
import { isUnconfirmed } from "./whatsapp-order";
import type { GameId, StampStatus } from "./types";

/*
 * "While you wait" mini games: four small original games in classic genres, drawn by Tawla
 * itself (no outside art). The owner turns them on or off and can set a score that wins a stamp.
 */

export const gameIds = games.map((game) => game.id);

/**
 * A guest reached the owner's winning score while waiting for their order: one stamp per order.
 * The score is reported by the guest's phone, so the prize is a small one (a stamp, not a free dish).
 */
export function claimGameStamp(
  slug: string,
  body: { orderId?: unknown; game?: unknown; score?: unknown; phone?: unknown; name?: unknown; locale?: unknown },
  now = new Date(),
): StampStatus {
  requireFeature(slug, "rewards");
  const store = getStore(slug);
  const settings = store.entity.options.games;
  if (!settings?.enabled || !settings.stampScore) {
    throw new StoreError("There is no game prize here");
  }
  if (!store.entity.options.stampCard.enabled) {
    throw new StoreError("There is no stamp card here");
  }
  if (!gameIds.includes(body.game as GameId)) {
    throw new StoreError("Unknown game");
  }
  const score = Number(body.score);
  if (!Number.isInteger(score) || score < settings.stampScore || score > 10_000) {
    throw new StoreError("Reach the winning score first");
  }
  const order = store.orders.find((candidate) => candidate.id === body.orderId);
  if (!order || order.status === "cancelled" || isUnconfirmed(order) || now.getTime() - new Date(order.createdAt).getTime() > 3 * 60 * 60 * 1000) {
    throw new StoreError("Play while you wait for an order to win a stamp");
  }
  const key = `game:${order.id}`;
  if (store.stampedPayments.has(key)) {
    throw new StoreError("This order already won its game stamp");
  }
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  return addStamp(store, { phone, name: body.name, locale: body.locale, key, table: order.table }, now);
}

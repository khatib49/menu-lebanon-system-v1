import { getAccess, getPlatform, getStore, pricedEntity } from "./store";
import type { BusinessType, DiscoverEntry } from "./types";

/**
 * The public Discover page: businesses open on the platform, with their hot offers (including
 * running happy hours and end-of-day sales) and upcoming events, best deals first.
 */
export function discover(filter: { type?: string; q?: string } = {}): DiscoverEntry[] {
  const query = (filter.q ?? "").trim().toLowerCase().slice(0, 60);
  const entries: Array<DiscoverEntry & { bestDeal: number }> = [];
  for (const slug of getPlatform().venues.keys()) {
    const access = getAccess(slug);
    if (access.status === "suspended" || access.status === "expired") {
      continue;
    }
    const entity = pricedEntity(slug);
    if (filter.type && entity.type !== (filter.type as BusinessType)) {
      continue;
    }
    const haystack = `${entity.name.ar} ${entity.name.en} ${entity.address.ar} ${entity.address.en} ${entity.tagline.en}`.toLowerCase();
    if (query && !haystack.includes(query)) {
      continue;
    }
    const offers = entity.items
      .filter((item) => item.available && item.offerPrice !== undefined && item.offerPrice < item.price)
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        price: item.price,
        offerPrice: item.offerPrice!,
        photo: item.photo?.url,
        promoLabel: item.promoLabel,
      }))
      .sort((first, second) => second.price - second.offerPrice - (first.price - first.offerPrice))
      .slice(0, 6);
    const features = new Set(access.features);
    const now = new Date().toISOString();
    const events = features.has("reservations")
      ? getStore(slug)
          .events.filter((event) => event.startsAt >= now)
          .sort((first, second) => first.startsAt.localeCompare(second.startsAt))
          .slice(0, 3)
          .map(({ id, title, startsAt, price }) => ({ id, title, startsAt, price }))
      : [];
    const brand = features.has("custom_branding") ? entity.brand : undefined;
    entries.push({
      slug,
      type: entity.type,
      name: entity.name,
      tagline: entity.tagline,
      address: entity.address,
      logo: entity.brand.logo,
      cover: brand?.cover,
      primary: brand?.primary ?? "#1f6f4a",
      offers,
      events,
      pickup: features.has("pickup") && entity.options.pickup,
      reservations: features.has("reservations") && entity.options.reservations,
      giftCards: features.has("gift_cards"),
      bestDeal: offers.length ? Math.max(...offers.map((offer) => (offer.price - offer.offerPrice) / offer.price)) : 0,
    });
  }
  return entries
    .sort((first, second) => second.bestDeal - first.bestDeal || first.name.en.localeCompare(second.name.en))
    .map((entry) => {
      const { bestDeal, ...rest } = entry;
      void bestDeal;
      return rest;
    });
}

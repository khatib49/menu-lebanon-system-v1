import { readMediaUrl } from "./catalog";
import { normalizeCode, normalizePhone, randomCode, whatsappLink } from "./rewards";
import { getRestaurant, getStore, newId, requireFeature, roundMoney, StoreError, type Store } from "./store";
import type { LocalizedText, Reservation, ReservationStatus, VenueEvent } from "./types";

/*
 * Table bookings and events (live music, match nights, iftar). Guests book from the menu link;
 * the owner confirms or declines, and answers on WhatsApp.
 */

function readText(value: unknown, field: string, max: number, required = true): LocalizedText {
  const raw = (value ?? {}) as Partial<LocalizedText>;
  const ar = typeof raw.ar === "string" ? raw.ar.trim().slice(0, max) : "";
  const en = typeof raw.en === "string" ? raw.en.trim().slice(0, max) : "";
  if (required && !ar && !en) {
    throw new StoreError(`Enter the ${field}`);
  }
  return { ar: ar || en, en: en || ar };
}

function assertBookingsOpen(slug: string): Store {
  requireFeature(slug, "reservations");
  const store = getStore(slug);
  if (!store.entity.options.reservations) {
    throw new StoreError("Bookings are not open here");
  }
  return store;
}

/** People already booked for an event (pending and confirmed bookings count). */
function bookedFor(store: Store, eventId: string): number {
  return store.reservations
    .filter((reservation) => reservation.eventId === eventId && (reservation.status === "pending" || reservation.status === "confirmed"))
    .reduce((sum, reservation) => sum + reservation.people, 0);
}

export type PublicEvent = VenueEvent & { placesLeft: number | null };

function toPublicEvent(store: Store, event: VenueEvent): PublicEvent {
  return { ...event, placesLeft: event.capacity ? Math.max(event.capacity - bookedFor(store, event.id), 0) : null };
}

/** Upcoming events, soonest first (and those that started in the last 6 hours). */
export function listEvents(slug: string): PublicEvent[] {
  getRestaurant(slug);
  const store = getStore(slug);
  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  return store.events
    .filter((event) => event.startsAt >= since)
    .sort((first, second) => first.startsAt.localeCompare(second.startsAt))
    .map((event) => toPublicEvent(store, event));
}

function readEvent(body: Record<string, unknown>, existing?: VenueEvent): VenueEvent {
  const merged = { ...existing, ...body } as Record<string, unknown>;
  const startsAt = new Date(String(merged.startsAt ?? ""));
  if (Number.isNaN(startsAt.getTime())) {
    throw new StoreError("Choose the date and time");
  }
  const capacity = Number(merged.capacity ?? 0);
  if (!Number.isInteger(capacity) || capacity < 0 || capacity > 5000) {
    throw new StoreError("Places must be between 0 and 5000");
  }
  const price = roundMoney(Number(merged.price ?? 0));
  if (!Number.isFinite(price) || price < 0 || price > 10000) {
    throw new StoreError("Enter a valid price");
  }
  return {
    id: existing?.id ?? newId("evt"),
    title: readText(merged.title, "event title", 80),
    description: readText(merged.description, "description", 400, false),
    startsAt: startsAt.toISOString(),
    capacity,
    price,
    photo: readMediaUrl(merged.photo),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
}

export function addEvent(slug: string, body: Record<string, unknown>): VenueEvent {
  requireFeature(slug, "reservations");
  const store = getStore(slug);
  if (store.events.length >= 200) {
    throw new StoreError("Up to 200 events");
  }
  const event = readEvent(body);
  store.events.push(event);
  return event;
}

export function updateEvent(slug: string, eventId: string, body: Record<string, unknown>): VenueEvent {
  requireFeature(slug, "reservations");
  const store = getStore(slug);
  const index = store.events.findIndex((event) => event.id === eventId);
  if (index < 0) {
    throw new StoreError("Event not found", 404);
  }
  store.events[index] = readEvent(body, store.events[index]);
  return store.events[index];
}

export function deleteEvent(slug: string, eventId: string): { deleted: true } {
  const store = getStore(slug);
  if (!store.events.some((event) => event.id === eventId)) {
    throw new StoreError("Event not found", 404);
  }
  store.events = store.events.filter((event) => event.id !== eventId);
  for (const reservation of store.reservations) {
    if (reservation.eventId === eventId && (reservation.status === "pending" || reservation.status === "confirmed")) {
      reservation.status = "cancelled";
    }
  }
  return { deleted: true };
}

/** What the guest sees of their booking (found by its code). */
export type PublicReservation = Pick<Reservation, "code" | "name" | "people" | "at" | "status" | "note"> & { event?: LocalizedText };

function toPublic(store: Store, reservation: Reservation): PublicReservation {
  return {
    code: reservation.code,
    name: reservation.name,
    people: reservation.people,
    at: reservation.at,
    status: reservation.status,
    note: reservation.note,
    event: reservation.eventId ? store.events.find((event) => event.id === reservation.eventId)?.title : undefined,
  };
}

export function createReservation(slug: string, body: Record<string, unknown>, now = new Date()): PublicReservation {
  const store = assertBookingsOpen(slug);
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (name.length < 2) {
    throw new StoreError("Enter your name");
  }
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  const people = Number(body.people);
  if (!Number.isInteger(people) || people < 1 || people > 30) {
    throw new StoreError("Bookings are for 1 to 30 people");
  }
  let at: Date;
  let eventId: string | undefined;
  if (body.eventId) {
    const event = store.events.find((candidate) => candidate.id === body.eventId);
    if (!event || new Date(event.startsAt) < now) {
      throw new StoreError("This event is not open for booking", 404);
    }
    if (event.capacity && bookedFor(store, event.id) + people > event.capacity) {
      throw new StoreError("Not enough places left for this event");
    }
    at = new Date(event.startsAt);
    eventId = event.id;
  } else {
    at = new Date(String(body.at ?? ""));
    if (Number.isNaN(at.getTime()) || at.getTime() < now.getTime() + 15 * 60 * 1000 || at.getTime() > now.getTime() + 90 * 24 * 60 * 60 * 1000) {
      throw new StoreError("Choose a time from 15 minutes to 90 days from now");
    }
  }
  const since = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  if (store.reservations.filter((reservation) => reservation.phone === phone && reservation.createdAt >= since).length >= 3) {
    throw new StoreError("Too many requests. Please try again later.", 429);
  }
  let code: string;
  do {
    code = randomCode(6);
  } while (store.reservations.some((reservation) => reservation.code === code));
  const reservation: Reservation = {
    id: newId("rsv"),
    name,
    phone,
    people,
    at: at.toISOString(),
    note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 200) : undefined,
    eventId,
    status: "pending",
    code,
    createdAt: now.toISOString(),
  };
  store.reservations.push(reservation);
  return toPublic(store, reservation);
}

export function getReservation(slug: string, rawCode: string): PublicReservation {
  getRestaurant(slug);
  const store = getStore(slug);
  const reservation = store.reservations.find((candidate) => candidate.code === normalizeCode(rawCode));
  if (!reservation) {
    throw new StoreError("Booking not found", 404);
  }
  return toPublic(store, reservation);
}

/** The guest cancels with their code. */
export function cancelReservation(slug: string, rawCode: string): PublicReservation {
  const store = getStore(slug);
  const reservation = store.reservations.find((candidate) => candidate.code === normalizeCode(rawCode));
  if (!reservation) {
    throw new StoreError("Booking not found", 404);
  }
  if (reservation.status !== "pending" && reservation.status !== "confirmed") {
    throw new StoreError("This booking can no longer be cancelled");
  }
  reservation.status = "cancelled";
  return toPublic(store, reservation);
}

const ownerStatuses: ReservationStatus[] = ["confirmed", "declined", "seated", "cancelled"];

export function updateReservation(slug: string, reservationId: string, status: unknown): Reservation {
  const store = getStore(slug);
  const reservation = store.reservations.find((candidate) => candidate.id === reservationId);
  if (!reservation) {
    throw new StoreError("Booking not found", 404);
  }
  if (!ownerStatuses.includes(status as ReservationStatus)) {
    throw new StoreError("Unknown status");
  }
  reservation.status = status as ReservationStatus;
  return reservation;
}

/** The owner's bookings page: upcoming bookings with a ready WhatsApp reply, and the events. */
export function getBookings(slug: string): {
  reservations: Array<Reservation & { whatsapp: string; event?: LocalizedText }>;
  events: PublicEvent[];
} {
  const store = getStore(slug);
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
  const place = store.entity.name;
  return {
    reservations: store.reservations
      .filter((reservation) => reservation.at >= since)
      .sort((first, second) => first.at.localeCompare(second.at))
      .map((reservation) => {
        const time = new Date(reservation.at).toLocaleString("en-GB", { timeZone: "Asia/Beirut", dateStyle: "medium", timeStyle: "short" });
        const confirmed = reservation.status !== "declined";
        return {
          ...reservation,
          event: reservation.eventId ? store.events.find((event) => event.id === reservation.eventId)?.title : undefined,
          whatsapp: whatsappLink(
            reservation.phone,
            confirmed
              ? `${place.en} / ${place.ar}: ${reservation.name}, your booking for ${reservation.people} on ${time} is confirmed ✅ (${reservation.code})`
              : `${place.en} / ${place.ar}: ${reservation.name}, sorry, we are full on ${time}. Can we offer another time?`,
          ),
        };
      }),
    events: listEvents(slug),
  };
}

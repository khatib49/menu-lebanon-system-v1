"use client";

import { use, useEffect, useState } from "react";
import { CalendarCheck, CalendarDays, Music, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { PublicEntity, ReservationStatus } from "@/lib/types";
import { guestName, wallet } from "@/features/guest/device";
import { Field, Segmented, SubmitRow, VenueShell, fieldClass } from "./venue-shell";

type PublicEvent = { id: string; title: { ar: string; en: string }; description: { ar: string; en: string }; startsAt: string; capacity: number; price: number; photo?: string; placesLeft: number | null };
type Booking = { code: string; name: string; people: number; at: string; status: ReservationStatus; note?: string; event?: { ar: string; en: string } };

/** Book a table or a place at an event (live music, match night, iftar…). */
export function BookScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = use(params);
  const { code } = use(searchParams);
  const { t } = useLocale();
  return (
    <VenueShell slug={slug} feature="reservations" title={t("bookTitle")}>
      {(entity) => <Booking entity={entity} initialCode={typeof code === "string" ? code : ""} />}
    </VenueShell>
  );
}

export function formatWhen(iso: string, locale: "ar" | "en"): string {
  return new Date(iso).toLocaleString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function Booking({ entity, initialCode }: { entity: PublicEntity; initialCode: string }) {
  const { t, pick, locale } = useLocale();
  const slug = entity.slug;
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [tab, setTab] = useState<"table" | "events">("table");
  const [eventId, setEventId] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [lookup, setLookup] = useState(initialCode);

  useEffect(() => {
    api<{ events: PublicEvent[] }>(`/api/restaurants/${slug}/events`)
      .then((data) => setEvents(data.events))
      .catch(() => undefined);
    if (initialCode) {
      api<{ reservation: Booking }>(`/api/restaurants/${slug}/bookings/${encodeURIComponent(initialCode)}`)
        .then((data) => setBooking(data.reservation))
        .catch(() => undefined);
    }
  }, [slug, initialCode]);

  if (!entity.options.reservations) {
    return <p className="px-8 py-20 text-center text-muted">{t("serviceNotOffered")}</p>;
  }

  if (booking) {
    return <BookingCard slug={slug} booking={booking} onChange={setBooking} />;
  }

  const chosenEvent = events.find((event) => event.id === eventId);

  return (
    <>
      <Segmented
        value={tab}
        onChange={(value) => {
          setTab(value);
          setEventId(null);
        }}
        options={[
          ["table", t("bookTable")],
          ["events", `${t("events")}${events.length ? ` (${events.length})` : ""}`],
        ]}
      />
      {tab === "events" && !chosenEvent ? (
        <div className="space-y-3">
          {events.length === 0 ? <p className="py-12 text-center text-muted">{t("noEvents")}</p> : null}
          {events.map((event) => (
            <Card key={event.id} className="space-y-2 p-4">
              {event.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={event.photo} alt="" className="-mx-4 -mt-4 mb-2 aspect-video w-[calc(100%+2rem)] max-w-none rounded-t-3xl object-cover" />
              ) : null}
              <p className="flex items-center gap-2 font-display text-lg font-bold">
                <Music className="size-4 text-gold" />
                {pick(event.title)}
              </p>
              <p className="text-sm text-muted">{formatWhen(event.startsAt, locale)}</p>
              {pick(event.description) ? <p className="text-sm">{pick(event.description)}</p> : null}
              <div className="flex items-center justify-between pt-1 text-sm">
                <span className="font-semibold">{event.price > 0 ? <bdi dir="ltr">${event.price}</bdi> : t("freeEntry")}</span>
                <span className="text-muted">{event.placesLeft === null ? "" : fill(t("placesLeft"), { count: event.placesLeft })}</span>
              </div>
              <Button className="w-full" disabled={event.placesLeft === 0} onClick={() => setEventId(event.id)}>
                {event.placesLeft === 0 ? t("fullyBooked") : t("bookAPlace")}
              </Button>
            </Card>
          ))}
        </div>
      ) : (
        <BookingForm slug={slug} entity={entity} event={tab === "events" ? chosenEvent : undefined} onBooked={setBooking} />
      )}

      <details className="rounded-3xl border border-sand bg-white px-5 py-3">
        <summary className="cursor-pointer text-sm font-semibold">{t("checkBooking")}</summary>
        <div className="flex gap-2 pt-3">
          <input value={lookup} onChange={(event) => setLookup(event.target.value.toUpperCase())} placeholder={t("bookingCode")} aria-label={t("bookingCode")} dir="ltr" className={cn(fieldClass, "font-mono tracking-widest")} />
          <Button
            variant="secondary"
            disabled={!lookup.trim()}
            onClick={() =>
              api<{ reservation: Booking }>(`/api/restaurants/${slug}/bookings/${encodeURIComponent(lookup.trim())}`)
                .then((data) => setBooking(data.reservation))
                .catch(() => setLookup(""))
            }
          >
            {t("check")}
          </Button>
        </div>
      </details>
    </>
  );
}

/** Earliest bookable time (in 30 minutes, rounded up to the quarter hour), as a datetime-local value. */
function defaultTime(): string {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 15) * 15, 0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function BookingForm({ slug, entity, event, onBooked }: { slug: string; entity: PublicEntity; event?: PublicEvent; onBooked: (booking: Booking) => void }) {
  const { t, pick, locale } = useLocale();
  const [name, setName] = useState(() => guestName.get());
  const [phone, setPhone] = useState("");
  const [people, setPeople] = useState(2);
  const [at, setAt] = useState(defaultTime);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { reservation } = await api<{ reservation: Booking }>(`/api/restaurants/${slug}/reservations`, {
        method: "POST",
        body: { name, phone, people, note, ...(event ? { eventId: event.id } : { at: new Date(at).toISOString() }) },
      });
      guestName.set(name);
      wallet.add({
        slug,
        business: entity.name,
        kind: "booking",
        code: reservation.code,
        label: `${reservation.event ? pick(reservation.event) : t("bookTable")} · ${formatWhen(reservation.at, locale)}`,
        href: `/r/${slug}/book?code=${reservation.code}`,
      });
      onBooked(reservation);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      {event ? (
        <p className="rounded-2xl bg-cedar-soft p-3 text-sm font-semibold text-cedar">
          {pick(event.title)} · {formatWhen(event.startsAt, locale)}
        </p>
      ) : (
        <Field label={t("dateAndTime")}>
          <input type="datetime-local" value={at} onChange={(change) => setAt(change.target.value)} className={fieldClass} dir="ltr" />
        </Field>
      )}
      <Field label={t("people")}>
        <div className="flex items-center justify-between rounded-2xl border border-sand bg-white p-1" dir="ltr">
          <button type="button" aria-label="-" className="grid size-10 place-items-center rounded-xl hover:bg-sand" onClick={() => setPeople(Math.max(1, people - 1))}>
            −
          </button>
          <span className="inline-flex items-center gap-1.5 font-bold tabular-nums">
            <Users className="size-4 text-muted" />
            {people}
          </span>
          <button type="button" aria-label="+" className="grid size-10 place-items-center rounded-xl hover:bg-sand" onClick={() => setPeople(Math.min(30, people + 1))}>
            +
          </button>
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("yourName")}>
          <input value={name} onChange={(change) => setName(change.target.value)} className={fieldClass} />
        </Field>
        <Field label={t("phone")}>
          <input value={phone} onChange={(change) => setPhone(change.target.value)} inputMode="tel" placeholder="03 123 456" dir="ltr" className={fieldClass} />
        </Field>
      </div>
      <Field label={t("note")}>
        <input value={note} onChange={(change) => setNote(change.target.value)} maxLength={200} placeholder={t("bookingNotePlaceholder")} className={fieldClass} />
      </Field>
      <SubmitRow busy={busy} disabled={!name.trim() || !phone.trim()} label={t("sendBooking")} error={error} onClick={submit} />
    </Card>
  );
}

export const bookingStatusLabel: Record<ReservationStatus, TranslationKey> = {
  pending: "bookingPending",
  confirmed: "bookingConfirmed",
  seated: "bookingSeated",
  declined: "bookingDeclined",
  cancelled: "bookingCancelled",
};

const statusTone: Record<ReservationStatus, string> = {
  pending: "bg-gold/20 text-ink",
  confirmed: "bg-cedar-soft text-cedar",
  seated: "bg-cedar-soft text-cedar",
  declined: "bg-terracotta-soft text-terracotta",
  cancelled: "bg-sand text-muted",
};

function BookingCard({ slug, booking, onChange }: { slug: string; booking: Booking; onChange: (booking: Booking | null) => void }) {
  const { t, pick, locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const cancel = async () => {
    setBusy(true);
    try {
      const { reservation } = await api<{ reservation: Booking }>(`/api/restaurants/${slug}/bookings/${booking.code}`, { method: "DELETE" });
      onChange(reservation);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-4 text-center">
      <CalendarCheck className="mx-auto size-12 text-cedar" />
      <span className={cn("inline-block rounded-full px-3 py-1 text-sm font-semibold", statusTone[booking.status])}>{t(bookingStatusLabel[booking.status])}</span>
      <div className="space-y-1">
        <p className="font-display text-xl font-bold">{booking.event ? pick(booking.event) : t("bookTable")}</p>
        <p className="inline-flex items-center gap-1.5 text-sm text-muted">
          <CalendarDays className="size-4" />
          {formatWhen(booking.at, locale)} · {fill(t("peopleCount"), { count: booking.people })}
        </p>
      </div>
      <div className="rounded-2xl bg-sand/50 p-3">
        <p className="text-xs text-muted">{t("bookingCode")}</p>
        <p className="font-mono text-2xl font-bold tracking-[0.3em]" dir="ltr">
          {booking.code}
        </p>
      </div>
      {booking.status === "pending" ? <p className="text-sm text-muted">{t("bookingPendingHint")}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={() => onChange(null)}>
          {t("back")}
        </Button>
        {booking.status === "pending" || booking.status === "confirmed" ? (
          <Button variant="secondary" loading={busy} onClick={cancel} className="text-terracotta">
            {t("cancelBooking")}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

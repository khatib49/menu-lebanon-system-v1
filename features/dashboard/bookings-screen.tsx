"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarPlus, MessageCircle, Trash2, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { LocalizedText, Reservation, ReservationStatus, VenueEvent } from "@/lib/types";
import { bookingStatusLabel, formatWhen } from "@/features/venue/book-screen";
import { useDashboard } from "./dashboard-shell";
import { BilingualInput, Dialog, ErrorNote, Field, inputClass } from "./form-kit";

type OwnerBooking = Reservation & { whatsapp: string; event?: LocalizedText };
type OwnerEvent = VenueEvent & { placesLeft: number | null };
type Bookings = { reservations: OwnerBooking[]; events: OwnerEvent[] };

const nextActions: Record<ReservationStatus, ReservationStatus[]> = {
  pending: ["confirmed", "declined"],
  confirmed: ["seated", "cancelled"],
  seated: [],
  declined: [],
  cancelled: [],
};

const actionLabel = { confirmed: "confirm", declined: "decline", seated: "markSeated", cancelled: "cancelBooking" } as const;

/** Table bookings and events (live music, match nights, iftar…), with WhatsApp confirmations. */
export function BookingsScreen() {
  const { t, pick, locale } = useLocale();
  const { slug, data: dashboard } = useDashboard();
  const [data, setData] = useState<Bookings | null>(null);
  const [filter, setFilter] = useState<"upcoming" | "all">("upcoming");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<OwnerEvent | "new" | null>(null);

  const load = useCallback(
    () =>
      api<Bookings>(`/api/restaurants/${slug}/reservations`)
        .then(setData)
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong"))),
    [slug, t],
  );

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 8000);
    return () => window.clearInterval(interval);
  }, [load]);

  const setStatus = async (booking: OwnerBooking, status: ReservationStatus) => {
    setError(null);
    try {
      await api(`/api/restaurants/${slug}/reservations/${booking.id}`, { method: "PATCH", body: { status } });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    }
  };

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const shown = (data?.reservations ?? [])
    .filter((booking) => filter === "all" || (new Date(booking.at) >= startOfToday && booking.status !== "declined" && booking.status !== "cancelled"))
    .sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("bookingsTitle")}</h1>
          <p className="text-sm text-muted">{dashboard.restaurant.options.reservations ? t("bookingsHint") : t("bookingsOff")}</p>
        </div>
        <a href={`/r/${slug}/book`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-cedar underline">
          {t("openBookingPage")}
        </a>
      </div>
      <ErrorNote message={error} />
      {data === null ? <Spinner /> : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t("reservations")}</h2>
          <div className="flex rounded-xl border border-sand bg-white p-0.5 text-sm">
            {(["upcoming", "all"] as const).map((key) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={cn("rounded-lg px-3 py-1.5 font-semibold", filter === key ? "bg-cedar text-white" : "text-muted")}>
                {t(key === "upcoming" ? "upcoming" : "all")}
              </button>
            ))}
          </div>
        </div>
        {data && shown.length === 0 ? <p className="rounded-3xl border border-dashed border-sand p-8 text-center text-muted">{t("noBookings")}</p> : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((booking) => (
            <Card key={booking.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">
                    {booking.name} <span className="font-mono text-xs text-muted" dir="ltr">#{booking.code}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {formatWhen(booking.at, locale)} · <Users className="inline size-3.5" /> {booking.people}
                    {booking.event ? ` · ${pick(booking.event)}` : ""}
                  </p>
                  {booking.note ? <p className="mt-1 text-sm">“{booking.note}”</p> : null}
                </div>
                <span className="shrink-0 rounded-full bg-sand/60 px-2.5 py-1 text-xs font-semibold">{t(bookingStatusLabel[booking.status])}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {nextActions[booking.status].map((status) => (
                  <Button key={status} variant={status === "declined" || status === "cancelled" ? "danger" : "primary"} className="px-3 py-2" onClick={() => void setStatus(booking, status)}>
                    {t(actionLabel[status as keyof typeof actionLabel])}
                  </Button>
                ))}
                <a href={booking.whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-2xl border border-sand bg-white px-3 py-2 text-sm font-semibold">
                  <MessageCircle className="size-4" />
                  WhatsApp
                </a>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t("events")}</h2>
          <Button variant="secondary" className="px-3 py-2" onClick={() => setEditing("new")}>
            <CalendarPlus className="size-4" />
            {t("addEvent")}
          </Button>
        </div>
        {data && data.events.length === 0 ? <p className="rounded-3xl border border-dashed border-sand p-8 text-center text-muted">{t("noEvents")}</p> : null}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data?.events.map((event) => (
            <button key={event.id} type="button" onClick={() => setEditing(event)} className="rounded-3xl border border-sand bg-white p-4 text-start hover:border-cedar">
              <p className="font-bold">{pick(event.title)}</p>
              <p className="text-sm text-muted">{formatWhen(event.startsAt, locale)}</p>
              <p className="mt-2 text-sm">
                {event.price > 0 ? <bdi dir="ltr">${event.price}</bdi> : t("freeEntry")}
                {event.placesLeft === null ? "" : ` · ${fill(t("placesLeft"), { count: event.placesLeft })}`}
              </p>
            </button>
          ))}
        </div>
      </section>

      {editing ? <EventDialog event={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} /> : null}
    </div>
  );
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function EventDialog({ event, onClose, onSaved }: { event: OwnerEvent | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const [title, setTitle] = useState<LocalizedText>(event?.title ?? { ar: "", en: "" });
  const [description, setDescription] = useState<LocalizedText>(event?.description ?? { ar: "", en: "" });
  const [startsAt, setStartsAt] = useState(() => toLocalInput(event?.startsAt ?? new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString()));
  const [capacity, setCapacity] = useState(String(event?.capacity ?? 40));
  const [price, setPrice] = useState(String(event?.price ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { title, description, startsAt: new Date(startsAt).toISOString(), capacity: Number(capacity || 0), price: Number(price || 0) };
      await api(event ? `/api/restaurants/${slug}/events/${event.id}` : `/api/restaurants/${slug}/events`, { method: event ? "PATCH" : "POST", body });
      await onSaved();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!event || !window.confirm(t("confirmDeleteEvent"))) {
      return;
    }
    setBusy(true);
    try {
      await api(`/api/restaurants/${slug}/events/${event.id}`, { method: "DELETE" });
      await onSaved();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={event ? t("editEvent") : t("addEvent")}
      onClose={onClose}
      footer={
        <>
          <Button loading={busy} onClick={save}>
            {t("save")}
          </Button>
          {event ? (
            <Button variant="danger" disabled={busy} onClick={remove} className="ms-auto">
              <Trash2 className="size-4" />
              {t("delete")}
            </Button>
          ) : null}
        </>
      }
    >
      <ErrorNote message={error} />
      <BilingualInput label={t("eventTitle")} value={title} onChange={setTitle} />
      <BilingualInput label={t("description")} value={description} onChange={setDescription} multiline maxLength={400} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("dateAndTime")}>
          <input type="datetime-local" value={startsAt} onChange={(change) => setStartsAt(change.target.value)} dir="ltr" className={inputClass} />
        </Field>
        <Field label={t("eventCapacity")} hint={t("eventCapacityHint")}>
          <input inputMode="numeric" value={capacity} onChange={(change) => setCapacity(change.target.value.replace(/\D/g, ""))} dir="ltr" className={inputClass} />
        </Field>
        <Field label={t("eventPrice")} hint={t("eventPriceHint")}>
          <input inputMode="decimal" value={price} onChange={(change) => setPrice(change.target.value.replace(/[^\d.]/g, ""))} dir="ltr" className={inputClass} />
        </Field>
      </div>
    </Dialog>
  );
}

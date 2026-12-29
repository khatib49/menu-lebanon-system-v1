"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Cake, Check, Flame, Receipt } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { ServiceRequest, ServiceRequestType, TablePerson } from "@/lib/types";
import { useGuest } from "./guest-context";
import { Sheet } from "./rewards";

type TableService = { requests: ServiceRequest[]; people: TablePerson[] };

/** The table's recent calls and the people who joined rewards at it, refreshed every few seconds. */
function useTableService() {
  const { slug, table } = useGuest();
  const [service, setService] = useState<TableService>({ requests: [], people: [] });
  const refresh = useCallback(
    () =>
      api<TableService>(`/api/restaurants/${slug}/tables/${table}/requests`)
        .then(setService)
        .catch(() => undefined),
    [slug, table],
  );
  useEffect(() => {
    refresh();
    const interval = window.setInterval(refresh, 5000);
    return () => window.clearInterval(interval);
  }, [refresh]);
  return { ...service, refresh };
}

function useSendRequest(onSent: () => void) {
  const { slug, table } = useGuest();
  const [busy, setBusy] = useState<ServiceRequestType | null>(null);
  const send = async (body: { type: ServiceRequestType; personName?: string; timing?: string; note?: string }) => {
    setBusy(body.type);
    try {
      await api(`/api/restaurants/${slug}/tables/${table}/requests`, { method: "POST", body });
      onSent();
    } finally {
      setBusy(null);
    }
  };
  return { send, busy };
}

/**
 * One tap calls the waiter. `floating` is the round button that stays at the bottom of the menu while
 * the guest scrolls, so the waiter is always one tap away. `short` leaves room for another button next to it.
 */
export function CallWaiterButton({ floating = false, short = false }: { floating?: boolean; short?: boolean }) {
  const { t } = useLocale();
  const [called, setCalled] = useState(false);
  const { send, busy } = useSendRequest(() => setCalled(true));
  useEffect(() => {
    if (!called) {
      return;
    }
    const timer = window.setTimeout(() => setCalled(false), 4000);
    return () => window.clearTimeout(timer);
  }, [called]);
  if (floating) {
    return (
      <button
        type="button"
        onClick={() => send({ type: "waiter" })}
        disabled={busy !== null}
        aria-label={called ? t("waiterComing") : t("callWaiter")}
        className={cn(
          "flex size-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl border text-[10px] font-semibold shadow-lg transition active:scale-95",
          called ? "border-cedar bg-cedar text-white" : "border-sand bg-white text-ink",
        )}
      >
        {called ? <Check className="size-5" /> : <BellRing className="size-5" />}
        <span className="max-w-full truncate px-1" aria-hidden>
          {called ? t("waiterOnWay") : t("waiterShort")}
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => send({ type: "waiter" })}
      disabled={busy !== null}
      aria-label={t("callWaiter")}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition",
        called ? "bg-cedar text-white" : "bg-white text-ink",
      )}
    >
      {called ? <Check className="size-4" /> : <BellRing className="size-4" />}
      <span className="hidden whitespace-nowrap min-[380px]:inline">{called ? t(short ? "waiterOnWay" : "waiterComing") : t(short ? "waiterShort" : "callWaiter")}</span>
    </button>
  );
}

/** Guest home card: call the waiter, ask for the bill, or order a birthday cake for someone at the table. */
export function ServicePanel() {
  const { t } = useLocale();
  const { requests, people, refresh } = useTableService();
  const { send, busy } = useSendRequest(refresh);
  const [cakeOpen, setCakeOpen] = useState(false);
  const { restaurant, bill } = useGuest();
  // Asking for the bill makes sense only once the table has ordered something.
  const owesSomething = bill?.status === "open" && bill.summary.remaining > 0;
  const openOf = (type: ServiceRequestType) => requests.find((request) => request.type === type && request.status === "open");

  const actions: Array<{ type: ServiceRequestType; label: string; icon: typeof BellRing; pending: string }> = [
    { type: "waiter", label: t("callWaiter"), icon: BellRing, pending: t("waiterComing") },
    ...(owesSomething ? [{ type: "bill" as const, label: t("askBill"), icon: Receipt, pending: t("billComing") }] : []),
    ...(restaurant.options.coalService ? [{ type: "coal" as const, label: t("callCoal"), icon: Flame, pending: t("coalComing") }] : []),
  ];

  return (
    <Card className="space-y-3">
      <h2 className="font-bold">{t("service")}</h2>
      <div className={cn("grid gap-2", actions.length > 2 ? "grid-cols-2" : "grid-cols-3")}>
        {actions.map(({ type, label, icon: Icon, pending }) => {
          const open = openOf(type);
          return (
            <button
              key={type}
              type="button"
              disabled={busy !== null || Boolean(open)}
              onClick={() => send({ type })}
              className={cn(
                "flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold transition",
                open ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white active:scale-95",
              )}
            >
              {open ? <Check className="size-6" /> : <Icon className="size-6" />}
              {open ? pending : label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCakeOpen(true)}
          className="flex flex-col items-center gap-2 rounded-2xl border border-sand bg-white p-3 text-center text-xs font-semibold active:scale-95"
        >
          <Cake className="size-6 text-terracotta" />
          {t("birthdayCake")}
        </button>
      </div>
      {requests
        .filter((request) => request.type === "cake")
        .map((request) => (
          <p key={request.id} className="flex items-center gap-2 rounded-xl bg-sand/50 px-3 py-2 text-sm">
            <Cake className="size-4 text-terracotta" />
            <span className="flex-1">
              {t("cakeRequested")} <strong>{request.personName}</strong>
            </span>
            {request.status === "done" ? <span className="text-xs font-semibold text-cedar">{t("handled")}</span> : null}
          </p>
        ))}
      <CakeSheet
        key={String(cakeOpen)}
        open={cakeOpen}
        people={people}
        onClose={() => setCakeOpen(false)}
        onSend={async (body) => {
          await send({ type: "cake", ...body });
          setCakeOpen(false);
        }}
      />
    </Card>
  );
}

function CakeSheet({
  open,
  people,
  onClose,
  onSend,
}: {
  open: boolean;
  people: TablePerson[];
  onClose: () => void;
  onSend: (body: { personName: string; timing: "now" | "dessert"; note?: string }) => Promise<void>;
}) {
  const { t } = useLocale();
  // People whose birthday is this week come first and are picked by default.
  const sorted = [...people].sort((first, second) => Number(second.birthdaySoon) - Number(first.birthdaySoon));
  const [selected, setSelected] = useState<string>(sorted.find((person) => person.birthdaySoon)?.name ?? "");
  const [otherName, setOtherName] = useState("");
  const [timing, setTiming] = useState<"now" | "dessert">("dessert");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const personName = selected === "__other" || sorted.length === 0 ? otherName.trim() : selected;

  const chip = (active: boolean) =>
    cn(
      "rounded-full border px-4 py-2 text-sm font-medium transition",
      active ? "border-cedar bg-cedar text-white" : "border-sand bg-white",
    );

  return (
    <Sheet open={open} onClose={onClose} label={t("birthdayCake")}>
      <div className="space-y-5">
        <div className="flex items-center gap-3 pe-10">
          <span className="grid size-11 place-items-center rounded-2xl bg-terracotta-soft text-2xl">🎂</span>
          <div>
            <h2 className="text-lg font-bold">{t("birthdayCake")}</h2>
            <p className="text-xs text-muted">{t("cakeSurprise")}</p>
          </div>
        </div>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("whoIsItFor")}</h3>
          {sorted.length ? (
            <div className="flex flex-wrap gap-2">
              {sorted.map((person) => (
                <button key={person.customerId} type="button" onClick={() => setSelected(person.name)} className={chip(selected === person.name)}>
                  {person.name}
                  {person.birthdaySoon ? " 🎂" : ""}
                </button>
              ))}
              <button type="button" onClick={() => setSelected("__other")} className={chip(selected === "__other")}>
                {t("someoneElse")}
              </button>
            </div>
          ) : null}
          {selected === "__other" || sorted.length === 0 ? (
            <input
              value={otherName}
              onChange={(event) => setOtherName(event.target.value)}
              placeholder={t("theirName")}
              maxLength={60}
              className="w-full rounded-2xl border border-sand bg-white px-4 py-3 text-base outline-none focus:border-cedar sm:text-sm"
            />
          ) : null}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("whenToBring")}</h3>
          <div className="flex gap-2">
            <button type="button" onClick={() => setTiming("dessert")} className={chip(timing === "dessert")}>
              {t("bringWithDessert")}
            </button>
            <button type="button" onClick={() => setTiming("now")} className={chip(timing === "now")}>
              {t("bringNow")}
            </button>
          </div>
        </section>

        <label className="block space-y-2">
          <span className="text-sm font-semibold">{t("cakeMessage")}</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={140}
            className="w-full rounded-2xl border border-sand bg-white px-4 py-3 text-base outline-none focus:border-cedar sm:text-sm"
          />
        </label>

        <Button
          className="w-full"
          loading={busy}
          disabled={!personName}
          onClick={async () => {
            setBusy(true);
            try {
              await onSend({ personName, timing, note: note.trim() || undefined });
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("requestCake")}
        </Button>
      </div>
    </Sheet>
  );
}

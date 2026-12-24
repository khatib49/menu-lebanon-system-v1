"use client";

import { useState } from "react";
import { BellRing, Cake, Check, Flame, Receipt, UtensilsCrossed } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import { Dialog } from "@/features/dashboard/form-kit";
import { formatLbp, formatUsd } from "@/lib/format";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { StaffBoard, StaffCall, StaffOrder, StaffTable } from "@/lib/types";
import { ActButton } from "./act-button";
import { OrderLines, Waiting } from "./order-lines";
import type { StaffAct } from "./staff-app";

const callIcons = { waiter: BellRing, bill: Receipt, cake: Cake, coal: Flame };
const callWords = { waiter: "waiterCall", bill: "billCall", cake: "cakeCall", coal: "coalCall" } satisfies Record<StaffCall["type"], TranslationKey>;

type Job = { key: string; table: number; since: string } & ({ call: StaffCall } | { order: StaffOrder });

/** What waits for the waiter first (calls and ready orders, their own tables on top), then the tables and their bills. */
export function WaiterBoard({ board, act }: { board: StaffBoard; act: StaffAct }) {
  const { t } = useLocale();
  const floor = board.floor!;
  const mine = (table: number) => floor.myTables.includes(table);
  const [onlyMine, setOnlyMine] = useState(floor.myTables.length > 0);
  const [openTable, setOpenTable] = useState<number | null>(null);

  const waiting: Job[] = [
    ...floor.calls.map((call) => ({ key: call.id, table: call.table, since: call.createdAt, call })),
    ...board.orders.filter((order) => order.status === "ready").map((order) => ({ key: `order-${order.number}`, table: order.table, since: order.createdAt, order })),
  ].sort((first, second) => Number(mine(second.table)) - Number(mine(first.table)) || first.since.localeCompare(second.since));

  const showMine = onlyMine && floor.myTables.length > 0;
  const tables = floor.tables.filter((entry) => (showMine ? mine(entry.table) : entry.bill));
  const opened = floor.tables.find((entry) => entry.table === openTable);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-8">
      <section aria-live="polite">
        <h1 className="mb-3 flex items-center gap-2 text-xl font-bold">
          {t("needsYouNow")}
          {waiting.length ? <span className="rounded-full bg-terracotta px-2.5 py-0.5 text-sm text-white tabular-nums">{waiting.length}</span> : null}
        </h1>
        {waiting.length === 0 ? <Card className="p-6 text-center text-sm text-muted">{t("nothingWaiting")}</Card> : null}
        <ul className="space-y-3">
          {waiting.map((entry) => (
            <li key={entry.key}>
              {"call" in entry ? <CallCard call={entry.call} mine={mine(entry.table)} act={act} /> : <ReadyCard order={entry.order} mine={mine(entry.table)} act={act} />}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{t(showMine ? "myTables" : "allTables")}</h2>
          {floor.myTables.length ? (
            <div className="flex rounded-full bg-sand/60 p-1 text-sm font-semibold">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={onlyMine === value}
                  onClick={() => setOnlyMine(value)}
                  className={cn("min-h-11 rounded-full px-4", onlyMine === value ? "bg-white shadow-sm" : "text-muted")}
                >
                  {t(value ? "myTables" : "allTables")}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {tables.length === 0 ? <Card className="p-6 text-center text-sm text-muted">{t("noOpenTables")}</Card> : null}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tables.map((entry) => (
            <TableTile key={entry.table} entry={entry} cooking={cookingFor(board, entry.table)} onOpen={() => setOpenTable(entry.table)} />
          ))}
        </div>
      </section>

      <p className="flex items-center justify-between rounded-2xl bg-cedar-soft px-4 py-3 text-sm">
        {t("myTipsToday")}
        <bdi className="text-lg font-bold text-cedar tabular-nums">{formatUsd(floor.tipsToday)}</bdi>
      </p>

      {opened?.bill ? (
        <Dialog title={`${t("table")} ${opened.table}`} onClose={() => setOpenTable(null)}>
          <BillDetails
            bill={opened.bill}
            lbpRate={floor.lbpRate}
            clear={async () => {
              await act(`tables/${opened.table}`, "DELETE");
              setOpenTable(null);
            }}
          />
        </Dialog>
      ) : null}
    </div>
  );
}

const cookingFor = (board: StaffBoard, table: number): number =>
  board.orders.filter((order) => order.table === table && (order.status === "new" || order.status === "preparing")).length;

function TableName({ table, mine }: { table: number; mine: boolean }) {
  const { t } = useLocale();
  return (
    <span className="text-lg font-bold">
      {t("table")} {table}
      {mine ? <span className="ms-2 rounded-full bg-cedar-soft px-2 py-0.5 align-middle text-xs font-semibold text-cedar">{t("yourTable")}</span> : null}
    </span>
  );
}

function CallCard({ call, mine, act }: { call: StaffCall; mine: boolean; act: StaffAct }) {
  const { t } = useLocale();
  const Icon = callIcons[call.type];
  return (
    <Card className="space-y-4 border-terracotta/40 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-terracotta text-white">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <TableName table={call.table} mine={mine} />
          <p className="text-sm">
            {t(callWords[call.type])}
            {call.type === "cake" ? ` ${call.personName ?? ""} · ${t(call.timing === "now" ? "bringNow" : "bringWithDessert")}` : ""}
          </p>
          {call.note ? <p className="mt-1 rounded-lg bg-gold/20 px-2 py-1 text-sm font-semibold">{call.note}</p> : null}
        </div>
        <Waiting since={call.createdAt} long={3} />
      </div>
      <ActButton className="block" run={() => act(`requests/${call.id}`, "PATCH")}>
        <Check className="size-4" />
        {t("markHandled")}
      </ActButton>
    </Card>
  );
}

function ReadyCard({ order, mine, act }: { order: StaffOrder; mine: boolean; act: StaffAct }) {
  const { t } = useLocale();
  return (
    <Card className="space-y-4 border-cedar/40 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-cedar text-white">
          <UtensilsCrossed className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <TableName table={order.table} mine={mine} />
          <p className="text-sm">
            {t("readyToServe")} · <bdi>#{order.number}</bdi>
          </p>
        </div>
        <Waiting since={order.createdAt} long={20} />
      </div>
      <OrderLines lines={order.lines} />
      <ActButton className="block" run={() => act(`orders/${order.number}`, "PATCH", { status: "served" })}>
        <Check className="size-4" />
        {t("servedDone")}
      </ActButton>
    </Card>
  );
}

function TableTile({ entry, cooking, onOpen }: { entry: StaffTable; cooking: number; onOpen: () => void }) {
  const { t } = useLocale();
  const { bill } = entry;
  const state: { label: TranslationKey; tone: string } = !bill
    ? { label: "free", tone: "bg-sand text-muted" }
    : bill.status === "paid"
      ? { label: "fullyPaid", tone: "bg-cedar-soft text-cedar" }
      : bill.paid > 0
        ? { label: "partiallyPaid", tone: "bg-gold/20 text-ink" }
        : { label: "open", tone: "bg-terracotta-soft text-terracotta" };
  return (
    <button type="button" disabled={!bill} onClick={onOpen} className="rounded-3xl border border-sand bg-white p-4 text-start shadow-sm enabled:active:scale-[0.98] disabled:opacity-60">
      <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="font-bold">
          {t("table")} {entry.table}
        </span>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", state.tone)}>{t(state.label)}</span>
      </span>
      {bill ? (
        <span className="mt-3 block">
          <span className="block text-xs text-muted">{t("leftToPay")}</span>
          <bdi className="block text-lg font-bold tabular-nums">{formatUsd(bill.remaining)}</bdi>
        </span>
      ) : null}
      {cooking ? <span className="mt-1 block text-xs text-muted">{fill(t("inKitchen"), { count: cooking })}</span> : null}
    </button>
  );
}

function BillDetails({ bill, lbpRate, clear }: { bill: NonNullable<StaffTable["bill"]>; lbpRate: number; clear: () => Promise<void> }) {
  const { t, pick, locale } = useLocale();
  const row = (label: string, value: number, strong = false) => (
    <div className={cn("flex justify-between gap-3", strong && "text-lg font-bold")}>
      <span>{label}</span>
      <bdi className="tabular-nums">{formatUsd(value)}</bdi>
    </div>
  );
  return (
    <div className="space-y-4">
      <ul className="space-y-2">
        {bill.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-3">
            <span className="min-w-0">
              <span className="font-semibold tabular-nums">{line.quantity}×</span> {pick(line.name)}
              {line.modifiers.length || line.guestName ? (
                <span className="block text-sm text-muted">{[line.modifiers.map(pick).join(locale === "ar" ? "، " : ", "), line.guestName].filter(Boolean).join(" · ")}</span>
              ) : null}
            </span>
            <bdi className="tabular-nums">{formatUsd(line.unitPrice * line.quantity)}</bdi>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-sand pt-3">
        {bill.discount > 0 ? row(t("discount"), -bill.discount) : null}
        {row(t("total"), bill.total)}
        {bill.paid > 0 ? row(t("paid"), bill.paid) : null}
        {row(t("leftToPay"), bill.remaining, true)}
        {bill.remaining > 0 ? (
          <p className="text-end text-sm text-muted">
            <bdi>{formatLbp(bill.remaining, lbpRate)}</bdi>
          </p>
        ) : null}
      </div>
      {bill.awaiting > 0 ? (
        <p className="rounded-xl bg-gold/20 px-3 py-2 text-sm font-semibold">
          <bdi>{formatUsd(bill.awaiting)}</bdi> {t("whishWithOwner")}
        </p>
      ) : null}
      {bill.cash.map((payment) => (
        <p key={payment.id} className="flex items-center justify-between gap-3 rounded-xl bg-cedar-soft px-3 py-2 text-sm font-semibold">
          <span>
            {t("collectCash")} <bdi>{formatUsd(payment.total)}</bdi>
            {payment.change > 0 ? ` · ${fill(t("giveChange"), { amount: formatUsd(payment.change) })}` : ""}
          </span>
          <Waiting since={payment.createdAt} long={Infinity} />
        </p>
      ))}
      {bill.status === "paid" ? (
        <ActButton className="block" run={clear}>
          {t("clearForNext")}
        </ActButton>
      ) : null}
    </div>
  );
}

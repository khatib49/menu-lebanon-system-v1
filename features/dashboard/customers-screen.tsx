"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Cake, Check, Gift, MessageCircle, Percent, Search, Ticket, UserPlus, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatBirthday, formatCode, formatDate } from "@/lib/format";
import { fill, type TranslationKey } from "@/lib/i18n";
import { voucherLabels, whatsappLink } from "@/lib/rewards";
import type { CustomersData, MessageKind, Voucher } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

const messageLabels: Record<MessageKind, TranslationKey> = {
  welcome: "msgWelcome",
  extension: "msgExtension",
  birthday: "msgBirthday",
  birthday_extension: "msgBirthdayExtension",
  friend_thanks: "msgFriendThanks",
  stamp: "msgStamp",
  back_in_stock: "msgBackInStock",
  gift: "msgGift",
};

const statusTone: Record<Voucher["status"], string> = {
  active: "bg-cedar-soft text-cedar",
  redeemed: "bg-sand text-ink",
  expired: "bg-terracotta-soft text-terracotta",
};

/** Rewards programme: members, their codes, code redemption and the reminder outbox. */
export function CustomersScreen() {
  const { t } = useLocale();
  const { slug, refresh: refreshDashboard } = useDashboard();
  const [data, setData] = useState<CustomersData | null>(null);

  const load = useCallback(
    () =>
      api<CustomersData>(`/api/restaurants/${slug}/customers`)
        .then(setData)
        .catch(() => undefined),
    [slug],
  );

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 10000);
    return () => window.clearInterval(interval);
  }, [load]);

  const reload = useCallback(async () => {
    await Promise.all([load(), refreshDashboard()]);
  }, [load, refreshDashboard]);

  if (!data) {
    return <Spinner />;
  }

  const { stats } = data;
  const tiles: Array<{ label: TranslationKey; value: string; icon: typeof Users; tone: string }> = [
    { label: "members", value: String(stats.customers), icon: Users, tone: "bg-cedar-soft text-cedar" },
    { label: "joinedThisWeek", value: String(stats.joinedThisWeek), icon: UserPlus, tone: "bg-cedar-soft text-cedar" },
    { label: "activeCodes", value: String(stats.activeCodes), icon: Ticket, tone: "bg-gold/20 text-[#8a6417]" },
    { label: "redemptionRate", value: stats.redemptionRate === null ? "—" : `${stats.redemptionRate}%`, icon: Percent, tone: "bg-sand text-ink" },
    { label: "birthdaysThisWeek", value: String(stats.birthdaysThisWeek), icon: Cake, tone: "bg-terracotta-soft text-terracotta" },
    { label: "messagesToSend", value: String(stats.pendingMessages), icon: MessageCircle, tone: "bg-terracotta-soft text-terracotta" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-cedar text-white">
          <Users className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{t("customers")}</h1>
          <p className="text-sm text-muted">{t("customersHint")}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-4">
            <span className={cn("grid size-9 place-items-center rounded-xl", tone)}>
              <Icon className="size-4" />
            </span>
            <p className="mt-3 text-xs text-muted">{t(label)}</p>
            <p className="text-xl font-bold tabular-nums" dir="ltr">
              {value}
            </p>
          </Card>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <Outbox data={data} onChange={reload} />
          <CustomerList data={data} />
        </div>
        <div className="min-w-0 space-y-6">
          <RedeemCode onRedeemed={reload} />
          <RewardRules />
        </div>
      </div>
    </div>
  );
}

function Outbox({ data, onChange }: { data: CustomersData; onChange: () => Promise<void> }) {
  const { t, locale } = useLocale();
  const { slug } = useDashboard();
  const [busy, setBusy] = useState<string | null>(null);
  const pending = data.messages.filter((message) => message.status === "pending");
  const recentlySent = data.messages.filter((message) => message.status === "sent").slice(0, 5);

  const markSent = async (messageId: string) => {
    setBusy(messageId);
    try {
      await api(`/api/restaurants/${slug}/messages/${messageId}`, { method: "PATCH" });
      await onChange();
    } finally {
      setBusy(null);
    }
  };

  return (
    <section>
      <h2 className="mb-1 text-lg font-bold">{t("messagesToSend")}</h2>
      <p className="mb-3 text-sm text-muted">{t("messagingNote")}</p>
      <Card className="divide-y divide-sand p-0">
        {pending.length === 0 ? <p className="p-6 text-center text-sm text-muted">{t("noMessages")}</p> : null}
        {[...pending, ...recentlySent].map((message) => (
          <div key={message.id} className={cn("space-y-2 p-4", message.status === "sent" && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{message.customerName}</span>
              <span className="text-xs text-muted" dir="ltr">
                {message.phone}
              </span>
              <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-semibold">{t(messageLabels[message.kind])}</span>
              <span className="ms-auto text-xs text-muted">{formatDate(message.createdAt, locale)}</span>
            </div>
            <p className="rounded-2xl bg-cream p-3 text-sm" dir="auto">
              {message.body}
            </p>
            {message.status === "pending" ? (
              <div className="flex flex-wrap gap-2">
                <a
                  href={whatsappLink(message.phone, message.body)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => markSent(message.id)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-cedar px-4 py-2 text-xs font-semibold text-white hover:bg-cedar-dark"
                >
                  <MessageCircle className="size-4" />
                  {t("sendWhatsApp")}
                </a>
                <Button variant="secondary" onClick={() => markSent(message.id)} loading={busy === message.id} className="px-4 py-2 text-xs">
                  <Check className="size-4" />
                  {t("markSent")}
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-1 text-xs font-semibold text-cedar">
                <Check className="size-3.5" />
                {t("sent")}
              </p>
            )}
          </div>
        ))}
      </Card>
    </section>
  );
}

function CustomerList({ data }: { data: CustomersData }) {
  const { t, locale, pick } = useLocale();
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const customers = useMemo(
    () =>
      data.customers.filter(
        (customer) =>
          !normalized || customer.name.toLowerCase().includes(normalized) || customer.phone.replace(/\D/g, "").includes(normalized.replace(/\D/g, "") || "§"),
      ),
    [data.customers, normalized],
  );

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-lg font-bold">{t("members")}</h2>
        <label className="flex items-center gap-2 rounded-2xl border border-sand bg-white px-3 py-2 focus-within:border-cedar">
          <Search className="size-4 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchCustomers")}
            className="w-48 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-sand/40 text-xs text-muted">
            <tr>
              <th className="px-4 py-3 text-start font-medium">{t("yourName")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("phone")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("birthday")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("joined")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("codes")}</th>
              <th className="px-4 py-3 text-end font-medium">{t("friends")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand">
            {customers.map((customer) => (
              <tr key={customer.id} className="align-top">
                <td className="px-4 py-3 font-medium">{customer.name}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted" dir="ltr">
                  {customer.phone}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  {customer.birthday ? formatBirthday(customer.birthday.month, customer.birthday.day, locale) : "—"}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">{formatDate(customer.createdAt, locale)}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {customer.vouchers.map((voucher) => (
                      <span
                        key={voucher.id}
                        title={`${pick(voucherLabels[voucher.kind])} · ${formatDate(voucher.expiresAt, locale)}`}
                        className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold", statusTone[voucher.status])}
                      >
                        {voucher.kind === "birthday" ? <Cake className="size-3" /> : voucher.kind === "welcome" ? <Gift className="size-3" /> : <Percent className="size-3" />}
                        <span dir="ltr" className="font-mono">
                          {formatCode(voucher.code)}
                        </span>
                        {voucher.extended ? "+7" : ""}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3 text-end tabular-nums">{customer.friendsInvited || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

function RedeemCode({ onRedeemed }: { onRedeemed: () => Promise<void> }) {
  const { t } = useLocale();
  const { slug, data } = useDashboard();
  const [code, setCode] = useState("");
  const [table, setTable] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const openTables = data.tables.filter((entry) => entry.bill?.status === "open").map((entry) => entry.table);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/restaurants/${slug}/tables/${table}/vouchers`, { method: "POST", body: { code } });
      setMessage({ ok: true, text: `${t("codeApplied")} · ${t("table")} ${table}` });
      setCode("");
      await onRedeemed();
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : t("somethingWrong") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <h2 className="flex items-center gap-2 font-bold">
        <Ticket className="size-5 text-cedar" />
        {t("redeemCode")}
      </h2>
      <p className="text-sm text-muted">{t("redeemCodeHint")}</p>
      <form onSubmit={submit} className="space-y-2">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder={t("enterCode")}
          aria-label={t("enterCode")}
          dir="ltr"
          className="w-full rounded-2xl border border-sand bg-white px-4 py-3 font-mono tracking-widest outline-none placeholder:font-sans placeholder:tracking-normal focus:border-cedar"
        />
        <select
          value={table}
          onChange={(event) => setTable(event.target.value)}
          aria-label={t("table")}
          className="w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm outline-none focus:border-cedar"
        >
          <option value="">{t("table")}…</option>
          {openTables.map((number) => (
            <option key={number} value={number}>
              {t("table")} {number}
            </option>
          ))}
        </select>
        <Button type="submit" loading={busy} disabled={!code.trim() || !table} className="w-full">
          {t("apply")}
        </Button>
      </form>
      {message ? <p className={cn("text-sm", message.ok ? "text-cedar" : "text-terracotta")}>{message.text}</p> : null}
    </Card>
  );
}

function RewardRules() {
  const { t } = useLocale();
  const { data } = useDashboard();
  const rules = data.restaurant.rewards;
  const items: Array<{ icon: typeof Gift; text: string }> = [
    { icon: Gift, text: fill(t("ruleWelcome"), { days: rules.validDays }) },
    { icon: MessageCircle, text: fill(t("ruleExtension"), { extra: rules.extensionDays }) },
    { icon: Cake, text: fill(t("ruleBirthday"), { window: rules.birthdayWindowDays }) },
    { icon: UserPlus, text: fill(t("ruleFriend"), { percent: rules.friendPercent }) },
  ];
  return (
    <Card className="space-y-3">
      <h2 className="font-bold">{t("rewardRules")}</h2>
      <ul className="space-y-3 text-sm">
        {items.map(({ icon: Icon, text }) => (
          <li key={text} className="flex gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-cedar" />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

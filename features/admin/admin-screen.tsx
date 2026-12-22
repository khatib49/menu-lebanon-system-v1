"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Building2, CalendarPlus, Copy, CreditCard, ExternalLink, KeyRound, LayoutGrid, LogOut, Pause, Play, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, LanguageToggle, Logo, Spinner, cn } from "@/components/ui";
import { useSignOut } from "@/features/auth/login-screen";
import { BilingualInput, Dialog, ErrorNote, Field, inputClass } from "@/features/dashboard/form-kit";
import { StatusPill } from "@/features/dashboard/plan-screen";
import type { AdminOverview, EntitySummary } from "@/lib/admin";
import { ApiError, api } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import { businessTypeKeys, businessTypes, featureInfo, featureKeys } from "@/lib/platform";
import type { BillingCycle, BusinessType, FeatureKey, Plan } from "@/lib/types";

type StatusFilter = "all" | "trial" | "active" | "expired" | "suspended";

function useFormatDate() {
  const { locale } = useLocale();
  return (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { dateStyle: "medium" }) : "—";
}

/** The platform owner's panel: every business, its trial or subscription, and the plans. */
export function AdminScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const signOut = useSignOut("/admin/login");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [tab, setTab] = useState<"businesses" | "plans">("businesses");
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      api<AdminOverview>("/api/admin/overview")
        .then(setOverview)
        .catch((error: unknown) => {
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            router.replace("/admin/login?next=/admin");
            return;
          }
          setFailed(true);
        }),
    [router],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="min-h-dvh bg-cream">
      <header className="flex flex-wrap items-center gap-3 border-b border-sand bg-white px-4 py-3 lg:px-8">
        <Logo />
        <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-bold text-white">{t("superAdmin")}</span>
        <nav className="ms-4 flex gap-1">
          {(
            [
              ["businesses", Building2, t("businesses")],
              ["plans", LayoutGrid, t("plansAndFeatures")],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn("inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium", tab === key ? "bg-cedar text-white" : "hover:bg-sand/60")}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </nav>
        <span className="flex-1" />
        <LanguageToggle />
        <button type="button" onClick={() => void signOut()} className="inline-flex items-center gap-1.5 rounded-full border border-sand px-3 py-1.5 text-xs font-medium hover:bg-sand/60">
          <LogOut className="size-3.5" />
          {t("signOut")}
        </button>
      </header>
      <main className="mx-auto max-w-6xl p-4 lg:p-8">
        {failed && !overview ? (
          <p className="py-24 text-center text-muted">{t("somethingWrong")}</p>
        ) : !overview ? (
          <Spinner />
        ) : tab === "businesses" ? (
          <Businesses overview={overview} reload={load} />
        ) : (
          <PlansEditor plans={overview.plans} reload={load} />
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "warn" | "bad" }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums", tone === "good" && "text-cedar", tone === "warn" && "text-[#8a6417]", tone === "bad" && "text-terracotta")}>{value}</p>
    </Card>
  );
}

function Businesses({ overview, reload }: { overview: AdminOverview; reload: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const formatDate = useFormatDate();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const { stats } = overview;

  const normalized = query.trim().toLowerCase();
  const rows = overview.entities.filter((entity) => {
    const status = entity.access.status === "cancelled" ? "active" : entity.access.status;
    const matchesQuery =
      !normalized ||
      entity.name.en.toLowerCase().includes(normalized) ||
      entity.name.ar.includes(normalized) ||
      entity.owner.email.includes(normalized) ||
      entity.slug.includes(normalized);
    return (filter === "all" || status === filter) && matchesQuery;
  });
  const selectedEntity = overview.entities.find((entity) => entity.slug === selected);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-bold">{t("businesses")}</h1>
        <ResetDemos reload={reload} />
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" />
          {t("addBusiness")}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Stat label={t("businesses")} value={stats.entities} />
        <Stat label={t("payingBusinesses")} value={stats.active} tone="good" />
        <Stat label={t("onTrial")} value={stats.trials} tone="warn" />
        <Stat label={t("status_expired")} value={stats.expired} tone="bad" />
        <Stat label="MRR" value={formatUsd(stats.mrr)} tone="good" />
        <Stat label={t("collected30")} value={formatUsd(stats.collectedLast30Days)} />
      </div>
      {stats.trialsEndingThisWeek > 0 ? (
        <p className="rounded-2xl bg-gold/15 px-4 py-3 text-sm">{fill(t("trialsEndingSoon"), { count: stats.trialsEndingThisWeek })}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-sand bg-white px-3 py-2">
          <Search className="size-4 text-muted" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchBusinesses")} className="w-full bg-transparent text-sm outline-none" />
        </label>
        {(["all", "trial", "active", "expired", "suspended"] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn("rounded-full px-3 py-1.5 text-xs font-semibold", filter === key ? "bg-ink text-white" : "bg-white")}
          >
            {key === "all" ? t("all") : t(`status_${key}` as const)}
          </button>
        ))}
      </div>

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-sand text-start text-xs text-muted">
            <tr>
              <th className="px-4 py-3 text-start font-medium">{t("business")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("owner")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("plan")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("status")}</th>
              <th className="px-4 py-3 text-start font-medium">{t("endsOn")}</th>
              <th className="px-4 py-3 text-end font-medium">{t("orders30")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand">
            {rows.map((entity) => (
              <tr key={entity.slug} className="cursor-pointer hover:bg-cream" onClick={() => setSelected(entity.slug)}>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-3">
                    <EntityMark entity={entity} />
                    <span className="min-w-0">
                      <button type="button" className="block truncate text-start font-semibold hover:underline">
                        {pick(entity.name)}
                      </button>
                      <span className="block text-xs text-muted">
                        {pick(businessTypes[entity.type].label)} · /{entity.slug}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="block">{entity.owner.name}</span>
                  <span className="block text-xs text-muted" dir="ltr">
                    {entity.owner.email}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {pick(entity.access.planName)}
                  <span className="block text-xs text-muted">{t(entity.subscription.cycle === "yearly" ? "billedYearly" : "billedMonthly")}</span>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={entity.access.status} />
                </td>
                <td className="px-4 py-3 text-xs">
                  {formatDate(entity.access.endsAt)}
                  {entity.access.daysLeft !== undefined ? <span className="block text-muted">{fill(t("daysLeft"), { days: entity.access.daysLeft })}</span> : null}
                </td>
                <td className="px-4 py-3 text-end tabular-nums">
                  {entity.ordersLast30Days}
                  <span className="block text-xs text-muted">{formatUsd(entity.salesLast30Days)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="py-12 text-center text-muted">{t("noResults")}</p> : null}
      </Card>

      {creating ? <CreateBusinessDialog plans={overview.plans} onClose={() => setCreating(false)} onCreated={reload} /> : null}
      {selectedEntity ? <BusinessDialog entity={selectedEntity} plans={overview.plans} onClose={() => setSelected(null)} reload={reload} /> : null}
    </div>
  );
}

/** Puts the demo businesses back to their starting data, to begin each sales demo clean. Asks once more before it does. */
function ResetDemos({ reload }: { reload: () => Promise<void> }) {
  const { t } = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = async () => {
    if (!confirming) {
      setConfirming(true);
      setDone(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/reset-demo", { method: "POST" });
      await reload();
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="order-last flex w-full flex-wrap items-center gap-3 rounded-2xl bg-sand/40 px-4 py-3">
      <p className="min-w-52 flex-1 text-sm text-muted" role="status">
        {done ? <span className="font-semibold text-cedar">{t("resetDemoDone")}</span> : t("resetDemoHint")}
      </p>
      <Button variant={confirming ? "danger" : "secondary"} loading={busy} onClick={() => void reset()}>
        <RotateCcw className="size-4" />
        {t(confirming ? "resetDemoConfirm" : "resetDemo")}
      </Button>
      {error ? <ErrorNote message={error} /> : null}
    </div>
  );
}

function EntityMark({ entity }: { entity: EntitySummary }) {
  return entity.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={entity.logo} alt="" className="size-10 shrink-0 rounded-xl border border-sand bg-white object-contain p-0.5" />
  ) : (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl text-lg" style={{ background: `${entity.primary}22` }}>
      {businessTypes[entity.type].emoji}
    </span>
  );
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm">
      <span className="text-muted">{label}</span>
      <code className="flex-1 truncate font-semibold" dir="ltr">
        {value}
      </code>
      <button
        type="button"
        aria-label={t("copy")}
        onClick={() => {
          void navigator.clipboard?.writeText(value).then(() => setCopied(true));
        }}
        className="rounded-lg p-1 hover:bg-sand"
      >
        {copied ? "✓" : <Copy className="size-4" />}
      </button>
    </div>
  );
}

function CreateBusinessDialog({ plans, onClose, onCreated }: { plans: Plan[]; onClose: () => void; onCreated: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const [type, setType] = useState<BusinessType>("restaurant");
  const [name, setName] = useState({ ar: "", en: "" });
  const [slug, setSlug] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [trialDays, setTrialDays] = useState("14");
  const [tableCount, setTableCount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ entity: EntitySummary; ownerPassword: string } | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ entity: EntitySummary; ownerPassword: string }>("/api/admin/entities", {
        method: "POST",
        body: { type, nameEn: name.en, nameAr: name.ar, slug, ownerName, ownerEmail, ownerPhone, planId, cycle, trialDays: Number(trialDays), tableCount: Number(tableCount) },
      });
      setCreated(result);
      await onCreated();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return (
      <Dialog title={t("businessCreated")} onClose={onClose} footer={<Button onClick={onClose}>{t("done")}</Button>}>
        <p className="text-sm">{fill(t("businessCreatedHint"), { name: pick(created.entity.name) })}</p>
        <div className="space-y-2 rounded-2xl bg-sand/50 p-3">
          <CopyLine label={t("signInLink")} value={`${origin}/login`} />
          <CopyLine label={t("email")} value={created.entity.owner.email} />
          <CopyLine label={t("password")} value={created.ownerPassword} />
          <CopyLine label={t("guestMenu")} value={`${origin}/r/${created.entity.slug}/t/1`} />
        </div>
        <p className="text-xs text-terracotta">{t("passwordShownOnce")}</p>
      </Dialog>
    );
  }

  return (
    <Dialog
      title={t("addBusiness")}
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button loading={busy} onClick={submit}>
            {t("create")}
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("businessType")}</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
          {businessTypeKeys.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={type === key}
              onClick={() => setType(key)}
              className={cn("flex flex-col items-center gap-1 rounded-2xl border p-2 text-xs", type === key ? "border-cedar bg-cedar-soft font-semibold" : "border-sand bg-white")}
            >
              <span className="text-2xl">{businessTypes[key].emoji}</span>
              {pick(businessTypes[key].label)}
            </button>
          ))}
        </div>
      </fieldset>
      <BilingualInput label={t("businessName")} value={name} onChange={setName} maxLength={60} />
      <Field label={t("linkName")} hint={`/r/${slug || "…"}/t/1`}>
        <input dir="ltr" value={slug} placeholder={name.en.toLowerCase().replace(/[^a-z0-9]+/g, "-")} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("ownerName")}>
          <input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} className={inputClass} />
        </Field>
        <Field label={t("email")}>
          <input type="email" dir="ltr" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} className={inputClass} />
        </Field>
        <Field label={t("phone")}>
          <input type="tel" dir="ltr" value={ownerPhone} placeholder="+961" onChange={(event) => setOwnerPhone(event.target.value)} className={inputClass} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label={t("plan")}>
          <select value={planId} onChange={(event) => setPlanId(event.target.value)} className={inputClass}>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {pick(plan.name)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("billing")}>
          <CycleSelect value={cycle} onChange={setCycle} />
        </Field>
        <Field label={t("trialDays")} hint={t("trialDaysHint")}>
          <input inputMode="numeric" dir="ltr" value={trialDays} onChange={(event) => setTrialDays(event.target.value.replace(/\D/g, ""))} className={inputClass} />
        </Field>
        <Field label={pick(businessTypes[type].spotWord)}>
          <input inputMode="numeric" dir="ltr" value={tableCount} onChange={(event) => setTableCount(event.target.value.replace(/\D/g, ""))} className={inputClass} />
        </Field>
      </div>
      <ErrorNote message={error} />
    </Dialog>
  );
}

function CycleSelect({ value, onChange }: { value: BillingCycle; onChange: (value: BillingCycle) => void }) {
  const { t } = useLocale();
  return (
    <select value={value} onChange={(event) => onChange(event.target.value as BillingCycle)} className={inputClass}>
      <option value="monthly">{t("monthly")}</option>
      <option value="yearly">{t("yearly")}</option>
    </select>
  );
}

function BusinessDialog({ entity, plans, onClose, reload }: { entity: EntitySummary; plans: Plan[]; onClose: () => void; reload: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const formatDate = useFormatDate();
  const { subscription, access } = entity;
  const [planId, setPlanId] = useState(subscription.planId);
  const [cycle, setCycle] = useState<BillingCycle>(subscription.cycle);
  const [extendDays, setExtendDays] = useState("7");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const plan = plans.find((candidate) => candidate.id === planId);
  const price = plan ? (cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice) : 0;

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await action();
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(null);
    }
  };
  const patch = (body: Record<string, unknown>) => api(`/api/admin/entities/${entity.slug}`, { method: "PATCH", body });

  return (
    <Dialog title={pick(entity.name)} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-3">
        <EntityMark entity={entity} />
        <div className="flex-1 text-sm">
          <p className="font-semibold">
            {pick(businessTypes[entity.type].label)} · {entity.owner.name}
          </p>
          <p className="text-xs text-muted" dir="ltr">
            {entity.owner.email} {entity.owner.phone ? `· ${entity.owner.phone}` : ""}
          </p>
          <p className="text-xs text-muted">
            {t("referralCode")}: <span className="font-mono" dir="ltr">{entity.referralCode}</span>
            {entity.referredBy ? ` · ${t("referredBy")} /${entity.referredBy}` : ""}
            {entity.selfSignup ? ` · ${t("selfSignup")}` : ""}
          </p>
        </div>
        <StatusPill status={access.status} />
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <a href={`/r/${entity.slug}/t/1`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 font-medium">
          <ExternalLink className="size-3.5" />
          {t("guestMenu")}
        </a>
        <Link href={`/dashboard/${entity.slug}`} className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-1.5 font-medium">
          <ExternalLink className="size-3.5" />
          {t("ownerDashboard")}
        </Link>
      </div>

      <Card className="space-y-1 p-4 text-sm">
        <p>
          <span className="font-semibold">{pick(access.planName)}</span> · {t(subscription.cycle === "yearly" ? "billedYearly" : "billedMonthly")}
        </p>
        <p className="text-muted">
          {fill(t(subscription.status === "trial" ? "trialEndsOn" : "periodEndsOn"), { date: formatDate(access.endsAt) })}
          {access.daysLeft !== undefined ? ` · ${fill(t("daysLeft"), { days: access.daysLeft })}` : ""}
        </p>
        <p className="text-xs text-muted">
          {t("since")} {formatDate(subscription.startedAt)} · {entity.itemCount} {t("itemsWord")} · {entity.tableCount} {pick(businessTypes[entity.type].spotWord)}
        </p>
      </Card>

      <section className="space-y-3">
        <h3 className="font-semibold">{t("planAndPayment")}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("plan")}>
            <select value={planId} onChange={(event) => setPlanId(event.target.value)} className={inputClass}>
              {plans.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {pick(candidate.name)} · {formatUsd(candidate.monthlyPrice)}/{t("month")} · {formatUsd(candidate.yearlyPrice)}/{t("year")}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("billing")}>
            <CycleSelect value={cycle} onChange={setCycle} />
          </Field>
          <Field label={t("amountReceived")} hint={fill(t("planPrice"), { price: formatUsd(price) })}>
            <input inputMode="decimal" dir="ltr" placeholder={String(price)} value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
          </Field>
          <Field label={t("paymentNote")}>
            <input value={note} placeholder={t("paymentNotePlaceholder")} onChange={(event) => setNote(event.target.value)} className={inputClass} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button loading={busy === "pay"} onClick={() => run("pay", () => api(`/api/admin/entities/${entity.slug}/payments`, { method: "POST", body: { planId, cycle, amount, note } }))}>
            <CreditCard className="size-4" />
            {t("recordPayment")}
          </Button>
          <Button variant="secondary" loading={busy === "plan"} disabled={planId === subscription.planId && cycle === subscription.cycle} onClick={() => run("plan", () => patch({ action: "change_plan", planId, cycle }))}>
            {t("changePlanOnly")}
          </Button>
        </div>
        <p className="text-xs text-muted">{t("recordPaymentHint")}</p>
      </section>

      {subscription.status === "trial" ? (
        <section className="flex flex-wrap items-end gap-2">
          <Field label={t("extendTrial")} className="w-32">
            <input inputMode="numeric" dir="ltr" value={extendDays} onChange={(event) => setExtendDays(event.target.value.replace(/\D/g, ""))} className={inputClass} />
          </Field>
          <Button variant="secondary" loading={busy === "extend"} onClick={() => run("extend", () => patch({ action: "extend_trial", days: Number(extendDays) }))}>
            <CalendarPlus className="size-4" />
            {fill(t("addDays"), { days: extendDays || 0 })}
          </Button>
        </section>
      ) : null}

      {subscription.payments.length > 0 ? (
        <section>
          <h3 className="mb-2 font-semibold">{t("paymentHistory")}</h3>
          <ul className="divide-y divide-sand rounded-2xl border border-sand bg-white text-sm">
            {subscription.payments.map((payment) => (
              <li key={payment.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <span className="font-semibold tabular-nums" dir="ltr">
                  {formatUsd(payment.amount)}
                </span>
                <span className="text-muted">{t(payment.cycle === "yearly" ? "yearly" : "monthly")}</span>
                <span className="flex-1 text-xs text-muted">
                  {formatDate(payment.periodStart)} → {formatDate(payment.periodEnd)}
                  {payment.note ? ` · ${payment.note}` : ""}
                </span>
                <span className="text-xs text-muted">{formatDate(payment.paidAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {newPassword ? (
        <div className="space-y-2 rounded-2xl bg-sand/50 p-3">
          <CopyLine label={t("email")} value={entity.owner.email} />
          <CopyLine label={t("password")} value={newPassword} />
          <p className="text-xs text-terracotta">{t("passwordShownOnce")}</p>
        </div>
      ) : null}

      <ErrorNote message={error} />

      <section className="flex flex-wrap gap-2 border-t border-sand pt-4">
        <Button
          variant="secondary"
          loading={busy === "password"}
          onClick={() =>
            run("password", async () => {
              const result = await api<{ ownerPassword: string }>(`/api/admin/entities/${entity.slug}/password`, { method: "POST" });
              setNewPassword(result.ownerPassword);
            })
          }
        >
          <KeyRound className="size-4" />
          {t("resetPassword")}
        </Button>
        {subscription.status === "active" ? (
          <Button variant="secondary" loading={busy === "cancel"} onClick={() => run("cancel", () => patch({ action: "cancel" }))}>
            {t("cancelRenewal")}
          </Button>
        ) : null}
        {access.status === "suspended" ? (
          <Button variant="secondary" loading={busy === "resume"} onClick={() => run("resume", () => patch({ action: "resume" }))}>
            <Play className="size-4" />
            {t("resume")}
          </Button>
        ) : (
          <Button variant="secondary" loading={busy === "suspend"} onClick={() => run("suspend", () => patch({ action: "suspend" }))}>
            <Pause className="size-4" />
            {t("suspend")}
          </Button>
        )}
        <span className="flex-1" />
        <Button
          variant="danger"
          loading={busy === "delete"}
          onClick={() => {
            if (window.prompt(fill(t("confirmDeleteBusiness"), { slug: entity.slug })) === entity.slug) {
              void run("delete", async () => {
                await api(`/api/admin/entities/${entity.slug}`, { method: "DELETE" });
                onClose();
              });
            }
          }}
        >
          <Trash2 className="size-4" />
          {t("delete")}
        </Button>
      </section>
    </Dialog>
  );
}

function PlansEditor({ plans, reload }: { plans: Plan[]; reload: () => Promise<void> }) {
  const { t } = useLocale();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("plansAndFeatures")}</h1>
        <p className="text-sm text-muted">{t("plansHint")}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} reload={reload} />
        ))}
      </div>
    </div>
  );
}

function PlanCard({ plan, reload }: { plan: Plan; reload: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const [monthly, setMonthly] = useState(String(plan.monthlyPrice));
  const [yearly, setYearly] = useState(String(plan.yearlyPrice));
  const [maxTables, setMaxTables] = useState(String(plan.maxTables));
  const [features, setFeatures] = useState<FeatureKey[]>(plan.features);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api(`/api/admin/plans/${plan.id}`, { method: "PATCH", body: { monthlyPrice: monthly, yearlyPrice: yearly, maxTables: Number(maxTables), features } });
      await reload();
      setMessage(t("saved"));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <p className="text-lg font-bold">{pick(plan.name)}</p>
        <p className="text-xs text-muted">{pick(plan.description)}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label={`${t("monthly")} $`}>
          <input inputMode="decimal" dir="ltr" value={monthly} onChange={(event) => setMonthly(event.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
        <Field label={`${t("yearly")} $`}>
          <input inputMode="decimal" dir="ltr" value={yearly} onChange={(event) => setYearly(event.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
        <Field label={t("maxTables")}>
          <input inputMode="numeric" dir="ltr" value={maxTables} onChange={(event) => setMaxTables(event.target.value.replace(/\D/g, ""))} className={inputClass} />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t("featuresAllowed")}</legend>
        {featureKeys.map((feature) => (
          <label key={feature} className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={features.includes(feature)}
              onChange={() => setFeatures((current) => (current.includes(feature) ? current.filter((key) => key !== feature) : [...current, feature]))}
              className="mt-0.5 size-4 accent-cedar"
            />
            <span>
              <span className="block">{pick(featureInfo[feature].name)}</span>
              <span className="block text-xs text-muted">{pick(featureInfo[feature].description)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <Button loading={busy} onClick={save}>
          {t("save")}
        </Button>
        {message ? <span className="text-sm text-muted">{message}</span> : null}
      </div>
    </Card>
  );
}

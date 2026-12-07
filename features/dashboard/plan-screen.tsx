"use client";

import { useEffect, useState } from "react";
import { Check, Lock } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import { businessTypes, featureInfo, featureKeys } from "@/lib/platform";
import type { LocalizedText, Plan } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { BilingualInput, ErrorNote, Field, inputClass } from "./form-kit";

export function PlanScreen() {
  const { t, pick, locale } = useLocale();
  const { data } = useDashboard();
  const { access } = data.restaurant;
  const [plans, setPlans] = useState<Plan[]>([]);

  useEffect(() => {
    api<{ plans: Plan[] }>("/api/plans")
      .then((result) => setPlans(result.plans))
      .catch(() => undefined);
  }, []);

  const endsAt = access.endsAt ? new Date(access.endsAt).toLocaleDateString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { dateStyle: "long" }) : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("planAndSettings")}</h1>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1">
            <p className="text-sm text-muted">{t("yourPlan")}</p>
            <p className="text-2xl font-bold">{pick(access.planName)}</p>
          </div>
          <StatusPill status={access.status} />
        </div>
        <p className="text-sm text-muted">
          {t(access.cycle === "yearly" ? "billedYearly" : "billedMonthly")}
          {endsAt ? ` · ${fill(t(access.status === "trial" ? "trialEndsOn" : "periodEndsOn"), { date: endsAt })}` : ""}
          {access.daysLeft !== undefined ? ` · ${fill(t("daysLeft"), { days: access.daysLeft })}` : ""}
        </p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {featureKeys.map((feature) => {
            const on = access.features.includes(feature);
            return (
              <li key={feature} className={cn("flex items-start gap-2 rounded-xl p-2 text-sm", on ? "bg-cedar-soft" : "bg-sand/40 text-muted")}>
                {on ? <Check className="mt-0.5 size-4 shrink-0 text-cedar" /> : <Lock className="mt-0.5 size-4 shrink-0" />}
                <span>
                  <span className="block font-medium">{pick(featureInfo[feature].name)}</span>
                  <span className="block text-xs text-muted">{pick(featureInfo[feature].description)}</span>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted">
          {fill(t("tablesOnPlan"), { count: access.maxTables, spot: pick(businessTypes[data.restaurant.type].spotWord) })} · {t("upgradeHint")}
        </p>
      </Card>

      {plans.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id} className={cn("space-y-3", plan.id === access.planId && "border-cedar ring-2 ring-cedar/20")}>
              <p className="text-lg font-bold">{pick(plan.name)}</p>
              <p className="text-sm text-muted">{pick(plan.description)}</p>
              <p dir="ltr" className="text-start">
                <span className="text-2xl font-bold">{formatUsd(plan.monthlyPrice)}</span>
                <span className="text-sm text-muted"> / {t("month")}</span>
                <span className="block text-xs text-muted">
                  {formatUsd(plan.yearlyPrice)} / {t("year")}
                </span>
              </p>
              <ul className="space-y-1 text-xs">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-1.5">
                    <Check className="size-3.5 text-cedar" />
                    {pick(featureInfo[feature].name)}
                  </li>
                ))}
              </ul>
              {plan.id === access.planId ? <p className="text-xs font-semibold text-cedar">{t("currentPlan")}</p> : null}
            </Card>
          ))}
        </div>
      ) : null}

      <BusinessSettings />
    </div>
  );
}

export function StatusPill({ status }: { status: "trial" | "active" | "cancelled" | "expired" | "suspended" }) {
  const { t } = useLocale();
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1 text-xs font-semibold",
        status === "active" && "bg-cedar-soft text-cedar",
        status === "trial" && "bg-gold/20 text-ink",
        status === "cancelled" && "bg-sand text-ink",
        (status === "expired" || status === "suspended") && "bg-terracotta-soft text-terracotta",
      )}
    >
      {t(`status_${status}` as const)}
    </span>
  );
}

function BusinessSettings() {
  const { t, pick } = useLocale();
  const { data, slug, refresh } = useDashboard();
  const { restaurant } = data;
  const [name, setName] = useState<LocalizedText>(restaurant.name);
  const [tagline, setTagline] = useState<LocalizedText>(restaurant.tagline);
  const [address, setAddress] = useState<LocalizedText>(restaurant.address);
  const [lbpRate, setLbpRate] = useState(String(restaurant.lbpRate));
  const [tableCount, setTableCount] = useState(String(restaurant.tableCount));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await api(`/api/restaurants/${slug}/settings`, {
        method: "PATCH",
        body: { name, tagline, address, lbpRate: Number(lbpRate), tableCount: Number(tableCount) },
      });
      await refresh();
      setMessage(t("saved"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-bold">{t("businessDetails")}</h2>
      <BilingualInput label={t("businessName")} value={name} onChange={setName} maxLength={60} />
      <BilingualInput label={t("taglineLabel")} value={tagline} onChange={setTagline} />
      <BilingualInput label={t("addressLabel")} value={address} onChange={setAddress} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("lbpRateLabel")}>
          <input inputMode="numeric" dir="ltr" value={lbpRate} onChange={(event) => setLbpRate(event.target.value.replace(/\D/g, ""))} className={inputClass} />
        </Field>
        <Field
          label={fill(t("spotCount"), { spot: pick(businessTypes[restaurant.type].spotWord) })}
          hint={fill(t("tablesOnPlan"), { count: restaurant.access.maxTables, spot: pick(businessTypes[restaurant.type].spotWord) })}
        >
          <input inputMode="numeric" dir="ltr" value={tableCount} onChange={(event) => setTableCount(event.target.value.replace(/\D/g, ""))} className={inputClass} />
        </Field>
      </div>
      <ErrorNote message={error} />
      <div className="flex items-center gap-3">
        <Button loading={busy} onClick={save}>
          {t("save")}
        </Button>
        {message ? <span className="text-sm text-cedar">{message}</span> : null}
      </div>
    </Card>
  );
}

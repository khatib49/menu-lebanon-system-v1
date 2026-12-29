"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Copy, FlaskConical, Gift, Lightbulb, Megaphone, Percent, Plus, Settings2, Smartphone, Stamp, Star, Trash2, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { FeatureKey, GrowthData, LocalizedText, Promotion, PromotionSuggestion, PromotionTarget, VenueOptions } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { BilingualInput, Dialog, ErrorNote, Field, ImageField, Switch, inputClass } from "./form-kit";
import { MenuLinkCard } from "./menu-link-card";
import { TakeawaySettingsCard } from "./takeaway-settings";
import { WifiSettingsCard } from "./wifi-settings";

const dayKeys = ["daySun", "dayMon", "dayTue", "dayWed", "dayThu", "dayFri", "daySat"] as const;

function hourLabel(hour: number): string {
  return `${String(hour % 24).padStart(2, "0")}:00`;
}

/** Promotions, venue services, stamp card, gift cards, photo tests, reviews and referrals. */
export function GrowthScreen() {
  const { t } = useLocale();
  const { slug, data: dashboard } = useDashboard();
  const [growth, setGrowth] = useState<GrowthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const has = (feature: FeatureKey) => dashboard.restaurant.access.features.includes(feature);

  const load = useCallback(
    () =>
      api<GrowthData>(`/api/restaurants/${slug}/growth`)
        .then(setGrowth)
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong"))),
    [slug, t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{t("growthTitle")}</h1>
        <p className="text-sm text-muted">{t("growthHint")}</p>
      </div>
      <ErrorNote message={error} />
      {growth === null ? <Spinner /> : null}
      {growth ? (
        <>
          <MenuLinkCard />
          <TakeawaySettingsCard />
          <WifiSettingsCard />
          {has("promotions") ? <Promotions growth={growth} onChange={load} /> : <Locked title={t("promotionsTitle")} />}
          <VenueServices />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <StampsAndReviews growth={growth} />
            <Referral growth={growth} />
          </div>
          {has("gift_cards") ? <GiftCards growth={growth} /> : <Locked title={t("giftCardsTitle")} />}
          <AbTests growth={growth} />
        </>
      ) : null}
    </div>
  );
}

function SectionTitle({ icon: Icon, title, hint, action }: { icon: typeof Gift; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon className="size-5 text-cedar" />
          {title}
        </h2>
        {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      </div>
      {action}
    </div>
  );
}

function Locked({ title }: { title: string }) {
  const { t } = useLocale();
  return (
    <p className="rounded-3xl border border-dashed border-sand p-5 text-sm text-muted">
      <span className="font-semibold text-ink">{title}</span> · {t("notInPlan")}
    </p>
  );
}

function Promotions({ growth, onChange }: { growth: GrowthData; onChange: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const { slug, refresh } = useDashboard();
  const [editing, setEditing] = useState<Promotion | "new" | null>(null);
  const [draft, setDraft] = useState<Partial<Promotion> | null>(null);
  const [suggestion, setSuggestion] = useState<PromotionSuggestion | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (request: () => Promise<unknown>) => {
    setError(null);
    try {
      await request();
      await Promise.all([onChange(), refresh()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    }
  };

  const suggest = async () => {
    setSuggesting(true);
    setError(null);
    try {
      setSuggestion(await api<PromotionSuggestion>(`/api/restaurants/${slug}/promotions/suggest`, { method: "POST" }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <section className="space-y-3">
      <SectionTitle
        icon={Percent}
        title={t("promotionsTitle")}
        hint={t("promotionsHint")}
        action={
          <div className="flex gap-2">
            <Button variant="secondary" className="px-3 py-2" loading={suggesting} onClick={suggest}>
              <Lightbulb className="size-4" />
              {t("smartSuggest")}
            </Button>
            <Button
              className="px-3 py-2"
              onClick={() => {
                setDraft(null);
                setEditing("new");
              }}
            >
              <Plus className="size-4" />
              {t("newPromotion")}
            </Button>
          </div>
        }
      />
      <ErrorNote message={error} />
      {suggestion ? (
        <Card className="space-y-3 border-gold bg-gold/10">
          <p className="flex items-center gap-2 font-bold">
            <Lightbulb className="size-5 text-gold" />
            {pick(suggestion.name)} · −{suggestion.percent}%
          </p>
          <p className="text-sm">{pick(suggestion.reason)}</p>
          <p className="text-sm text-muted">
            {suggestion.days.map((day) => t(dayKeys[day])).join(" · ")} · <bdi dir="ltr">{hourLabel(suggestion.startHour)}–{hourLabel(suggestion.endHour)}</bdi>
          </p>
          <div className="flex gap-2">
            <Button
              className="px-3 py-2"
              onClick={() => {
                setDraft({ name: suggestion.name, percent: suggestion.percent, days: suggestion.days, startHour: suggestion.startHour, endHour: suggestion.endHour });
                setEditing("new");
                setSuggestion(null);
              }}
            >
              {t("useSuggestion")}
            </Button>
            <Button variant="ghost" className="px-3 py-2" onClick={() => setSuggestion(null)}>
              {t("dismiss")}
            </Button>
          </div>
        </Card>
      ) : null}
      {growth.promotions.length === 0 ? <p className="rounded-3xl border border-dashed border-sand p-6 text-center text-sm text-muted">{t("noPromotions")}</p> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {growth.promotions.map((promotion) => {
          const running = growth.activePromotionIds.includes(promotion.id);
          return (
            <Card key={promotion.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="text-start" onClick={() => setEditing(promotion)}>
                  <p className="font-bold">
                    {pick(promotion.name)} <span className="text-terracotta">−{promotion.percent}%</span>
                  </p>
                  <p className="text-sm text-muted">
                    {promotion.days.map((day) => t(dayKeys[day])).join(" · ")} · <bdi dir="ltr">{hourLabel(promotion.startHour)}–{hourLabel(promotion.endHour)}</bdi>
                  </p>
                </button>
                {running ? <span className="shrink-0 rounded-full bg-terracotta px-2.5 py-1 text-xs font-bold text-white">{t("runningNow")}</span> : null}
              </div>
              <div className="flex items-center justify-between">
                <Switch
                  checked={promotion.active}
                  label={t("active")}
                  onChange={(active) => void run(() => api(`/api/restaurants/${slug}/promotions/${promotion.id}`, { method: "PATCH", body: { active } }))}
                />
                <button
                  type="button"
                  aria-label={`${t("delete")} ${pick(promotion.name)}`}
                  className="grid size-9 place-items-center rounded-xl text-terracotta hover:bg-terracotta-soft"
                  onClick={() => {
                    if (window.confirm(t("confirmDeletePromotion"))) {
                      void run(() => api(`/api/restaurants/${slug}/promotions/${promotion.id}`, { method: "DELETE" }));
                    }
                  }}
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </Card>
          );
        })}
      </div>
      {editing ? (
        <PromotionDialog
          promotion={editing === "new" ? null : editing}
          draft={draft}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            await Promise.all([onChange(), refresh()]);
          }}
        />
      ) : null}
    </section>
  );
}

function PromotionDialog({ promotion, draft, onClose, onSaved }: { promotion: Promotion | null; draft: Partial<Promotion> | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t, pick } = useLocale();
  const { slug, data } = useDashboard();
  const start = promotion ?? draft ?? {};
  const [name, setName] = useState<LocalizedText>(start.name ?? { ar: "", en: "" });
  const [percent, setPercent] = useState(String(start.percent ?? 20));
  const [kind, setKind] = useState<Promotion["kind"]>(start.kind ?? "happy_hour");
  const [days, setDays] = useState<number[]>(start.days ?? [1, 2, 3, 4]);
  const [startHour, setStartHour] = useState(start.startHour ?? 15);
  const [endHour, setEndHour] = useState(start.endHour ?? 18);
  const [target, setTarget] = useState<PromotionTarget>(start.target ?? { kind: "all" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const categoryIds = target.kind === "categories" ? target.ids : [];

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = { name, percent: Number(percent), kind, days, startHour, endHour, target, active: promotion?.active ?? true };
      await api(promotion ? `/api/restaurants/${slug}/promotions/${promotion.id}` : `/api/restaurants/${slug}/promotions`, { method: promotion ? "PATCH" : "POST", body });
      await onSaved();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={promotion ? t("editPromotion") : t("newPromotion")}
      onClose={onClose}
      footer={
        <Button loading={busy} onClick={save}>
          {t("save")}
        </Button>
      }
    >
      <ErrorNote message={error} />
      <BilingualInput label={t("promotionName")} value={name} onChange={setName} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("discountPercent")}>
          <input inputMode="numeric" value={percent} onChange={(event) => setPercent(event.target.value.replace(/\D/g, ""))} dir="ltr" className={inputClass} />
        </Field>
        <Field label={t("promotionKind")}>
          <select value={kind} onChange={(event) => setKind(event.target.value as Promotion["kind"])} className={inputClass}>
            <option value="happy_hour">{t("happyHour")}</option>
            <option value="end_of_day">{t("endOfDaySale")}</option>
          </select>
        </Field>
      </div>
      <fieldset className="space-y-1.5 text-sm font-medium">
        <legend className="mb-1.5">{t("days")}</legend>
        <div className="flex flex-wrap gap-1.5">
          {dayKeys.map((key, day) => (
            <button
              key={key}
              type="button"
              aria-pressed={days.includes(day)}
              onClick={() => setDays(days.includes(day) ? days.filter((other) => other !== day) : [...days, day].sort())}
              className={cn("rounded-xl border px-3 py-2 text-sm", days.includes(day) ? "border-cedar bg-cedar text-white" : "border-sand bg-white")}
            >
              {t(key)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("fromHour")}>
          <select value={startHour} onChange={(event) => setStartHour(Number(event.target.value))} className={inputClass} dir="ltr">
            {Array.from({ length: 24 }, (_, hour) => (
              <option key={hour} value={hour}>
                {hourLabel(hour)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("toHour")}>
          <select value={endHour} onChange={(event) => setEndHour(Number(event.target.value))} className={inputClass} dir="ltr">
            {Array.from({ length: 24 }, (_, index) => index + 1).map((hour) => (
              <option key={hour} value={hour}>
                {hour === 24 ? "24:00" : hourLabel(hour)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <fieldset className="space-y-1.5 text-sm font-medium">
        <legend className="mb-1.5">{t("appliesTo")}</legend>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={target.kind === "all"}
            onClick={() => setTarget({ kind: "all" })}
            className={cn("rounded-xl border px-3 py-2 text-sm", target.kind === "all" ? "border-cedar bg-cedar text-white" : "border-sand bg-white")}
          >
            {t("wholeMenu")}
          </button>
          {data.restaurant.categories.map((category) => {
            const chosen = categoryIds.includes(category.id);
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={chosen}
                onClick={() => {
                  const ids = chosen ? categoryIds.filter((id) => id !== category.id) : [...categoryIds, category.id];
                  setTarget(ids.length ? { kind: "categories", ids } : { kind: "all" });
                }}
                className={cn("rounded-xl border px-3 py-2 text-sm", chosen ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
              >
                {pick(category.name)}
              </button>
            );
          })}
        </div>
      </fieldset>
    </Dialog>
  );
}

function VenueServices() {
  const { t, pick } = useLocale();
  const { slug, data, refresh } = useDashboard();
  const restaurant = data.restaurant;
  const [options, setOptions] = useState<VenueOptions>(restaurant.options);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = (feature: FeatureKey) => restaurant.access.features.includes(feature);
  const set = (change: Partial<VenueOptions>) => {
    setSaved(false);
    setOptions({ ...options, ...change });
  };
  const card = options.stampCard;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/restaurants/${slug}/settings`, {
        method: "PATCH",
        body: {
          options: {
            ...options,
            // Saved by its own card (and the pause switch on the orders board), so this form never overwrites it.
            takeaway: undefined,
            whatsapp: options.whatsapp ?? "",
            whatsappOrders: options.whatsappOrders ?? false,
            googleReviewUrl: options.googleReviewUrl ?? "",
            whish: options.whish?.number.trim() ? options.whish : "",
            games: { enabled: options.games?.enabled ?? false, stampScore: options.games?.stampScore ?? null },
          },
        },
      });
      await refresh();
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3">
      <SectionTitle icon={Settings2} title={t("servicesTitle")} hint={t("servicesHint")} />
      <Card className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Switch checked={options.pickup} disabled={!has("pickup")} label={t("optionPickup")} onChange={(pickup) => set({ pickup })} />
          <Switch checked={options.reservations} disabled={!has("reservations")} label={t("optionReservations")} onChange={(reservations) => set({ reservations })} />
          <Switch checked={options.coalService} label={t("optionCoal")} onChange={(coalService) => set({ coalService })} />
          <Switch checked={options.prescriptions} label={t("optionPrescriptions")} onChange={(prescriptions) => set({ prescriptions })} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("whatsappNumber")} hint={t("whatsappNumberHint")}>
            <input value={options.whatsapp ?? ""} onChange={(event) => set({ whatsapp: event.target.value, whatsappOrders: event.target.value.trim() ? options.whatsappOrders : false })} placeholder="+961 70 000 000" dir="ltr" className={inputClass} />
          </Field>
          <Field label={t("googleReviewLink")} hint={t("googleReviewLinkHint")}>
            <input value={options.googleReviewUrl ?? ""} onChange={(event) => set({ googleReviewUrl: event.target.value })} placeholder="https://g.page/r/…/review" dir="ltr" className={inputClass} />
          </Field>
        </div>
        <div className="space-y-2 rounded-2xl bg-cream p-4">
          <Switch
            checked={Boolean(options.whatsappOrders)}
            disabled={!has("ordering") || !options.whatsapp?.trim()}
            label={t("optionWhatsappOrders")}
            onChange={(whatsappOrders) => set({ whatsappOrders })}
          />
          <p className="text-xs text-muted">{options.whatsapp?.trim() ? t("optionWhatsappOrdersHint") : t("optionWhatsappOrdersNeedsNumber")}</p>
        </div>
        <div className="space-y-3 rounded-2xl bg-cream p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Switch checked={card.enabled} label={t("stampCard")} onChange={(enabled) => set({ stampCard: { ...card, enabled } })} />
            <label className="flex items-center gap-2 text-sm">
              {t("stampsNeeded")}
              <input
                type="number"
                min={2}
                max={20}
                value={card.stampsNeeded}
                onChange={(event) => set({ stampCard: { ...card, stampsNeeded: Number(event.target.value) } })}
                className={cn(inputClass, "w-20")}
                dir="ltr"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="self-center text-sm text-muted">{t("stampRewardFrom")}</span>
            {restaurant.categories.map((category) => {
              const chosen = card.categoryIds.includes(category.id);
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={chosen}
                  onClick={() => set({ stampCard: { ...card, categoryIds: chosen ? card.categoryIds.filter((id) => id !== category.id) : [...card.categoryIds, category.id] } })}
                  className={cn("rounded-xl border px-3 py-1.5 text-sm", chosen ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
                >
                  {pick(category.name)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="space-y-3 rounded-2xl bg-cream p-4">
          <p className="flex items-center gap-2 font-semibold">
            <Smartphone className="size-4 text-cedar" />
            {t("whishSettings")}
          </p>
          <p className="text-xs text-muted">{t("whishSettingsHint")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("whishNumber")}>
              <input
                value={options.whish?.number ?? ""}
                onChange={(event) => set({ whish: { ...options.whish, number: event.target.value } })}
                placeholder="+961 70 000 000"
                dir="ltr"
                className={inputClass}
              />
            </Field>
            <Field label={t("whishAccountName")}>
              <input
                value={options.whish?.name ?? ""}
                onChange={(event) => set({ whish: { number: options.whish?.number ?? "", ...options.whish, name: event.target.value } })}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="max-w-48">
            <ImageField
              slug={slug}
              value={options.whish?.qr}
              label={t("whishQr")}
              aspect="aspect-square"
              contain
              onChange={(qr) => set({ whish: { number: options.whish?.number ?? "", ...options.whish, qr } })}
            />
          </div>
        </div>
        <div className="space-y-3 rounded-2xl bg-cream p-4">
          <Switch
            checked={options.games?.enabled ?? false}
            label={t("gamesSetting")}
            onChange={(enabled) => set({ games: { ...options.games, enabled } })}
          />
          <p className="text-xs text-muted">{t("gamesSettingHint")}</p>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            {t("gamesStampScore")}
            <input
              type="number"
              min={5}
              max={500}
              value={options.games?.stampScore ?? ""}
              disabled={!options.games?.enabled || !card.enabled}
              onChange={(event) => set({ games: { enabled: options.games?.enabled ?? false, stampScore: event.target.value ? Number(event.target.value) : undefined } })}
              placeholder="—"
              className={cn(inputClass, "w-24")}
              dir="ltr"
            />
            <span className="text-xs text-muted">{card.enabled ? t("gamesStampScoreHint") : t("gamesNeedStampCard")}</span>
          </label>
        </div>
        <ErrorNote message={error} />
        <div className="flex items-center gap-3">
          <Button loading={busy} onClick={save}>
            {t("save")}
          </Button>
          {saved ? <span className="text-sm text-cedar">{t("saved")}</span> : null}
        </div>
      </Card>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-cream p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-xl font-bold">{value}</p>
    </div>
  );
}

function StampsAndReviews({ growth }: { growth: GrowthData }) {
  const { t } = useLocale();
  return (
    <Card className="space-y-4">
      <SectionTitle icon={Stamp} title={t("stampCard")} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t("stampMembers")} value={growth.stamps.members} />
        <Stat label={t("stampsGiven")} value={growth.stamps.stampsGiven} />
        <Stat label={t("treatsEarned")} value={growth.stamps.rewardsEarned} />
      </div>
      <SectionTitle icon={Star} title={t("reviews")} hint={t("reviewsRoutingHint")} />
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t("happyReviews")} value={growth.reviews.happy} />
        <Stat label={t("unhappyReviews")} value={growth.reviews.unhappy} />
        <Stat label={t("sentToGoogle")} value={growth.reviews.googleInvites} />
      </div>
    </Card>
  );
}

function Referral({ growth }: { growth: GrowthData }) {
  const { t, pick } = useLocale();
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/signup?ref=${growth.referral.code}`;
  return (
    <Card className="space-y-4">
      <SectionTitle icon={Megaphone} title={t("referTitle")} hint={t("referHint")} />
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-cream px-3 py-2.5 text-sm" dir="ltr">
          {link || `/signup?ref=${growth.referral.code}`}
        </code>
        <Button
          variant="secondary"
          className="px-3 py-2"
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(() => setCopied(true));
          }}
        >
          <Copy className="size-4" />
          {copied ? t("copied") : t("copy")}
        </Button>
      </div>
      <p className="text-sm">
        <Users className="me-1 inline size-4 text-muted" />
        {fill(t("referredCount"), { count: growth.referral.referred.length })}
      </p>
      <ul className="space-y-1 text-sm">
        {growth.referral.referred.map((venue, index) => (
          <li key={index} className="flex justify-between">
            <span>{pick(venue.name)}</span>
            <span className={venue.rewarded ? "text-cedar" : "text-muted"}>{venue.rewarded ? t("freeMonthEarned") : venue.status}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function GiftCards({ growth }: { growth: GrowthData }) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const sold = growth.giftCards.reduce((sum, card) => sum + card.amount, 0);
  const outstanding = growth.giftCards.reduce((sum, card) => sum + card.balance, 0);
  return (
    <section className="space-y-3">
      <SectionTitle
        icon={Gift}
        title={t("giftCardsTitle")}
        action={
          <a href={`/r/${slug}/gift`} target="_blank" rel="noreferrer" className="text-sm font-semibold text-cedar underline">
            {t("openGiftPage")}
          </a>
        }
      />
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t("giftCardsSold")} value={growth.giftCards.length} />
        <Stat label={t("giftValueSold")} value={<Money value={sold} showLbp={false} />} />
        <Stat label={t("giftOutstanding")} value={<Money value={outstanding} showLbp={false} />} />
      </div>
      {growth.giftCards.length ? (
        <div className="overflow-x-auto rounded-3xl border border-sand bg-white">
          <table className="w-full text-sm">
            <thead className="text-start text-xs text-muted">
              <tr>
                <th className="px-4 py-2 text-start">{t("code")}</th>
                <th className="px-4 py-2 text-start">{t("fromName")}</th>
                <th className="px-4 py-2 text-start">{t("toName")}</th>
                <th className="px-4 py-2 text-end">{t("amount")}</th>
                <th className="px-4 py-2 text-end">{t("balanceLeft")}</th>
              </tr>
            </thead>
            <tbody>
              {growth.giftCards.map((card) => (
                <tr key={card.id} className="border-t border-sand">
                  <td className="px-4 py-2 font-mono" dir="ltr">
                    {card.code}
                  </td>
                  <td className="px-4 py-2">{card.fromName}</td>
                  <td className="px-4 py-2">{card.toName}</td>
                  <td className="px-4 py-2 text-end" dir="ltr">
                    ${card.amount}
                  </td>
                  <td className="px-4 py-2 text-end" dir="ltr">
                    ${card.balance}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function AbTests({ growth }: { growth: GrowthData }) {
  const { t, pick } = useLocale();
  const rate = (variant: { views: number; orders: number }) => (variant.views ? (variant.orders / variant.views) * 100 : 0);
  return (
    <section className="space-y-3">
      <SectionTitle icon={FlaskConical} title={t("photoTests")} hint={t("photoTestsHint")} />
      {growth.abTests.length === 0 ? <p className="rounded-3xl border border-dashed border-sand p-6 text-center text-sm text-muted">{t("noPhotoTests")}</p> : null}
      <div className="grid gap-3 lg:grid-cols-2">
        {growth.abTests.map((test) => {
          const [a, b] = [rate(test.stats.a), rate(test.stats.b)];
          const enough = test.stats.a.views + test.stats.b.views >= 40;
          return (
            <Card key={test.itemId} className="space-y-3 p-4">
              <p className="font-bold">{pick(test.name)}</p>
              <div className="grid grid-cols-2 gap-3">
                {(["a", "b"] as const).map((variant) => {
                  const photo = variant === "a" ? test.photo : test.photoB;
                  const value = variant === "a" ? a : b;
                  const winner = enough && value > (variant === "a" ? b : a);
                  return (
                    <div key={variant} className={cn("space-y-1 rounded-2xl border p-2", winner ? "border-cedar bg-cedar-soft" : "border-sand")}>
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
                      ) : (
                        <div className="aspect-[4/3] rounded-xl bg-sand" />
                      )}
                      <p className="text-xs text-muted">
                        {t(variant === "a" ? "photoA" : "photoB")} · {fill(t("viewsOrders"), { views: test.stats[variant].views, orders: test.stats[variant].orders })}
                      </p>
                      <p className="font-bold" dir="ltr">
                        {value.toFixed(1)}%
                      </p>
                    </div>
                  );
                })}
              </div>
              {!enough ? <p className="text-xs text-muted">{t("needMoreViews")}</p> : null}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

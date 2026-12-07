"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Cake, Check, Gift, Share2, Ticket, UserPlus, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatCode, formatDate } from "@/lib/format";
import { fill } from "@/lib/i18n";
import { voucherLabels } from "@/lib/rewards";
import type { BillView, PublicVoucher } from "@/lib/types";
import type { JoinResult } from "@/lib/retention";
import { useGuest } from "./guest-context";

type SavedRewards = {
  /** Whether this phone already answered the free-appetizer offer. */
  answered?: "joined" | "declined";
  codes: string[];
  inviteCode?: string;
};

const storageKey = (slug: string) => `tawla-rewards:${slug}`;
const changeEvent = "tawla-rewards-change";

function readSaved(slug: string): SavedRewards {
  try {
    const stored = window.localStorage.getItem(storageKey(slug));
    return stored ? (JSON.parse(stored) as SavedRewards) : { codes: [] };
  } catch {
    return { codes: [] };
  }
}

const emptySaved = JSON.stringify({ codes: [] });

/** Rewards saved on this phone (codes, invite link, whether the offer was answered). */
export function useSavedRewards(slug: string) {
  const raw = useSyncExternalStore(
    (onChange) => {
      window.addEventListener(changeEvent, onChange);
      window.addEventListener("storage", onChange);
      return () => {
        window.removeEventListener(changeEvent, onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => window.localStorage.getItem(storageKey(slug)) ?? emptySaved,
    () => emptySaved,
  );
  const saved = JSON.parse(raw) as SavedRewards;
  const update = useCallback(
    (change: (current: SavedRewards) => SavedRewards) => {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(change(readSaved(slug))));
      window.dispatchEvent(new Event(changeEvent));
    },
    [slug],
  );
  return { saved, update };
}

/** Full-height bottom sheet used by the rewards and service screens. */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const { t } = useLocale();
  if (!open) {
    return null;
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-cream p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" onClick={onClose} aria-label={t("close")} className="absolute end-4 top-4 rounded-full p-2 hover:bg-sand">
          <X className="size-5" />
        </button>
        {children}
      </div>
    </div>
  );
}

const inputClass =
  "w-full rounded-2xl border border-sand bg-white px-4 py-3 text-base outline-none focus:border-cedar sm:text-sm";

/** Name, phone, optional birthday and consent. Used by the menu popup and the friend invite page. */
export function JoinForm({
  slug,
  table,
  inviteCode,
  onResult,
}: {
  slug: string;
  table?: number;
  inviteCode?: string;
  onResult: (result: JoinResult) => void;
}) {
  const { t, locale } = useLocale();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const months = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat(locale === "ar" ? "ar-LB" : "en-GB", { month: "long" }).format(new Date(2024, index, 1)),
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api<JoinResult>(`/api/restaurants/${slug}/rewards/join`, {
        method: "POST",
        body: {
          name,
          phone,
          birthday: day && month ? { day: Number(day), month: Number(month) } : undefined,
          marketingConsent: consent,
          locale,
          table,
          inviteCode,
        },
      });
      onResult(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t("yourName")}</span>
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={60} className={inputClass} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t("phoneNumber")}</span>
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="+961 70 123 456"
          dir="ltr"
          className={cn(inputClass, "text-start")}
        />
      </label>
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">{t("birthdayOptional")}</legend>
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <select aria-label={t("day")} value={day} onChange={(event) => setDay(event.target.value)} className={inputClass}>
            <option value="">{t("day")}</option>
            {Array.from({ length: 31 }, (_, index) => (
              <option key={index} value={index + 1}>
                {index + 1}
              </option>
            ))}
          </select>
          <select aria-label={t("month")} value={month} onChange={(event) => setMonth(event.target.value)} className={inputClass}>
            <option value="">{t("month")}</option>
            {months.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <label className="flex items-start gap-3 rounded-2xl bg-white p-3 text-sm">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-[var(--color-cedar)]"
        />
        <span>{t("consentLabel")}</span>
      </label>
      {error ? <p className="text-sm text-terracotta">{error}</p> : null}
      <Button type="submit" loading={busy} disabled={!consent || !name.trim() || !phone.trim()} className="w-full">
        {t("getMyCode")}
      </Button>
    </form>
  );
}

/** A reward code as a ticket: what it gives, the code and its dates. */
export function VoucherTicket({ voucher, action }: { voucher: PublicVoucher; action?: ReactNode }) {
  const { t, pick, locale } = useLocale();
  const upcoming = voucher.status === "active" && new Date(voucher.validFrom) > new Date();
  const label =
    voucher.percent !== undefined ? `${pick(voucherLabels[voucher.kind])} · ${voucher.percent}%` : pick(voucherLabels[voucher.kind]);
  const Icon = voucher.kind === "birthday" ? Cake : voucher.kind === "welcome" ? Gift : Ticket;
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-2xl border border-dashed p-3",
        voucher.status === "active" ? "border-cedar bg-cedar-soft/60" : "border-sand bg-white opacity-70",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-cedar">
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block font-mono text-lg font-bold tracking-widest" dir="ltr">
          {formatCode(voucher.code)}
        </span>
        <span className="block text-xs text-muted">
          {voucher.status === "redeemed"
            ? t("statusRedeemed")
            : voucher.status === "expired"
              ? t("statusExpired")
              : `${upcoming ? `${t("statusUpcoming")} · ` : ""}${t("codeValidUntil")} ${formatDate(voucher.expiresAt, locale)}`}
          {voucher.extended && voucher.status === "active" ? <span className="ms-1 font-semibold text-cedar">{t("extendedWeek")}</span> : null}
        </span>
      </span>
      {action}
    </div>
  );
}

/** Share link that lets a friend join with the friend discount. */
export function InviteFriend({ slug, inviteCode }: { slug: string; inviteCode: string }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  const [copied, setCopied] = useState(false);
  const percent = restaurant.rewards.friendPercent;
  const share = async () => {
    const url = `${window.location.origin}/r/${slug}/join?ref=${inviteCode}`;
    const text = fill(t("inviteMessage"), { place: pick(restaurant.name), percent });
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
    } catch {
      // The share sheet was closed, or the clipboard is blocked: nothing to do.
    }
  };
  return (
    <div className="space-y-2 rounded-2xl bg-white p-4">
      <p className="flex items-center gap-2 font-semibold">
        <UserPlus className="size-4 text-cedar" />
        {t("inviteFriend")}
      </p>
      <p className="text-sm text-muted">{fill(t("inviteFriendBody"), { percent })}</p>
      <Button variant="secondary" onClick={share} className="w-full">
        {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
        {copied ? t("linkCopied") : t("shareInvite")}
      </Button>
    </div>
  );
}

/** Result screen after joining: the code, the birthday gift and "add another person". */
function JoinDone({
  result,
  onAnother,
  onClose,
}: {
  result: JoinResult;
  onAnother: () => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const { slug } = useGuest();
  return (
    <div className="space-y-4">
      {result.status === "joined" ? (
        <>
          <div className="text-center">
            <p className="text-4xl">🎉</p>
            <h2 className="mt-2 text-xl font-bold">{t("yourCode")}</h2>
          </div>
          <VoucherTicket voucher={result.voucher} />
          {result.birthdayVoucher ? (
            <>
              <p className="text-center text-sm font-semibold">{t("birthdayGiftReady")}</p>
              <VoucherTicket voucher={result.birthdayVoucher} />
            </>
          ) : null}
          <p className="text-center text-xs text-muted">{t("codeSentByMessage")}</p>
          <InviteFriend slug={slug} inviteCode={result.inviteCode} />
        </>
      ) : (
        <div className="space-y-2 py-4 text-center">
          <p className="text-4xl">👋</p>
          <p className="font-medium">{t("alreadyMember")}</p>
        </div>
      )}
      <div className="grid gap-2">
        <Button variant="secondary" onClick={onAnother}>
          <UserPlus className="size-4" />
          {t("addAnotherPerson")}
        </Button>
        <Button onClick={onClose}>{t("done")}</Button>
      </div>
    </div>
  );
}

/** "Free appetizer on your next visit?" → sign-up form → code. */
export function RewardsSheet({ open, startAt, onClose }: { open: boolean; startAt: "offer" | "form"; onClose: () => void }) {
  const { t } = useLocale();
  const { slug, table } = useGuest();
  const { update } = useSavedRewards(slug);
  const [step, setStep] = useState<"offer" | "form" | "done">(startAt);
  const [result, setResult] = useState<JoinResult | null>(null);
  const [formKey, setFormKey] = useState(0);

  const decline = () => {
    update((current) => ({ ...current, answered: current.answered ?? "declined" }));
    onClose();
  };

  const onResult = (joined: JoinResult) => {
    setResult(joined);
    setStep("done");
    update((current) => ({
      answered: "joined",
      codes:
        joined.status === "joined"
          ? [...new Set([...current.codes, joined.voucher.code, ...(joined.birthdayVoucher ? [joined.birthdayVoucher.code] : [])])]
          : current.codes,
      inviteCode: current.inviteCode ?? (joined.status === "joined" ? joined.inviteCode : undefined),
    }));
  };

  return (
    <Sheet open={open} onClose={step === "offer" ? decline : onClose} label={t("joinRewards")}>
      {step === "offer" ? (
        <div className="space-y-5 pt-4 text-center">
          <div className="mx-auto grid size-20 place-items-center rounded-full bg-gold/20 text-5xl">🎁</div>
          <h2 className="text-2xl font-bold leading-snug">{t("offerTitle")}</h2>
          <p className="text-muted">{t("offerBody")}</p>
          <div className="grid gap-2">
            <Button onClick={() => setStep("form")} className="py-4 text-base">
              {t("offerYes")}
            </Button>
            <Button variant="ghost" onClick={decline}>
              {t("offerNo")}
            </Button>
          </div>
        </div>
      ) : step === "form" ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 pe-10">
            <span className="grid size-11 place-items-center rounded-2xl bg-gold/20 text-2xl">🎁</span>
            <h2 className="text-lg font-bold leading-snug">{t("joinRewards")}</h2>
          </div>
          <JoinForm key={formKey} slug={slug} table={table} onResult={onResult} />
        </div>
      ) : result ? (
        <JoinDone
          result={result}
          onAnother={() => {
            setFormKey((key) => key + 1);
            setStep("form");
          }}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

/** Shows the offer a moment after a guest first opens the menu, once per phone. */
export function RewardsOfferPopup() {
  const { slug } = useGuest();
  const { saved } = useSavedRewards(slug);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const shouldOffer = !saved.answered && !dismissed;

  useEffect(() => {
    if (!shouldOffer) {
      return;
    }
    const timer = window.setTimeout(() => setOpen(true), 1200);
    return () => window.clearTimeout(timer);
  }, [shouldOffer]);

  return (
    <RewardsSheet
      open={open}
      startAt="offer"
      onClose={() => {
        setOpen(false);
        setDismissed(true);
      }}
    />
  );
}

/** Applies a reward code to this table's bill. */
export function CodeInput({ onApplied, initialCode = "" }: { onApplied?: (bill: BillView) => void; initialCode?: string }) {
  const { t } = useLocale();
  const { slug, table, setBill } = useGuest();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      // Gift card codes start with GIFT; the others are reward codes.
      const kind = code.trim().toUpperCase().startsWith("GIFT") ? "bill/gift" : "vouchers";
      const { bill } = await api<{ bill: BillView }>(`/api/restaurants/${slug}/tables/${table}/${kind}`, {
        method: "POST",
        body: { code },
      });
      setBill(bill);
      setCode("");
      setMessage({ ok: true, text: t("codeApplied") });
      onApplied?.(bill);
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : t("somethingWrong") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={apply} className="space-y-2">
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase())}
          placeholder={t("enterCode")}
          aria-label={t("enterCode")}
          dir="ltr"
          maxLength={12}
          className={cn(inputClass, "font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal")}
        />
        <Button type="submit" variant="secondary" loading={busy} disabled={!code.trim()}>
          {t("apply")}
        </Button>
      </div>
      {message ? <p className={cn("text-sm", message.ok ? "text-cedar" : "text-terracotta")}>{message.text}</p> : null}
    </form>
  );
}

/** Guest home card: saved codes (with one-tap use), a code box, the invite link and the join button. */
export function RewardsCard() {
  const { t } = useLocale();
  const { slug, table, setBill } = useGuest();
  const { saved } = useSavedRewards(slug);
  const [vouchers, setVouchers] = useState<PublicVoucher[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [error, setError] = useState("");
  const codesKey = saved.codes.join(",");

  const load = useCallback(() => {
    if (!codesKey) {
      return Promise.resolve();
    }
    return api<{ vouchers: PublicVoucher[] }>(`/api/restaurants/${slug}/rewards/lookup`, {
      method: "POST",
      body: { codes: codesKey.split(",") },
    })
      .then((data) => setVouchers(data.vouchers))
      .catch(() => undefined);
  }, [slug, codesKey]);

  useEffect(() => {
    load();
  }, [load]);

  const applySavedCode = async (code: string) => {
    setApplying(code);
    setError("");
    try {
      // Gift card codes start with GIFT; the others are reward codes.
      const kind = code.trim().toUpperCase().startsWith("GIFT") ? "bill/gift" : "vouchers";
      const { bill } = await api<{ bill: BillView }>(`/api/restaurants/${slug}/tables/${table}/${kind}`, {
        method: "POST",
        body: { code },
      });
      setBill(bill);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setApplying(null);
    }
  };

  const now = new Date();
  return (
    <>
      {saved.answered !== "joined" ? (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex items-center gap-4 rounded-3xl border border-gold/40 bg-gold/10 p-4 text-start shadow-sm"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-gold/25 text-2xl">🎁</span>
          <span className="flex-1">
            <span className="block font-semibold">{t("joinRewards")}</span>
            <span className="block text-sm text-muted">{t("joinRewardsHint")}</span>
          </span>
        </button>
      ) : null}

      <Card className="space-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          <Ticket className="size-5 text-cedar" />
          {vouchers.length ? t("myRewards") : t("haveACode")}
        </h2>
        {vouchers.map((voucher) => {
          const usable = voucher.status === "active" && new Date(voucher.validFrom) <= now;
          return (
            <VoucherTicket
              key={voucher.code}
              voucher={voucher}
              action={
                usable ? (
                  <Button onClick={() => applySavedCode(voucher.code)} loading={applying === voucher.code} className="shrink-0 px-3 py-2 text-xs">
                    {t("useHere")}
                  </Button>
                ) : null
              }
            />
          );
        })}
        {error ? <p className="text-sm text-terracotta">{error}</p> : null}
        <CodeInput onApplied={() => load()} />
        {saved.inviteCode ? <InviteFriend slug={slug} inviteCode={saved.inviteCode} /> : null}
        {saved.answered === "joined" ? (
          <button type="button" onClick={() => setSheetOpen(true)} className="flex items-center gap-2 text-sm font-semibold text-cedar">
            <UserPlus className="size-4" />
            {t("addAnotherPerson")}
          </button>
        ) : null}
      </Card>

      <RewardsSheet key={String(sheetOpen)} open={sheetOpen} startAt="form" onClose={() => setSheetOpen(false)} />
    </>
  );
}

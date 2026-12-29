"use client";

import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, Wifi } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import { normalizePhone } from "@/lib/rewards";
import type { WifiAccess } from "@/lib/types";
import { guestPhone } from "./device";
import { useGuest } from "./guest-context";
import { Sheet } from "./rewards";

const OpenWifiContext = createContext<() => void>(() => undefined);

/** Holds the Wi-Fi sheet above every guest screen: inside a header, the page would cover it. */
export function WifiProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <OpenWifiContext.Provider value={() => setOpen(true)}>
      {children}
      {open ? <WifiSheet onClose={() => setOpen(false)} /> : null}
    </OpenWifiContext.Provider>
  );
}

/** The Wi-Fi button at the top of the guest's screens. Hidden until the owner turned the Wi-Fi on. */
export function WifiButton() {
  const { t } = useLocale();
  const { restaurant, preview } = useGuest();
  const openWifi = useContext(OpenWifiContext);
  if (!restaurant.wifi) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={openWifi}
      disabled={preview}
      // The taps just above and below count too: the pill is small.
      className="relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full after:absolute after:inset-x-0 after:-inset-y-2 bg-white px-3 py-1.5 text-xs font-semibold text-ink shadow-sm transition active:scale-95"
    >
      <Wifi className="size-4" />
      {t("wifi")}
    </button>
  );
}

function WifiSheet({ onClose }: { onClose: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  const [access, setAccess] = useState<WifiAccess | null>(null);
  const title = fill(t("wifiTitle"), { place: pick(restaurant.name) });
  return (
    <Sheet open onClose={onClose} label={title}>
      <div className="space-y-5 text-start text-ink">
        <div className="flex items-center gap-3 pe-10">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cedar-soft text-cedar">
            <Wifi className="size-6" />
          </span>
          <h2 className="text-lg font-bold leading-snug">{title}</h2>
        </div>
        {access ? <Joined access={access} onClose={onClose} /> : <NumberForm onAccess={setAccess} />}
      </div>
    </Sheet>
  );
}

function NumberForm({ onAccess }: { onAccess: (access: WifiAccess) => void }) {
  const { t, pick, locale } = useLocale();
  const { slug, table, restaurant } = useGuest();
  const [phone, setPhone] = useState(() => guestPhone.get());
  const [offers, setOffers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const place = pick(restaurant.name);
  const wrong = () => (phone.trim() && !normalizePhone(phone) ? t("wifiBadPhone") : null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (wrong()) {
      setError(wrong());
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const access = await api<WifiAccess>(`/api/restaurants/${slug}/wifi/join`, { method: "POST", body: { phone, table, offers, locale } });
      guestPhone.set(phone);
      onAccess(access);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-muted">{t("wifiIntro")}</p>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t("wifiPhone")}</span>
        <input
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            setError(null);
          }}
          onBlur={() => setError(wrong())}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
          placeholder="03 123 456"
          dir="ltr"
          aria-invalid={Boolean(error)}
          className={cn("w-full rounded-2xl border bg-white px-4 py-3 text-base outline-none focus:border-cedar", error ? "border-terracotta" : "border-sand")}
        />
        {error ? (
          <span role="alert" className="block text-sm text-terracotta">
            {error}
          </span>
        ) : null}
      </label>
      <label className="flex items-start gap-3 rounded-2xl bg-white p-3 text-sm">
        <input type="checkbox" checked={offers} onChange={(event) => setOffers(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--color-cedar)]" />
        <span>{fill(t("wifiOffers"), { place })}</span>
      </label>
      <div>
        <Button type="submit" loading={busy} disabled={!phone.trim()} className="w-full py-3.5">
          {t("wifiGet")}
        </Button>
        {phone.trim() ? null : <p className="mt-2 text-center text-sm text-muted">{t("takeawayNeedPhone")}</p>}
      </div>
      <p className="text-xs text-muted">{fill(t("wifiPrivacy"), { place })}</p>
    </form>
  );
}

/** The network and its password. A web page can't join a network for the guest, so the steps say how. */
function Joined({ access, onClose }: { access: WifiAccess; onClose: () => void }) {
  const { t } = useLocale();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(access.password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The browser blocks copying: the password can still be selected or typed.
    }
  };
  const [before, after = ""] = t("wifiStepPick").split("{network}");
  const pickNetwork = (
    <>
      {before}
      <bdi className="font-semibold text-ink">{access.network}</bdi>
      {after}
    </>
  );
  return (
    <div className="space-y-4">
      <dl className="space-y-3 rounded-2xl border border-sand bg-white p-4">
        <div>
          <dt className="text-xs text-muted">{t("wifiNetwork")}</dt>
          <dd className="break-words text-lg font-bold">
            <bdi>{access.network}</bdi>
          </dd>
        </div>
        {access.password ? (
          <div>
            <dt className="text-xs text-muted">{t("wifiPassword")}</dt>
            <dd>
              <bdi dir="ltr" className="block select-all break-all text-start font-mono text-xl font-bold rtl:text-end" data-testid="wifi-password">
                {access.password}
              </bdi>
            </dd>
          </div>
        ) : null}
      </dl>
      {access.password ? (
        <>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm text-muted">
            <li>{t("wifiStepCopy")}</li>
            <li>{pickNetwork}</li>
            <li>{t("wifiStepPaste")}</li>
          </ol>
          <Button className="w-full py-3.5" onClick={() => void copy()}>
            {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
            <span aria-live="polite">{copied ? t("copied") : t("wifiCopyPassword")}</span>
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            {t("wifiNoPassword")} {pickNetwork}
          </p>
          <Button className="w-full py-3.5" onClick={onClose}>
            {t("done")}
          </Button>
        </>
      )}
    </div>
  );
}

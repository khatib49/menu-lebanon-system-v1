"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, LanguageToggle } from "@/components/ui";
import { field } from "@/features/auth/login-screen";
import { ApiError, api } from "@/lib/api-client";
import type { TranslationKey } from "@/lib/i18n";
import type { LocalizedText } from "@/lib/types";

const problems: Record<number, TranslationKey> = { 401: "staffWrongCode", 403: "staffLoginOff", 429: "staffTooMany" };

/** Waiters and the kitchen sign in with a name and a code, at the business's own link: `/login/<business>`. */
export function StaffLoginScreen({ slug, place, logo }: { slug: string; place: LocalizedText; logo?: string }) {
  const { t, pick } = useLocale();
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  // Next.js keeps a page it left, with what was typed in it. Forget it, so the next person to use this phone doesn't
  // find the last one's code here after signing out.
  useEffect(
    () => () => {
      setCode("");
      setBusy(false);
    },
    [],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/staff-login", { method: "POST", body: { slug, name, code } });
      router.replace(`/staff/${slug}`);
    } catch (caught) {
      setError((caught instanceof ApiError && problems[caught.status ?? 0]) || "somethingWrong");
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-cream p-4">
      <div className="flex w-full max-w-sm items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-3">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="size-11 shrink-0 rounded-xl bg-white object-contain p-0.5" />
          ) : null}
          <span className="truncate text-lg font-bold">{pick(place)}</span>
        </span>
        <LanguageToggle className="shrink-0" />
      </div>
      <Card className="w-full max-w-sm space-y-5 p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold">{t("staffSignIn")}</h1>
          <p className="text-sm text-muted">{t("staffSignInHint")}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">
            {t("staffSignInName")}
            <input
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`${field} text-base`}
              dir="auto"
            />
          </label>
          <label className="block text-sm font-medium">
            {t("staffCode")}
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={`${field} text-base tracking-widest`}
              dir="ltr"
            />
          </label>
          {error ? (
            <p role="alert" className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">
              {t(error)}
            </p>
          ) : null}
          <Button type="submit" className="w-full" loading={busy}>
            {t("signIn")}
          </Button>
        </form>
      </Card>
    </main>
  );
}

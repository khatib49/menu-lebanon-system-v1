"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { LockKeyhole } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, LanguageToggle, Logo } from "@/components/ui";
import { api } from "@/lib/api-client";

export const field = "mt-1.5 w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm outline-none focus:border-cedar";

/** Only same-site paths are followed after sign-in. */
function safeNext(value: string | null, fallback: string): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : fallback;
}

/** Sign-in for business owners (`mode="owner"`) or the platform's super admin (`mode="super"`). */
export function LoginScreen({ mode }: { mode: "owner" | "super" }) {
  const { t } = useLocale();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Next.js keeps a page it left, with what was typed in it. Forget it, so the next person to use this phone doesn't
  // find the last one's password here after signing out.
  useEffect(
    () => () => {
      setPassword("");
      setBusy(false);
    },
    [],
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "super") {
        await api("/api/auth/admin-login", { method: "POST", body: { password } });
        router.replace(safeNext(next, "/admin"));
      } else {
        const { slug } = await api<{ slug: string }>("/api/auth/login", { method: "POST", body: { email, password } });
        router.replace(safeNext(next, `/dashboard/${slug}`));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-cream p-4">
      <div className="flex w-full max-w-sm items-center justify-between">
        <Link href="/">
          <Logo />
        </Link>
        <LanguageToggle />
      </div>
      <Card className="w-full max-w-sm space-y-5 p-6">
        <div className="space-y-1">
          <span className="grid size-11 place-items-center rounded-2xl bg-cedar-soft text-cedar">
            <LockKeyhole className="size-5" />
          </span>
          <h1 className="pt-2 text-xl font-bold">{mode === "super" ? t("superAdminSignIn") : t("ownerSignIn")}</h1>
          <p className="text-sm text-muted">{mode === "super" ? t("superAdminSignInHint") : t("ownerSignInHint")}</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "owner" ? (
            <label className="block text-sm font-medium">
              {t("email")}
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={field}
                dir="ltr"
              />
            </label>
          ) : null}
          <label className="block text-sm font-medium">
            {t("password")}
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={field}
              dir="ltr"
            />
          </label>
          {error ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
          <Button type="submit" className="w-full" loading={busy}>
            {t("signIn")}
          </Button>
        </form>
        {mode === "owner" && process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS !== "false" ? (
          <div className="rounded-2xl bg-sand/50 p-3 text-xs text-muted" dir="ltr">
            <p className="font-semibold text-ink">{t("demoAccounts")}</p>
            <p>owner@beitbeirut.demo · owner@soubras.demo · nour@najmeh.demo · maya@pharmaciehamra.demo</p>
            <p>demo1234</p>
          </div>
        ) : null}
        {mode === "owner" ? <p className="text-center text-xs text-muted">{t("staffUseYourLink")}</p> : null}
      </Card>
      <Link href={mode === "super" ? "/login" : "/admin/login"} className="text-xs text-muted hover:underline">
        {mode === "super" ? t("ownerSignIn") : t("superAdminSignIn")}
      </Link>
    </main>
  );
}

/** Signs out and goes back to the sign-in page. */
export function useSignOut(target: string): () => Promise<void> {
  const router = useRouter();
  return async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace(target);
  };
}

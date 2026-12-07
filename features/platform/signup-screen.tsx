"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { businessTypeKeys, businessTypes } from "@/lib/platform";
import type { BusinessType } from "@/lib/types";
import { Field, SubmitRow, fieldClass } from "@/features/venue/venue-shell";
import { PlatformShell } from "./platform-shell";

/** A business owner opens their own account: 14-day Pro trial, no card needed. */
export function SignupScreen({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { ref } = use(searchParams);
  const { t, pick } = useLocale();
  const router = useRouter();
  const [type, setType] = useState<BusinessType>("restaurant");
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState(typeof ref === "string" ? ref.toUpperCase() : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { slug } = await api<{ slug: string }>("/api/signup", {
        method: "POST",
        body: { type, name, nameAr, ownerName, email, phone, password, referralCode: referralCode.trim() || undefined },
      });
      router.push(`/dashboard/${slug}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <PlatformShell title={t("signupTitle")} subtitle={t("signupHint")}>
      <Card className="space-y-4">
        <Field label={t("businessType")}>
          <div className="grid grid-cols-3 gap-2">
            {businessTypeKeys.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={type === key}
                onClick={() => setType(key)}
                className={cn("flex flex-col items-center gap-1 rounded-2xl border px-2 py-3 text-xs font-semibold", type === key ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
              >
                <span className="text-2xl">{businessTypes[key].emoji}</span>
                {pick(businessTypes[key].label)}
              </button>
            ))}
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("businessNameEn")}>
            <input value={name} onChange={(event) => setName(event.target.value)} dir="ltr" className={fieldClass} />
          </Field>
          <Field label={t("businessNameAr")}>
            <input value={nameAr} onChange={(event) => setNameAr(event.target.value)} dir="rtl" className={fieldClass} />
          </Field>
        </div>
        <Field label={t("yourName")}>
          <input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} className={fieldClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("email")}>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} dir="ltr" autoComplete="email" className={fieldClass} />
          </Field>
          <Field label={t("phone")}>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" dir="ltr" className={fieldClass} />
          </Field>
        </div>
        <Field label={t("password")} hint={t("passwordHint")}>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className={fieldClass} />
        </Field>
        <Field label={t("referralCode")} hint={t("referralCodeHint")}>
          <input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} dir="ltr" className={cn(fieldClass, "font-mono tracking-widest")} />
        </Field>
        <SubmitRow
          busy={busy}
          disabled={!name.trim() || !ownerName.trim() || !email.trim() || password.length < 8}
          label={t("startFreeTrial")}
          error={error}
          onClick={submit}
        />
        <p className="text-center text-xs text-muted">
          {t("alreadyHaveAccount")}{" "}
          <Link href="/login" className="font-semibold text-cedar underline">
            {t("signIn")}
          </Link>
        </p>
      </Card>
    </PlatformShell>
  );
}

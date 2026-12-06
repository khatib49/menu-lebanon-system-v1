"use client";

import { use, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Card, LanguageToggle, Logo, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { JoinResult } from "@/lib/retention";
import type { Restaurant } from "@/lib/types";
import { JoinForm, VoucherTicket } from "./rewards";

type Invite = { firstName: string; percent: number };

/** A friend opens the invite link, joins, and gets the friend discount code. */
export function JoinScreen({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = use(params);
  const { ref } = use(searchParams);
  const inviteCode = typeof ref === "string" ? ref : "";
  const { t, pick } = useLocale();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [invite, setInvite] = useState<Invite | null | undefined>(undefined);
  const [result, setResult] = useState<JoinResult | null>(null);

  useEffect(() => {
    api<Restaurant>(`/api/restaurants/${slug}`)
      .then(setRestaurant)
      .catch(() => setInvite(null));
    api<Invite>(`/api/restaurants/${slug}/invites/${encodeURIComponent(inviteCode || "-")}`)
      .then(setInvite)
      .catch(() => setInvite(null));
  }, [slug, inviteCode]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream">
      <header className="flex items-center justify-between px-5 py-4">
        <Logo />
        <LanguageToggle />
      </header>
      {invite === undefined || (invite && !restaurant) ? (
        <Spinner />
      ) : invite === null || !restaurant ? (
        <p className="py-24 text-center text-muted">{t("inviteInvalid")}</p>
      ) : (
        <main className="flex flex-col gap-4 p-5">
          <section className="rounded-[2rem] bg-cedar p-6 text-white">
            <p className="text-4xl">🥂</p>
            <h1 className="mt-3 text-2xl font-bold">{fill(t("invitedBy"), { name: invite.firstName })}</h1>
            <p className="mt-1 text-white/85">{fill(t("invitedBody"), { percent: invite.percent })}</p>
            <p className="mt-4 text-sm font-semibold">{pick(restaurant.name)}</p>
            <p className="text-xs text-white/70">{pick(restaurant.address)}</p>
          </section>
          <Card>
            {result?.status === "joined" ? (
              <div className="space-y-3 text-center">
                <p className="text-4xl">🎉</p>
                <h2 className="text-xl font-bold">{t("yourCode")}</h2>
                <VoucherTicket voucher={result.voucher} />
                <p className="text-sm text-muted">{t("friendCodeHint")}</p>
              </div>
            ) : result?.status === "existing" ? (
              <p className="py-4 text-center font-medium">{t("alreadyMember")}</p>
            ) : (
              <JoinForm slug={slug} inviteCode={inviteCode} onResult={setResult} />
            )}
          </Card>
        </main>
      )}
    </div>
  );
}

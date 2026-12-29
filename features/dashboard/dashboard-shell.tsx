"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChartColumn, ChefHat, CreditCard, Inbox, LayoutDashboard, Lock, LogOut, Palette, QrCode, Sparkles, TrendingUp, UserRound, Users, UtensilsCrossed } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Logo, Spinner, cn } from "@/components/ui";
import { ApiError, api } from "@/lib/api-client";
import { isDemoSlug } from "@/lib/demo-slug";
import { fill } from "@/lib/i18n";
import type { FeatureKey } from "@/lib/types";
import { useSignOut } from "@/features/auth/login-screen";
import type { Session } from "@/lib/auth";
import type { DashboardData } from "@/lib/types";
import { ServiceAlerts } from "./service-alerts";

type DashboardContextValue = {
  slug: string;
  data: DashboardData;
  refresh: () => Promise<void>;
};

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) {
    throw new Error("useDashboard must be used inside DashboardShell");
  }
  return context;
}

export function DashboardShell({ params, children }: { params: Promise<{ slug: string }>; children: ReactNode }) {
  const { slug } = use(params);
  const { t, pick } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const signOut = useSignOut("/login");
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(
    () =>
      api<DashboardData>(`/api/restaurants/${slug}/dashboard`)
        .then(setData)
        .catch((error: unknown) => {
          // Not signed in (or another business's owner): go to the sign-in page and come back here after.
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            const signIn = () => router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
            // A waiter or the kitchen has a screen of their own.
            return api<{ session: Session | null }>("/api/auth/me").then(
              ({ session }) => (session?.role === "staff" ? router.replace(`/staff/${session.slug}`) : signIn()),
              signIn,
            );
          }
          setFailed(true);
        }),
    [slug, router],
  );
  const refresh = load;

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 4000);
    return () => {
      window.clearInterval(interval);
      // Next.js keeps a page it left: after signing out, nobody finds the figures there.
      setData(null);
    };
  }, [load]);

  // On phones the navigation is a scrolling row: keep the current page's link in view.
  const activeLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activeLink.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  const base = `/dashboard/${slug}`;
  const newOrders = data?.orders.filter((order) => order.status === "new").length ?? 0;
  const features = data?.restaurant.access.features ?? [];
  // A visitor's demo has no sign-in to end, and no AI.
  const demo = isDemoSlug(slug);
  const allLinks: Array<{ href: string; label: string; icon: typeof ChefHat; badge: number; feature?: FeatureKey }> = [
    { href: base, label: t("overview"), icon: LayoutDashboard, badge: 0 },
    { href: `${base}/orders`, label: t("orders"), icon: ChefHat, badge: newOrders + (data?.stats.whishToConfirm ?? 0), feature: "ordering" },
    { href: `${base}/inbox`, label: t("inboxTitle"), icon: Inbox, badge: data?.stats.inbox ?? 0 },
    { href: `${base}/bookings`, label: t("bookingsTitle"), icon: CalendarDays, badge: data?.stats.pendingBookings ?? 0, feature: "reservations" },
    { href: `${base}/customers`, label: t("customers"), icon: Users, badge: data?.stats.pendingMessages ?? 0, feature: "rewards" },
    { href: `${base}/insights`, label: t("insightsTitle"), icon: ChartColumn, badge: 0, feature: "ordering" },
    { href: `${base}/growth`, label: t("growthTitle"), icon: TrendingUp, badge: 0 },
    { href: `${base}/staff`, label: t("staffTitle"), icon: UserRound, badge: 0 },
    { href: `${base}/assistant`, label: t("aiAssistant"), icon: Sparkles, badge: 0, feature: "ai_business_assistant" },
    { href: `${base}/menu`, label: t("menuEditor"), icon: UtensilsCrossed, badge: 0 },
    { href: `${base}/brand`, label: t("brandDesign"), icon: Palette, badge: 0 },
    { href: `${base}/tables`, label: t("tablesAndQr"), icon: QrCode, badge: 0 },
    { href: `${base}/plan`, label: t("planAndSettings"), icon: CreditCard, badge: 0 },
  ];
  const links = demo ? allLinks.filter((link) => link.feature !== "ai_business_assistant") : allLinks;

  // The menu import is a page under the menu: its link stays highlighted.
  const isCurrent = (href: string) => pathname === href || (href !== base && pathname.startsWith(`${href}/`));

  return (
    <div className="flex min-h-dvh flex-col bg-cream lg:flex-row">
      <aside className="no-print flex shrink-0 flex-col gap-6 border-b border-sand bg-white p-4 lg:w-64 lg:border-b-0 lg:border-e lg:p-6">
        <div className="flex items-center justify-between">
          <Link href="/">
            <Logo />
          </Link>
          <div className="flex items-center gap-2 lg:hidden">
            <LanguageToggle />
            {demo ? null : <SignOutButton onClick={() => void signOut()} />}
          </div>
        </div>
        {data ? (
          <div className="hidden items-center gap-3 rounded-2xl bg-cedar-soft p-4 lg:flex">
            {data.restaurant.brand.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.restaurant.brand.logo} alt="" className="size-10 rounded-xl bg-white object-contain p-0.5" />
            ) : null}
            <span className="min-w-0">
              <span className="block text-xs text-muted">{t("dashboard")}</span>
              <span className="block truncate font-bold text-cedar">{pick(data.restaurant.name)}</span>
            </span>
          </div>
        ) : null}
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {links.map(({ href, label, icon: Icon, badge, feature }) => (
            <Link
              key={href}
              href={href}
              ref={isCurrent(href) ? activeLink : undefined}
              aria-current={isCurrent(href) ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                isCurrent(href) ? "bg-cedar text-white" : "text-ink hover:bg-sand/60",
              )}
            >
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              {feature && data && !features.includes(feature) ? <Lock className="size-3.5 opacity-60" aria-label={t("notInPlan")} /> : null}
              {badge > 0 ? (
                <span className="grid min-w-5 place-items-center rounded-full bg-terracotta px-1.5 text-[11px] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="mt-auto hidden items-center gap-2 lg:flex">
          <LanguageToggle />
          {demo ? null : <SignOutButton onClick={() => void signOut()} />}
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 lg:p-8">
        {failed && !data ? (
          <p className="py-24 text-center text-muted">{t("somethingWrong")}</p>
        ) : data ? (
          <DashboardContext.Provider value={{ slug, data, refresh }}>
            <AccessBanner />
            <ServiceAlerts />
            {children}
          </DashboardContext.Provider>
        ) : (
          <Spinner />
        )}
      </main>
    </div>
  );
}

function SignOutButton({ onClick }: { onClick: () => void }) {
  const { t } = useLocale();
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-sand px-3 py-1.5 text-xs font-medium hover:bg-sand/60"
    >
      <LogOut className="size-3.5" />
      {t("signOut")}
    </button>
  );
}

/** Trial countdown, or a warning once the subscription has ended. */
function AccessBanner() {
  const { t, pick } = useLocale();
  const { data, slug } = useDashboard();
  const { access } = data.restaurant;
  if (access.status === "active" && (access.daysLeft ?? 99) > 14) {
    return null;
  }
  const ended = access.status === "expired" || access.status === "suspended";
  const text =
    access.status === "trial"
      ? fill(t("trialDaysLeft"), { days: access.daysLeft ?? 0, plan: pick(access.planName) })
      : access.status === "suspended"
        ? t("accountSuspended")
        : access.status === "expired"
          ? t("subscriptionEnded")
          : fill(t("renewsSoon"), { days: access.daysLeft ?? 0 });
  return (
    <Link
      href={`/dashboard/${slug}/plan`}
      className={cn(
        "no-print mb-4 flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium",
        ended ? "bg-terracotta-soft text-terracotta" : "bg-gold/15 text-ink",
      )}
    >
      <CreditCard className="size-4 shrink-0" />
      <span className="flex-1">{text}</span>
      <span className="font-semibold underline">{t("seePlan")}</span>
    </Link>
  );
}

/** Shows a page only when the plan includes its feature; otherwise explains how to get it. */
export function FeatureGate({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const { t, pick } = useLocale();
  const { data, slug } = useDashboard();
  if (data.restaurant.access.features.includes(feature)) {
    return children;
  }
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-sand text-muted">
        <Lock className="size-6" />
      </span>
      <h1 className="text-xl font-bold">{t("lockedFeature")}</h1>
      <p className="text-sm text-muted">
        {pick(data.restaurant.access.planName)} · {t("upgradeHint")}
      </p>
      <Link href={`/dashboard/${slug}/plan`} className="font-semibold text-cedar underline">
        {t("seePlan")}
      </Link>
    </div>
  );
}

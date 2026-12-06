"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ChefHat, LayoutDashboard, QrCode, Sparkles, Users, UtensilsCrossed } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Logo, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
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
  const [data, setData] = useState<DashboardData | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(
    () =>
      api<DashboardData>(`/api/restaurants/${slug}/dashboard`)
        .then(setData)
        .catch(() => setFailed(true)),
    [slug],
  );

  useEffect(() => {
    const poll = () =>
      api<DashboardData>(`/api/restaurants/${slug}/dashboard`)
        .then(setData)
        .catch(() => setFailed(true));
    poll();
    const interval = window.setInterval(poll, 4000);
    return () => window.clearInterval(interval);
  }, [slug]);

  const base = `/dashboard/${slug}`;
  const newOrders = data?.orders.filter((order) => order.status === "new").length ?? 0;
  const links = [
    { href: base, label: t("overview"), icon: LayoutDashboard, badge: 0 },
    { href: `${base}/orders`, label: t("orders"), icon: ChefHat, badge: newOrders },
    { href: `${base}/customers`, label: t("customers"), icon: Users, badge: data?.stats.pendingMessages ?? 0 },
    { href: `${base}/assistant`, label: t("aiAssistant"), icon: Sparkles, badge: 0 },
    { href: `${base}/menu`, label: t("menu"), icon: UtensilsCrossed, badge: 0 },
    { href: `${base}/tables`, label: t("tablesAndQr"), icon: QrCode, badge: 0 },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-cream lg:flex-row">
      <aside className="no-print flex shrink-0 flex-col gap-6 border-b border-sand bg-white p-4 lg:w-64 lg:border-b-0 lg:border-e lg:p-6">
        <div className="flex items-center justify-between">
          <Link href="/">
            <Logo />
          </Link>
          <LanguageToggle className="lg:hidden" />
        </div>
        {data ? (
          <div className="hidden rounded-2xl bg-cedar-soft p-4 lg:block">
            <p className="text-xs text-muted">{t("dashboard")}</p>
            <p className="font-bold text-cedar">{pick(data.restaurant.name)}</p>
          </div>
        ) : null}
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {links.map(({ href, label, icon: Icon, badge }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                pathname === href ? "bg-cedar text-white" : "text-ink hover:bg-sand/60",
              )}
            >
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              {badge > 0 ? (
                <span className="grid min-w-5 place-items-center rounded-full bg-terracotta px-1.5 text-[11px] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <LanguageToggle className="mt-auto hidden self-start lg:inline-flex" />
      </aside>
      <main className="min-w-0 flex-1 p-4 lg:p-8">
        {failed && !data ? (
          <p className="py-24 text-center text-muted">{t("somethingWrong")}</p>
        ) : data ? (
          <DashboardContext.Provider value={{ slug, data, refresh }}>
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

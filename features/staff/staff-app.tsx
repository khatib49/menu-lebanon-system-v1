"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { LogOut, WifiOff } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Spinner } from "@/components/ui";
import { useSignOut } from "@/features/auth/login-screen";
import { ApiError, api } from "@/lib/api-client";
import type { Session } from "@/lib/auth";
import { isDemoSlug } from "@/lib/demo-slug";
import { formatTime } from "@/lib/format";
import { fill } from "@/lib/i18n";
import type { StaffBoard } from "@/lib/types";
import { KitchenBoard } from "./kitchen-board";
import { WaiterBoard } from "./waiter-board";

/** Sends one staff action, then shows the result. */
export type StaffAct = (path: string, method: "PATCH" | "DELETE", body?: unknown) => Promise<void>;

/** The staff screen: refreshes by itself and shows the waiter's or the kitchen's board. */
export function StaffApp({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t, pick, locale } = useLocale();
  const router = useRouter();
  const signOut = useSignOut(`/login/${slug}`);
  // A visitor's demo opens the waiter's and the kitchen's screens by their role, without signing in.
  const demo = isDemoSlug(slug);
  const role = useSearchParams().get("as");
  const as = demo && role ? `?as=${encodeURIComponent(role)}` : "";
  const [board, setBoard] = useState<{ data: StaffBoard; at: string } | null>(null);
  const [problem, setProblem] = useState<"offline" | "paused" | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<StaffBoard>(`/api/restaurants/${slug}/shift${as}`);
      setBoard({ data, at: new Date().toISOString() });
      setProblem(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace(`/login/${slug}`);
      } else if (error instanceof ApiError && error.status === 403) {
        const session = await api<{ session: Session | null }>("/api/auth/me").then((answer) => answer.session, () => null);
        if (session?.role === "staff" && session.slug === slug) {
          setProblem("paused");
        } else {
          // Someone else's login on this phone: an owner goes to the dashboard, other staff sign in here.
          router.replace(session?.role === "staff" ? `/login/${slug}` : `/dashboard/${slug}`);
        }
      } else {
        setProblem("offline");
      }
    }
  }, [slug, router, as]);

  useEffect(() => {
    const first = window.setTimeout(load, 0);
    const interval = window.setInterval(load, 4000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
      // The next person to sign in on this phone must not see the last one's screen while theirs loads.
      setBoard(null);
    };
  }, [load]);

  const act: StaffAct = async (path, method, body) => {
    try {
      await api(`/api/restaurants/${slug}/shift/${path}${as}`, { method, body });
    } finally {
      // Also after a refusal: someone else may have handled it first, and the screen should say so.
      await load();
    }
  };

  const data = board?.data;
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-sand bg-white px-4 py-3">
        {data?.place.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.place.logo} alt="" className="size-10 shrink-0 rounded-xl object-contain" />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{data?.me.name}</span>
          <span className="block truncate text-xs text-muted">
            {data ? `${t(data.me.role === "kitchen" ? "roleKitchen" : "roleWaiter")} · ${pick(data.place.name)}` : null}
          </span>
        </span>
        <LanguageToggle className="min-h-11 shrink-0" />
        {as ? null : (
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={t("signOut")}
            className="grid size-11 shrink-0 place-items-center rounded-full border border-sand hover:bg-sand/60"
          >
            <LogOut className="size-4" />
          </button>
        )}
      </header>
      {problem ? (
        <p role="alert" className="flex items-center gap-2 bg-terracotta px-4 py-2.5 text-sm font-semibold text-white">
          <WifiOff className="size-4 shrink-0" />
          {problem === "paused" ? t("staffPaused") : fill(t("staffOffline"), { time: board ? formatTime(board.at, locale) : "—" })}
        </p>
      ) : null}
      <main className="flex w-full flex-1 flex-col p-4 lg:p-6">
        {!data ? (
          problem ? null : <Spinner />
        ) : data.me.role === "kitchen" ? (
          <KitchenBoard board={data} act={act} />
        ) : (
          <WaiterBoard board={data} act={act} />
        )}
      </main>
    </div>
  );
}

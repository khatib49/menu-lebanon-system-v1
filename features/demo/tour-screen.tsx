"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { ArrowRight, ChefHat, ConciergeBell, LayoutDashboard, RotateCcw, Smartphone } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, LanguageToggle, Logo, Spinner, cn } from "@/components/ui";
import { ApiError, api } from "@/lib/api-client";
import { brandStyle } from "@/lib/brand-style";
import { DEMO_TABLE } from "@/lib/demo-slug";
import { fill } from "@/lib/i18n";
import type { PublicEntity } from "@/lib/types";
import { newCopy, rememberCopy } from "./start-screen";
import { isTeamPage, tourChapters, type Chapter, type DemoLink, type Side, type Step } from "./steps";

const sideIcons: Record<Side, typeof ChefHat> = { guest: Smartphone, waiter: ConciergeBell, kitchen: ChefHat, owner: LayoutDashboard };

const wide = "(min-width: 1100px)";
const subscribeWide = (onChange: () => void) => {
  const query = window.matchMedia(wide);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** A page in a frame. `visit` changes on every tap, so the same link starts over instead of doing nothing. */
type Shown = { href: string; visit: number };

/**
 * The tour: every step of the guest, the kitchen, the waiter and the owner. On a computer the guest's phone and the
 * team's screen run side by side, live. On a phone each step opens its page, and the strip on top leads back here.
 */
export function TourScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t } = useLocale();
  const router = useRouter();
  const sideBySide = useSyncExternalStore(subscribeWide, () => window.matchMedia(wide).matches, () => false);
  const [entity, setEntity] = useState<PublicEntity | "gone" | null>(null);
  const [active, setActive] = useState("scan");
  const [phone, setPhone] = useState<Shown>({ href: `/r/${slug}/t/${DEMO_TABLE}`, visit: 0 });
  const [team, setTeam] = useState<Shown>({ href: `/staff/${slug}?as=kitchen`, visit: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<PublicEntity>(`/api/restaurants/${slug}`)
      .then((data) => {
        rememberCopy(slug);
        setEntity(data);
      })
      .catch((caught: unknown) => (caught instanceof ApiError && caught.status === 404 ? setEntity("gone") : setError(t("somethingWrong"))));
  }, [slug, t]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };
  const startAgain = () => run(async () => router.push(`/demo/${await newCopy()}`));

  const show = (link: DemoLink) => {
    const next = ({ visit }: Shown): Shown => ({ href: link.href, visit: visit + 1 });
    if (isTeamPage(link.href)) {
      setTeam(next);
    } else {
      setPhone(next);
    }
  };
  const choose = (step: Step) => {
    setActive(step.id);
    const phoneLink = step.links.find((link) => !isTeamPage(link.href));
    const teamLink = step.links.find((link) => isTeamPage(link.href));
    [phoneLink, teamLink].forEach((link) => link && show(link));
  };

  if (entity === "gone") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <Logo className="text-lg" />
        <p>{t("demoGone")}</p>
        {error ? <p role="alert" className="text-sm text-terracotta">{error}</p> : null}
        <Button loading={busy} onClick={startAgain}>
          {t("demoStart")}
        </Button>
      </main>
    );
  }
  if (!entity) {
    return error ? <p role="alert" className="p-12 text-center text-terracotta">{error}</p> : <Spinner />;
  }

  const whatsappOn = Boolean(entity.options.whatsappOrders);
  const switchWhatsapp = (step: Step) =>
    run(async () => {
      await api(`/api/restaurants/${slug}/settings`, { method: "PATCH", body: { options: { whatsappOrders: !whatsappOn } } });
      setEntity(await api<PublicEntity>(`/api/restaurants/${slug}`));
      // The menu on the phone reads the setting when it opens.
      choose(step);
    });

  const steps = (
    <Steps
      chapters={tourChapters(slug)}
      active={sideBySide ? active : null}
      onChoose={sideBySide ? choose : null}
      onShow={show}
      toggle={(step) => (
        <button
          type="button"
          disabled={busy}
          aria-pressed={whatsappOn}
          onClick={() => void switchWhatsapp(step)}
          className={cn("min-h-11 rounded-full px-4 text-sm font-semibold disabled:opacity-50", whatsappOn ? "bg-gold text-on-gold" : "bg-cedar text-white")}
        >
          {t(whatsappOn ? "demoWhatsappTurnOff" : "demoWhatsappTurnOn")}
        </button>
      )}
    />
  );
  const intro = (
    <header className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Logo className="text-lg" />
        <LanguageToggle className="min-h-11" />
      </div>
      <h1 className="text-2xl font-bold leading-snug">{t("demoTitle")}</h1>
      <p className="text-sm text-muted">{t("demoIntro")}</p>
      {error ? <p role="alert" className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
    </header>
  );
  const footer = (
    <footer className="space-y-3 border-t border-sand pt-4 text-xs text-muted">
      <Button variant="secondary" className="min-h-11" loading={busy} onClick={startAgain}>
        <RotateCcw className="size-4" />
        {t("demoStart")}
      </Button>
      <p>{t("demoStartHint")}</p>
      <p>{t("demoSource")}</p>
    </footer>
  );

  if (!sideBySide) {
    return (
      <main className="mx-auto max-w-2xl space-y-6 p-4 pb-10" style={brandStyle(entity.brand)}>
        {intro}
        {steps}
        {footer}
      </main>
    );
  }
  return (
    <main className="grid h-dvh grid-cols-[22rem_auto_minmax(0,1fr)] gap-6 p-5" style={brandStyle(entity.brand)}>
      <div className="space-y-6 overflow-y-auto pe-2">
        {intro}
        {steps}
        {footer}
      </div>
      <Frame title={t("demoGuestPhone")} shown={phone} className="w-[23.5rem]" extra={<TableCode slug={slug} />} />
      <Frame title={t("demoTeamScreen")} shown={team} extra={<TeamTabs slug={slug} href={team.href} onShow={show} />} />
    </main>
  );
}

function Steps({
  chapters,
  active,
  onChoose,
  onShow,
  toggle,
}: {
  chapters: Chapter[];
  active: string | null;
  /** Null on a phone, where each step has links to open instead. */
  onChoose: ((step: Step) => void) | null;
  onShow: (link: DemoLink) => void;
  toggle: (step: Step) => React.ReactNode;
}) {
  const { t, pick } = useLocale();
  const order = chapters.flatMap((chapter) => chapter.steps.map((step) => step.id));
  return (
    <div className="space-y-6">
      {chapters.map(({ side, title, steps }) => {
        const Icon = sideIcons[side];
        return (
          <section key={side} aria-labelledby={`side-${side}`}>
            <h2 id={`side-${side}`} className="flex items-center gap-2 text-lg font-bold">
              <Icon className="size-5 text-cedar" />
              {pick(title)}
            </h2>
            <ol className="mt-2 space-y-2">
              {steps.map((step) => {
                const open = !onChoose || active === step.id;
                const heading = (
                  <>
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-sand text-xs font-bold tabular-nums">{order.indexOf(step.id) + 1}</span>
                    <span className="flex-1 text-start font-semibold">{pick(step.title)}</span>
                  </>
                );
                return (
                  <li key={step.id} data-step={step.id} className={cn("rounded-3xl border bg-white", active === step.id ? "border-cedar ring-2 ring-cedar/20" : "border-sand")}>
                    {onChoose ? (
                      <button type="button" aria-expanded={open} onClick={() => onChoose(step)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5">
                        {heading}
                      </button>
                    ) : (
                      <h3 className="flex items-center gap-3 px-4 pt-4">{heading}</h3>
                    )}
                    {open ? (
                      <div className="space-y-3 px-4 pb-4 pt-1">
                        <p className="text-sm text-muted">{pick(step.text)}</p>
                        <div className="flex flex-wrap gap-2 empty:hidden">
                          {step.toggle ? toggle(step) : null}
                          {onChoose
                            ? step.links.length > 1 &&
                              step.links.map((link) => (
                                <button key={link.href} type="button" onClick={() => onShow(link)} className="min-h-11 rounded-full border border-sand px-4 text-sm font-semibold hover:bg-sand/50">
                                  {pick(link.label)}
                                </button>
                              ))
                            : step.links.map((link) => (
                                <Link
                                  key={link.href}
                                  href={link.href}
                                  aria-label={`${t("demoOpen")}: ${pick(step.title)}, ${pick(link.label)}`}
                                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-cedar px-4 text-sm font-semibold text-cedar"
                                >
                                  {pick(link.label)}
                                  <ArrowRight className="size-4 rtl:rotate-180" />
                                </Link>
                              ))}
                        </div>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Frame({ title, shown, className, extra }: { title: string; shown: Shown; className?: string; extra: React.ReactNode }) {
  return (
    <section aria-label={title} className={cn("flex min-h-0 flex-col gap-3", className)}>
      <div className="flex h-14 items-center justify-between gap-3">
        <h2 className="shrink-0 font-bold">{title}</h2>
        {extra}
      </div>
      <iframe key={shown.visit} src={shown.href} title={title} className="min-h-0 w-full flex-1 rounded-3xl border-4 border-ink bg-white" />
    </section>
  );
}

/** The waiter, the kitchen and the owner, one tap away whatever the step. */
function TeamTabs({ slug, href, onShow }: { slug: string; href: string; onShow: (link: DemoLink) => void }) {
  const { t } = useLocale();
  const tabs = [
    { label: t("roleKitchen"), href: `/staff/${slug}?as=kitchen`, on: href.endsWith("as=kitchen") },
    { label: t("roleWaiter"), href: `/staff/${slug}?as=waiter`, on: href.endsWith("as=waiter") },
    { label: t("demoOwner"), href: `/dashboard/${slug}`, on: href.startsWith("/dashboard/") },
  ];
  return (
    <div className="flex rounded-2xl border border-sand bg-white p-1">
      {tabs.map((tab) => (
        <button
          key={tab.href}
          type="button"
          aria-pressed={tab.on}
          onClick={() => onShow({ label: { ar: tab.label, en: tab.label }, href: tab.href })}
          className={cn("min-h-11 rounded-xl px-4 text-sm font-semibold", tab.on ? "bg-cedar text-white" : "text-muted")}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/** The table's own code, to go on from a real phone: it is the same copy, so its orders show here too. */
function TableCode({ slug }: { slug: string }) {
  const { t } = useLocale();
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/r/${slug}/t/${DEMO_TABLE}`, { margin: 1, width: 224 }).then(setCode, () => undefined);
  }, [slug]);
  const text = fill(t("demoScan"), { table: DEMO_TABLE });
  return code ? (
    <span className="group relative flex items-center gap-2 text-end text-xs text-muted" tabIndex={0}>
      <span className="max-w-32">{text}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={code} alt={text} className="size-14 rounded-lg border border-sand bg-white" />
      {/* Too small to scan from across a table: it grows under the pointer. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={code} alt="" className="pointer-events-none absolute end-0 top-0 z-10 hidden size-56 rounded-2xl border border-sand bg-white shadow-xl group-hover:block group-focus:block" />
    </span>
  ) : null;
}

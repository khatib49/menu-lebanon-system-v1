"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, FileText, FileUp, Loader2, Plus, Sparkles, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn, Spinner } from "@/components/ui";
import { api, ApiError, upload } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill, type TranslationKey } from "@/lib/i18n";
import {
  applyCurrency,
  existingCategory,
  existingItem,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_FILES,
  latinDigits,
  needsPrice,
  type MenuCurrency,
} from "@/lib/menu-import-rules";
import type { ImportPriceNote, MenuImport, MenuImportCategory, MenuImportError, MenuImportItem } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { BilingualInput, ErrorNote, Field, inputClass } from "./form-kit";

/** Import a menu: choose photos or a PDF → the AI reads it → check every dish → add them to the menu. */
export function MenuImportScreen() {
  const { t } = useLocale();
  const { slug, refresh } = useDashboard();
  const path = `/api/restaurants/${slug}/menu/import`;
  /** undefined: not loaded yet. */
  const [current, setCurrent] = useState<MenuImport | null | undefined>(undefined);
  const [available, setAvailable] = useState(true);
  const [added, setAdded] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<{ import: MenuImport | null; available: boolean }>(path)
        .then((answer) => {
          setCurrent(answer.import);
          setAvailable(answer.available);
          setError(null);
        })
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught))),
    [path],
  );
  useEffect(() => {
    void load();
    // Next.js keeps this page's state after the owner leaves it; coming back starts fresh, not at "They're on your menu".
    return () => setAdded(null);
  }, [load]);

  const reading = current?.status === "reading";
  useEffect(() => {
    if (!reading) {
      return;
    }
    const interval = window.setInterval(load, 3000);
    return () => window.clearInterval(interval);
  }, [reading, load]);

  const discard = async () => {
    try {
      await api(path, { method: "DELETE" });
      setCurrent(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href={`/dashboard/${slug}/menu`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-cedar">
        <ArrowLeft className="size-4 rtl:rotate-180" />
        {t("menuEditor")}
      </Link>
      {added !== null ? (
        <Done slug={slug} items={added} />
      ) : current === undefined ? (
        error ? <ErrorNote message={error} /> : <Spinner />
      ) : current?.status === "reading" ? (
        <Reading onStop={discard} />
      ) : current?.status === "review" ? (
        <Review
          key={current.id}
          initial={current}
          onDiscard={discard}
          onPublished={async (items) => {
            await refresh();
            setAdded(items);
          }}
        />
      ) : !available ? (
        <NotSwitchedOn slug={slug} />
      ) : (
        <Upload failure={current?.error} onStarted={setCurrent} />
      )}
      {current ? <ErrorNote message={error} /> : null}
    </div>
  );
}

// ---------- Upload ----------

const failureText: Record<MenuImportError, TranslationKey> = {
  off: "importErrorOff",
  busy: "importErrorBusy",
  unreadable: "importErrorUnreadable",
  "too-long": "importErrorLong",
  interrupted: "importErrorInterrupted",
  failed: "importErrorFailed",
};

const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const isPdf = (file: File) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

/** The largest side Claude looks at; bigger photos only cost the owner mobile data. */
const MAX_SIDE = 2576;

/** Makes a phone photo smaller and turns it the right way up. Throws when the browser can't open the picture. */
async function shrinkPhoto(file: File): Promise<File> {
  const picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
  if (scale === 1 && file.size < 2 * 1024 * 1024 && imageTypes.includes(file.type)) {
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const drawing = canvas.getContext("2d")!;
  // JPEG has no transparency: a see-through PNG would turn black.
  drawing.fillStyle = "#fff";
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) {
    throw new Error("Could not convert the photo");
  }
  return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
}

type Page = { file: File; preview?: string };

function Upload({ failure, onStarted }: { failure?: MenuImportError; onStarted: (started: MenuImport) => void }) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const input = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState<"adding" | "sending" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const limits = { files: IMPORT_MAX_FILES, size: IMPORT_MAX_BYTES / 1024 / 1024 };

  const add = async (files: File[]) => {
    setBusy("adding");
    setError(null);
    const next = [...pages];
    let problem: TranslationKey | null = null;
    for (const file of files) {
      if (next.length >= IMPORT_MAX_FILES) {
        problem = "importTooMany";
        break;
      }
      try {
        const ready = isPdf(file) ? file : await shrinkPhoto(file);
        next.push({ file: ready, preview: isPdf(file) ? undefined : URL.createObjectURL(ready) });
      } catch {
        problem = "importWrongType";
      }
    }
    setPages(next);
    setError(problem ? fill(t(problem), limits) : null);
    setBusy(null);
    if (input.current) {
      input.current.value = "";
    }
  };

  const tooBig = pages.reduce((sum, page) => sum + page.file.size, 0) > IMPORT_MAX_BYTES;

  const send = async () => {
    setBusy("sending");
    setError(null);
    try {
      const form = new FormData();
      pages.forEach((page) => form.append("files", page.file));
      const answer = await upload<{ import: MenuImport }>(`/api/restaurants/${slug}/menu/import`, form);
      pages.forEach((page) => page.preview && URL.revokeObjectURL(page.preview));
      onStarted(answer.import);
    } catch (caught) {
      // Server setup details are not for the owner: a 503 means the AI has no key.
      setError(caught instanceof ApiError && caught.status === 503 ? t("importErrorOff") : caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("importTitle")}</h1>
        <p className="mt-1 text-[15px] text-muted">{t("importIntro")}</p>
      </div>
      {failure && pages.length === 0 ? <ErrorNote message={t(failureText[failure])} /> : null}

      {pages.length ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {pages.map((page, index) => (
            <li key={index} className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-sand bg-white">
              {page.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={page.preview} alt={page.file.name} className="size-full object-cover" />
              ) : (
                <span className="flex size-full flex-col items-center justify-center gap-2 p-2 text-center text-xs text-muted">
                  <FileText className="size-8 text-cedar" />
                  <bdi className="line-clamp-2 break-all">{page.file.name}</bdi>
                </span>
              )}
              <button
                type="button"
                aria-label={`${t("remove")}: ${page.file.name}`}
                disabled={busy !== null}
                onClick={() => {
                  if (page.preview) {
                    URL.revokeObjectURL(page.preview);
                  }
                  setPages(pages.filter((_, other) => other !== index));
                  setError(null);
                }}
                className="absolute end-0 top-0 grid size-11 place-items-center"
              >
                <span className="grid size-7 place-items-center rounded-full bg-ink/70 text-white">
                  <X className="size-4" />
                </span>
              </button>
            </li>
          ))}
          {pages.length < IMPORT_MAX_FILES ? (
            <li>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => input.current?.click()}
                className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-cedar/50 p-2 text-xs font-semibold text-cedar"
              >
                {busy === "adding" ? <Loader2 className="size-6 animate-spin" /> : <Plus className="size-6" />}
                {t("importAddMore")}
              </button>
            </li>
          ) : null}
        </ul>
      ) : (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-cedar/40 bg-white px-6 py-12 text-center"
        >
          {busy === "adding" ? <Loader2 className="size-10 animate-spin text-cedar" /> : <FileUp className="size-10 text-cedar" />}
          <span className="font-semibold text-cedar">{t("importChoose")}</span>
        </button>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,application/pdf"
        hidden
        onChange={(event) => void add([...(event.target.files ?? [])])}
      />
      <p className="text-sm text-muted">{fill(t("importTips"), limits)}</p>
      <ErrorNote message={tooBig ? fill(t("importTooBig"), limits) : error} />
      <BottomBar note={pages.length ? null : t("importNeedFile")}>
        <Button className="min-h-12 w-full" loading={busy === "sending"} disabled={pages.length === 0 || tooBig || busy !== null} onClick={() => void send()}>
          <Sparkles className="size-4" />
          {t("importRead")}
        </Button>
      </BottomBar>
    </div>
  );
}

/** Said before the owner photographs a whole menu for nothing. */
function NotSwitchedOn({ slug }: { slug: string }) {
  const { t } = useLocale();
  return (
    <Card className="flex flex-col items-center gap-3 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-sand text-muted">
        <FileUp className="size-7" />
      </span>
      <h1 className="text-2xl font-bold">{t("importTitle")}</h1>
      <p className="max-w-sm text-[15px]">{t("importErrorOff")}</p>
      <Link href={`/dashboard/${slug}/menu`} className="mt-2 inline-flex min-h-12 items-center rounded-2xl bg-cedar px-6 text-sm font-semibold text-white">
        {t("importSeeMenu")}
      </Link>
    </Card>
  );
}

function Reading({ onStop }: { onStop: () => Promise<void> }) {
  const { t } = useLocale();
  return (
    <Card className="flex flex-col items-center gap-3 py-14 text-center">
      <Loader2 className="size-10 animate-spin text-cedar" />
      <h1 className="text-2xl font-bold" role="status">
        {t("importReading")}
      </h1>
      <p className="max-w-sm text-[15px] text-muted">{t("importReadingHint")}</p>
      <Button variant="secondary" className="mt-2" onClick={() => void onStop()}>
        {t("importStop")}
      </Button>
    </Card>
  );
}

function Done({ slug, items }: { slug: string; items: number }) {
  const { t } = useLocale();
  return (
    <Card className="flex flex-col items-center gap-2 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-cedar text-white">
        <Check className="size-7" />
      </span>
      <h1 className="mt-2 text-2xl font-bold">{t("importDone")}</h1>
      <p className="text-[15px]">{fill(t("importDoneCount"), { items })}</p>
      <p className="text-sm text-muted">{t("importDoneNext")}</p>
      <Link href={`/dashboard/${slug}/menu`} className="mt-3 inline-flex min-h-12 items-center rounded-2xl bg-cedar px-6 text-sm font-semibold text-white">
        {t("importSeeMenu")}
      </Link>
    </Card>
  );
}

/** Keeps the page's one main button within reach of the thumb. */
function BottomBar({ note, children }: { note: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-sand bg-cream px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 lg:mx-0 lg:px-0">
      {note ? <div className="text-center text-sm font-medium text-terracotta">{note}</div> : null}
      {children}
    </div>
  );
}

// ---------- Review ----------

const noteText: Partial<Record<ImportPriceNote, TranslationKey>> = {
  missing: "importNoteMissing",
  unclear: "importNoteUnclear",
  "other-currency": "importNoteOther",
};

const waitsForCurrency = (item: MenuImportItem) => item.priceNote === "ask-currency" && item.price === null;

function Review({ initial, onDiscard, onPublished }: { initial: MenuImport; onDiscard: () => Promise<void>; onPublished: (items: number) => Promise<void> }) {
  const { t, pick } = useLocale();
  const { slug, data } = useDashboard();
  const { restaurant } = data;
  const path = `/api/restaurants/${slug}/menu/import`;
  const [categories, setCategories] = useState(initial.categories);
  /** The dishes shown while fixing prices. Fixed when the filter is tapped, so a dish stays put while its price is typed. */
  const [onlyIds, setOnlyIds] = useState<Set<string> | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The edits waiting to be saved: runs at once when the owner leaves the page, and is dropped by publish and discard. */
  const pendingSave = useRef<{ timer: number; save: () => void } | null>(null);
  const cancelSave = () => {
    window.clearTimeout(pendingSave.current?.timer);
    pendingSave.current = null;
  };

  useEffect(
    () => () => {
      window.clearTimeout(pendingSave.current?.timer);
      pendingSave.current?.save();
    },
    [],
  );

  /** Edits are saved as they are made, so a closed phone loses nothing. */
  const change = (next: MenuImportCategory[]) => {
    setCategories(next);
    setSaveState("saving");
    cancelSave();
    const save = () => {
      pendingSave.current = null;
      api(path, { method: "PUT", body: { id: initial.id, categories: next } })
        .then(() => {
          setSaveState("saved");
          setError(null);
        })
        .catch((caught: unknown) => {
          setSaveState(null);
          setError(caught instanceof Error ? caught.message : t("somethingWrong"));
        });
    };
    pendingSave.current = { timer: window.setTimeout(save, 700), save };
  };

  const mapItems = (update: (item: MenuImportItem) => MenuImportItem) => change(categories.map((category) => ({ ...category, items: category.items.map(update) })));
  const updateItem = (next: MenuImportItem) => mapItems((item) => (item.id === next.id ? next : item));
  const moveItem = (moved: MenuImportItem, categoryId: string) =>
    change(
      categories.map((category) => ({
        ...category,
        items: category.id === categoryId ? [...category.items, moved] : category.items.filter((item) => item.id !== moved.id),
      })),
    );

  const items = categories.flatMap((category) => category.items);
  const ticked = items.filter((item) => item.include).length;
  const unpriced = items.filter(needsPrice);
  const written = items.filter((item) => item.include && item.descriptionWritten && pick(item.description)).length;
  const asking = items.filter(waitsForCurrency);
  const nameless = categories.some(
    (category) => category.items.some((item) => item.include) && (!(category.name.ar || category.name.en) || category.items.some((item) => item.include && !(item.name.ar || item.name.en))),
  );

  const publish = async () => {
    setPublishing(true);
    setError(null);
    cancelSave();
    try {
      const answer = await api<{ items: number }>(`${path}/publish`, { method: "POST", body: { id: initial.id, categories } });
      await onPublished(answer.items);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t("importReviewTitle")}</h1>
        <p className="mt-1 text-[15px] text-muted">{t("importReviewHint")}</p>
        <p className="mt-2 text-sm font-semibold">{fill(t("importCounts"), { items: items.length, categories: categories.length })}</p>
      </div>

      {asking.length ? (
        <div className="space-y-3 rounded-3xl border border-gold/40 bg-gold/10 p-4">
          <div>
            <h2 className="font-bold">{t("importAskCurrency")}</h2>
            <p className="text-sm text-muted">{fill(t("importAskCurrencyHint"), { count: asking.length })}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["USD", "LBP"] as const).map((currency: MenuCurrency) => {
              const example = applyCurrency(asking[0], currency, restaurant.lbpRate);
              return (
                <button
                  key={currency}
                  type="button"
                  onClick={() => mapItems((item) => applyCurrency(item, currency, restaurant.lbpRate))}
                  className="min-h-14 rounded-2xl border border-sand bg-white px-4 py-2 text-start hover:border-cedar"
                >
                  <span className="block font-semibold">{currency === "USD" ? t("importDollars") : t("importPounds")}</span>
                  <span className="block text-xs text-muted">
                    {pick(example.name)}: <bdi dir="ltr">{asking[0].printedPrice} = {formatUsd(example.price ?? 0)}</bdi>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5 rounded-2xl bg-cedar-soft px-4 py-3 text-sm">
        {written ? <p>{fill(t("importWritten"), { count: written })}</p> : null}
        <p>{t("importAllergens")}</p>
      </div>

      {onlyIds ? (
        <button type="button" onClick={() => setOnlyIds(null)} className="min-h-11 rounded-full border border-cedar bg-white px-4 text-sm font-semibold text-cedar">
          {t("importShowAll")}
        </button>
      ) : null}

      {categories.map((category) => {
        const shown = onlyIds ? category.items.filter((item) => onlyIds.has(item.id)) : category.items;
        if (!shown.length) {
          return null;
        }
        return (
          <CategoryReview
            key={category.id}
            category={category}
            items={shown}
            categories={categories}
            onRename={(name) => change(categories.map((other) => (other.id === category.id ? { ...other, name } : other)))}
            onTickAll={(include) => change(categories.map((other) => (other.id === category.id ? { ...other, items: other.items.map((item) => ({ ...item, include })) } : other)))}
            onItem={updateItem}
            onMove={moveItem}
          />
        );
      })}

      <ErrorNote message={error} />
      <BottomBar
        note={
          unpriced.length ? (
            <button type="button" onClick={() => setOnlyIds(new Set(unpriced.map((item) => item.id)))} className="min-h-11 px-3 underline">
              {fill(t("importNeedPrice"), { count: unpriced.length })}
            </button>
          ) : ticked === 0 ? (
            t("importNoneTicked")
          ) : nameless ? (
            t("importNeedName")
          ) : null
        }
      >
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="min-h-12"
            disabled={publishing}
            onClick={() => {
              if (window.confirm(t("importDiscardConfirm"))) {
                cancelSave();
                void onDiscard();
              }
            }}
          >
            {t("importDiscard")}
          </Button>
          <Button className="min-h-12 flex-1" loading={publishing} disabled={unpriced.length > 0 || ticked === 0 || nameless} onClick={() => void publish()}>
            {fill(t("importPublish"), { count: ticked })}
          </Button>
        </div>
        <p className="h-4 text-center text-xs text-muted" role="status">
          {saveState === "saving" ? t("importSaving") : saveState === "saved" ? t("importSaved") : null}
        </p>
      </BottomBar>
    </div>
  );
}

function CategoryReview({
  category,
  items,
  categories,
  onRename,
  onTickAll,
  onItem,
  onMove,
}: {
  category: MenuImportCategory;
  items: MenuImportItem[];
  categories: MenuImportCategory[];
  onRename: (name: MenuImportCategory["name"]) => void;
  onTickAll: (include: boolean) => void;
  onItem: (item: MenuImportItem) => void;
  onMove: (item: MenuImportItem, categoryId: string) => void;
}) {
  const { t, pick } = useLocale();
  const { data } = useDashboard();
  const [open, setOpen] = useState(false);
  const joins = existingCategory(data.restaurant.categories, category.name);
  const all = category.items.every((item) => item.include);
  return (
    <section className="overflow-hidden rounded-3xl border border-sand bg-white shadow-sm">
      <div className="flex items-center gap-1 border-b border-sand bg-sand/30 pe-2">
        <Tick checked={all} onChange={onTickAll} label={fill(t("importInclude"), { name: pick(category.name) })} />
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-start">
          <span className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">{pick(category.name) || "—"}</h2>
            {joins ? <span className="block text-xs text-muted">{fill(t("importJoins"), { name: pick(joins.name) })}</span> : null}
          </span>
          <ChevronDown className={cn("size-5 shrink-0 text-muted transition", open && "rotate-180")} />
        </button>
      </div>
      {open ? (
        <div className="border-b border-sand p-4">
          <BilingualInput label={t("importCategoryName")} value={category.name} onChange={onRename} maxLength={40} />
        </div>
      ) : null}
      <ul className="divide-y divide-sand">
        {items.map((item) => (
          <ItemReview key={item.id} item={item} categoryId={category.id} categories={categories} onChange={onItem} onMove={onMove} />
        ))}
      </ul>
    </section>
  );
}

function ItemReview({
  item,
  categoryId,
  categories,
  onChange,
  onMove,
}: {
  item: MenuImportItem;
  categoryId: string;
  categories: MenuImportCategory[];
  onChange: (item: MenuImportItem) => void;
  onMove: (item: MenuImportItem, categoryId: string) => void;
}) {
  const { t, pick, locale } = useLocale();
  const { data } = useDashboard();
  const [open, setOpen] = useState(false);
  const other = item.name[locale === "ar" ? "en" : "ar"];
  const missing = needsPrice(item);
  const note = missing && item.priceNote ? noteText[item.priceNote] : undefined;
  return (
    <li className={cn(!item.include && "bg-sand/20")}>
      <div className="flex items-start gap-1 py-2 pe-3">
        <Tick checked={item.include} onChange={(include) => onChange({ ...item, include })} label={fill(t("importInclude"), { name: pick(item.name) })} />
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn("min-h-11 min-w-0 flex-1 py-1 text-start", !item.include && "opacity-50")}
        >
          <span className="block font-medium">
            <span aria-hidden>{item.emoji}</span> {pick(item.name) || "—"}
          </span>
          {other && other !== pick(item.name) ? <span className="block text-xs text-muted"><bdi>{other}</bdi></span> : null}
          {pick(item.description) ? (
            <span className="mt-0.5 line-clamp-2 text-sm text-muted">
              {item.descriptionWritten ? "✨ " : null}
              {pick(item.description)}
            </span>
          ) : null}
        </button>
        <div className="w-24 shrink-0 pt-1">
          <PriceInput
            // The currency answer fills the price in from outside: start the field again with it.
            key={waitsForCurrency(item) ? "asking" : item.priceNote}
            item={item}
            missing={missing}
            onChange={(price) => onChange({ ...item, price })}
          />
        </div>
      </div>
      <Notes item={item} note={note} duplicate={Boolean(existingItem(data.restaurant.items, item.name))} />
      {open ? (
        <div className="space-y-4 bg-cream/60 px-4 pb-4 pt-2">
          <BilingualInput label={t("itemName")} value={item.name} onChange={(name) => onChange({ ...item, name })} maxLength={60} />
          <div>
            <BilingualInput label={t("description")} value={item.description} onChange={(description) => onChange({ ...item, description })} multiline maxLength={200} />
            {item.descriptionWritten && pick(item.description) ? <p className="mt-1.5 text-xs text-muted">✨ {t("importWrittenItem")}</p> : null}
          </div>
          {categories.length > 1 ? (
            <Field label={t("category")}>
              <select value={categoryId} onChange={(event) => onMove(item, event.target.value)} className={cn(inputClass, "min-h-11")}>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {pick(category.name)}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Small lines under a dish: what is printed next to it when the price needs a look, and "already on your menu". */
function Notes({ item, note, duplicate }: { item: MenuImportItem; note?: TranslationKey; duplicate: boolean }) {
  const { t } = useLocale();
  const converted = item.include && item.priceNote === "from-lbp";
  if (!note && !duplicate && !converted) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 pb-3 pe-3 ps-12 text-xs">
      {duplicate ? <span className="rounded-full bg-gold/20 px-2 py-0.5 font-semibold">{t("importDuplicate")}</span> : null}
      {note ? <span className="font-medium text-terracotta">{t(note)}</span> : null}
      {converted ? <span className="text-muted">{t("importNoteLbp")}</span> : null}
      {(note || converted) && item.printedPrice ? (
        <span className="text-muted">
          {t("importPrinted")} <bdi>{item.printedPrice}</bdi>
        </span>
      ) : null}
    </div>
  );
}

function PriceInput({ item, missing, onChange }: { item: MenuImportItem; missing: boolean; onChange: (price: number | null) => void }) {
  const { t, pick } = useLocale();
  const [value, setValue] = useState(item.price === null ? "" : String(item.price));
  return (
    <span className="relative block" dir="ltr">
      <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm text-muted">$</span>
      <input
        inputMode="decimal"
        aria-label={`${t("price")} (USD): ${pick(item.name)}`}
        aria-invalid={missing}
        value={value}
        onChange={(event) => {
          const next = latinDigits(event.target.value).replace(",", ".").replace(/[^\d.]/g, "");
          setValue(next);
          const price = Number(next);
          onChange(next && price > 0 ? price : null);
        }}
        className={cn(inputClass, "min-h-11 ps-6 text-base font-semibold tabular-nums", missing && "border-terracotta bg-terracotta-soft", !item.include && "opacity-50")}
      />
    </span>
  );
}

function Tick({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className="grid size-11 shrink-0 place-items-center">
      <span className={cn("grid size-6 place-items-center rounded-lg border-2", checked ? "border-cedar bg-cedar text-white" : "border-muted/50 bg-white")}>
        {checked ? <Check className="size-4" strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

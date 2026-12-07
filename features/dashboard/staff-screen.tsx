"use client";

import { useCallback, useEffect, useState } from "react";
import { HandCoins, Star, Trash2, UserPlus } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { StaffView } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { ErrorNote, Field, Switch, inputClass } from "./form-kit";

/** "1, 2, 5-7" → [1, 2, 5, 6, 7]. */
export function parseTables(text: string): number[] {
  const tables = new Set<number>();
  for (const part of text.split(/[,\s،]+/)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      for (let table = Math.min(from, to); table <= Math.max(from, to) && tables.size < 500; table += 1) {
        tables.add(table);
      }
    } else if (/^\d+$/.test(part)) {
      tables.add(Number(part));
    }
  }
  return [...tables].sort((a, b) => a - b);
}

/** Waiters, the tables each one serves, and the tips and ratings they earned. */
export function StaffScreen() {
  const { t } = useLocale();
  const { slug, data } = useDashboard();
  const [staff, setStaff] = useState<StaffView[] | null>(null);
  const [name, setName] = useState("");
  const [tables, setTables] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<{ staff: StaffView[] }>(`/api/restaurants/${slug}/staff`)
        .then((result) => setStaff(result.staff))
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong"))),
    [slug, t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (request: () => Promise<unknown>) => {
    setError(null);
    try {
      await request();
      await load();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      return false;
    }
  };

  const add = async () => {
    setBusy(true);
    const added = await run(() => api(`/api/restaurants/${slug}/staff`, { method: "POST", body: { name, tables: parseTables(tables) } }));
    if (added) {
      setName("");
      setTables("");
    }
    setBusy(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("staffTitle")}</h1>
        <p className="text-sm text-muted">{t("staffHint")}</p>
      </div>
      <ErrorNote message={error} />
      <Card className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label={t("staffName")}>
          <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
        </Field>
        <Field label={t("staffTables")} hint={fill(t("staffTablesHint"), { count: data.restaurant.tableCount })}>
          <input value={tables} onChange={(event) => setTables(event.target.value)} placeholder="1-4, 9" dir="ltr" className={inputClass} />
        </Field>
        <Button loading={busy} disabled={!name.trim()} onClick={add} className="sm:mb-6">
          <UserPlus className="size-4" />
          {t("addStaff")}
        </Button>
      </Card>

      {staff === null ? <Spinner /> : null}
      {staff?.length === 0 ? <p className="py-10 text-center text-muted">{t("noStaff")}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {staff?.map((member) => (
          <StaffCard key={`${member.id}-${member.tables.join(",")}`} member={member} onRun={run} />
        ))}
      </div>
    </div>
  );
}

function StaffCard({ member, onRun }: { member: StaffView; onRun: (request: () => Promise<unknown>) => Promise<boolean> }) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const [tables, setTables] = useState(member.tables.join(", "));
  const changed = parseTables(tables).join(",") !== member.tables.join(",");
  const path = `/api/restaurants/${slug}/staff/${member.id}`;

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-lg font-bold">{member.name}</p>
          <p className="inline-flex items-center gap-1 text-sm text-muted">
            <Star className="size-4 fill-gold text-gold" />
            {member.averageRating === null ? t("noRatingsYet") : `${member.averageRating.toFixed(1)} · ${fill(t("ratingsCount"), { count: member.ratings })}`}
          </p>
        </div>
        <Switch checked={member.active} label={t("onShift")} onChange={(active) => void onRun(() => api(path, { method: "PATCH", body: { active } }))} />
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl bg-cedar-soft p-3">
          <p className="inline-flex items-center gap-1 text-xs text-muted">
            <HandCoins className="size-3.5" />
            {t("tipsToday")}
          </p>
          <Money value={member.tipsToday} showLbp={false} className="text-lg font-bold text-cedar" />
        </div>
        <div className="rounded-2xl bg-sand/50 p-3">
          <p className="text-xs text-muted">{t("tipsAllTime")}</p>
          <Money value={member.tipsTotal} showLbp={false} className="text-lg font-bold" />
        </div>
      </div>
      <div className="flex items-end gap-2">
        <Field label={t("staffTables")} className="flex-1">
          <input value={tables} onChange={(event) => setTables(event.target.value)} dir="ltr" className={inputClass} aria-label={`${t("staffTables")} · ${member.name}`} />
        </Field>
        {changed ? (
          <Button variant="secondary" onClick={() => void onRun(() => api(path, { method: "PATCH", body: { tables: parseTables(tables) } }))}>
            {t("save")}
          </Button>
        ) : null}
        <button
          type="button"
          aria-label={`${t("delete")} ${member.name}`}
          onClick={() => {
            if (window.confirm(fill(t("confirmDeleteStaff"), { name: member.name }))) {
              void onRun(() => api(path, { method: "DELETE" }));
            }
          }}
          className="grid size-10 place-items-center rounded-xl text-terracotta hover:bg-terracotta-soft"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </Card>
  );
}

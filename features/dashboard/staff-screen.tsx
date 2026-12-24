"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, HandCoins, KeyRound, MessageCircle, Star, Trash2, UserPlus } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatDate, formatTime } from "@/lib/format";
import { fill } from "@/lib/i18n";
import type { StaffRole, StaffView } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { Dialog, ErrorNote, Field, Switch, inputClass } from "./form-kit";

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

type NewLogin = { name: string; username: string; code: string };

/** Waiters and kitchen: their logins, the tables each waiter serves, and the tips and ratings they earned. */
export function StaffScreen() {
  const { t } = useLocale();
  const { slug, data } = useDashboard();
  const [staff, setStaff] = useState<StaffView[] | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<StaffRole>("waiter");
  const [tables, setTables] = useState("");
  const [issued, setIssued] = useState<NewLogin | null>(null);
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
    const added = await run(() => api(`/api/restaurants/${slug}/staff`, { method: "POST", body: { name, role, tables: role === "waiter" ? parseTables(tables) : [] } }));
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
        <p className="text-sm text-muted">{t("staffPageHint")}</p>
      </div>
      <ErrorNote message={error} />
      <Card className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("staffName")}>
            <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
          </Field>
          <fieldset className="space-y-1.5 text-sm font-medium">
            <legend className="mb-1.5">{t("staffRoleLabel")}</legend>
            <RolePicker value={role} onChange={setRole} />
          </fieldset>
        </div>
        <p className="text-sm text-muted">{t(role === "kitchen" ? "roleKitchenCan" : "roleWaiterCan")}</p>
        {role === "waiter" ? (
          <Field label={t("staffTables")} hint={fill(t("staffTablesHint"), { count: data.restaurant.tableCount })}>
            <input value={tables} onChange={(event) => setTables(event.target.value)} placeholder="1-4, 9" dir="ltr" className={inputClass} />
          </Field>
        ) : null}
        <Button loading={busy} disabled={!name.trim()} onClick={add} className="w-full sm:w-auto">
          <UserPlus className="size-4" />
          {t("addStaff")}
        </Button>
      </Card>

      {staff === null ? <Spinner /> : null}
      {staff?.length === 0 ? <p className="py-10 text-center text-muted">{t("noStaff")}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {staff?.map((member) => (
          <StaffCard key={`${member.id}-${member.tables.join(",")}`} member={member} onRun={run} onIssued={setIssued} />
        ))}
      </div>
      {issued ? <NewLoginDialog login={issued} onClose={() => setIssued(null)} /> : null}
    </div>
  );
}

function RolePicker({ value, onChange }: { value: StaffRole; onChange: (role: StaffRole) => void }) {
  const { t } = useLocale();
  return (
    <div className="flex rounded-xl bg-sand/60 p-1 text-sm font-semibold">
      {(["waiter", "kitchen"] as const).map((role) => (
        <button
          key={role}
          type="button"
          aria-pressed={value === role}
          onClick={() => value !== role && onChange(role)}
          className={cn("min-h-11 flex-1 rounded-lg px-4", value === role ? "bg-white shadow-sm" : "text-muted")}
        >
          {t(role === "kitchen" ? "roleKitchen" : "roleWaiter")}
        </button>
      ))}
    </div>
  );
}

function StaffCard({
  member,
  onRun,
  onIssued,
}: {
  member: StaffView;
  onRun: (request: () => Promise<unknown>) => Promise<boolean>;
  onIssued: (login: NewLogin) => void;
}) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const [tables, setTables] = useState(member.tables.join(", "));
  const changed = parseTables(tables).join(",") !== member.tables.join(",");
  const path = `/api/restaurants/${slug}/staff/${member.id}`;
  const waiter = member.role === "waiter";

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{member.name}</p>
          {waiter ? (
            <p className="inline-flex items-center gap-1 text-sm text-muted">
              <Star className="size-4 fill-gold text-gold" />
              {member.averageRating === null ? t("noRatingsYet") : `${member.averageRating.toFixed(1)} · ${fill(t("ratingsCount"), { count: member.ratings })}`}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={`${t("delete")} ${member.name}`}
          onClick={() => {
            if (window.confirm(fill(t("confirmDeleteStaff"), { name: member.name }))) {
              void onRun(() => api(path, { method: "DELETE" }));
            }
          }}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-terracotta hover:bg-terracotta-soft"
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      <RolePicker
        value={member.role}
        onChange={(role) => {
          if (!member.login || window.confirm(fill(t("confirmRole"), { name: member.name }))) {
            void onRun(() => api(path, { method: "PATCH", body: { role } }));
          }
        }}
      />
      <LoginPanel member={member} path={path} onRun={onRun} onIssued={onIssued} />

      {waiter ? (
        <>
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
          </div>
          <Switch checked={member.active} label={t("onShift")} onChange={(active) => void onRun(() => api(path, { method: "PATCH", body: { active } }))} />
          <p className="-mt-2 text-xs text-muted">{t("onShiftHint")}</p>
        </>
      ) : null}
    </Card>
  );
}

/** Someone's login: give one, switch it on or off, make a new code, or sign it out of every device. */
function LoginPanel({
  member,
  path,
  onRun,
  onIssued,
}: {
  member: StaffView;
  path: string;
  onRun: (request: () => Promise<unknown>) => Promise<boolean>;
  onIssued: (login: NewLogin) => void;
}) {
  const { t, locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const { login } = member;

  const issue = async () => {
    if (login && !window.confirm(fill(t("confirmNewCode"), { name: member.name }))) {
      return;
    }
    setBusy(true);
    await onRun(async () => onIssued({ name: member.name, ...(await api<Omit<NewLogin, "name">>(`${path}/login`, { method: "POST" })) }));
    setBusy(false);
  };
  const change = (body: { enabled?: boolean; signOut?: true }) => void onRun(() => api(`${path}/login`, { method: "PATCH", body }));

  if (!login) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-sand/40 p-3">
        <span className="text-sm text-muted">{t("noLoginYet")}</span>
        <Button className="px-4 py-2.5" loading={busy} onClick={() => void issue()}>
          <KeyRound className="size-4" />
          {t("giveLogin")}
        </Button>
      </div>
    );
  }
  const when = login.lastSignInAt ? fill(t("lastSignIn"), { when: `${formatDate(login.lastSignInAt, locale)} ${formatTime(login.lastSignInAt, locale)}` }) : t("neverSignedIn");
  return (
    <div className="space-y-3 rounded-2xl bg-sand/40 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="truncate">
            {t("staffSignInName")}: <bdi className="font-bold">{login.username}</bdi>
          </p>
          <p className="text-xs text-muted">{when}</p>
        </div>
        <Switch checked={login.enabled} label={t("canSignIn")} onChange={(enabled) => change({ enabled })} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" className="px-3 py-2.5 text-xs" loading={busy} onClick={() => void issue()}>
          <KeyRound className="size-4" />
          {t("newCode")}
        </Button>
        {login.enabled && login.lastSignInAt ? (
          <Button variant="secondary" className="px-3 py-2.5 text-xs" onClick={() => change({ signOut: true })}>
            {t("signOutDevices")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** The link, name and code to hand over. The code can't be shown again: only its hash is kept. */
function NewLoginDialog({ login, onClose }: { login: NewLogin; onClose: () => void }) {
  const { t, pick } = useLocale();
  const { slug, data } = useDashboard();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/login/${slug}`;
  const code = `${login.code.slice(0, 4)} ${login.code.slice(4)}`;
  const message = fill(t("loginMessage"), { place: pick(data.restaurant.name), link, username: login.username, code });

  return (
    <Dialog
      title={fill(t("loginReady"), { name: login.name })}
      onClose={onClose}
      footer={
        <>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-cedar px-5 py-3 text-sm font-semibold text-white hover:bg-cedar-dark"
          >
            <MessageCircle className="size-4" />
            {t("shareWhatsapp")}
          </a>
          <Button variant="secondary" onClick={() => void navigator.clipboard?.writeText(message).then(() => setCopied(true))}>
            <Copy className="size-4" />
            {t(copied ? "copied" : "copyAll")}
          </Button>
        </>
      }
    >
      <dl className="space-y-3 rounded-2xl bg-white p-4">
        {[
          [t("signInLink"), link, "text-sm font-medium"],
          [t("staffSignInName"), login.username, "text-lg font-bold"],
          [t("code"), code, "font-mono text-2xl font-bold tracking-wider"],
        ].map(([label, value, look]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className={cn("break-all", look)}>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{t("codeShownOnce")}</p>
    </Dialog>
  );
}

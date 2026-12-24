import { randomBytes, randomInt } from "node:crypto";
import { hashPassword } from "./password";
import { getStore, requireFeature, StoreError, type Store } from "./store";
import type { Staff, StaffRole, StaffView } from "./types";

/*
 * Logins for waiters and the kitchen. The owner gives one from the Staff page: a short name and an 8-digit code,
 * shown once. No email address is needed, and digits are easy to type on an Arabic or an English keyboard.
 * The sign-in itself and the session are in lib/auth.ts; what a login may see and do is in lib/staff-board.ts.
 */

const CODE_DIGITS = 8;

/** People added before roles existed serve tables, so they are waiters. */
export const staffRole = (member: Staff): StaffRole => member.role ?? "waiter";

export function readRole(value: unknown): StaffRole {
  if (value !== "waiter" && value !== "kitchen") {
    throw new StoreError("Choose waiter or kitchen");
  }
  return value;
}

/** A name as it is typed at sign-in: spaces, capitals, accents and the usual Arabic spelling variants don't matter. */
export function readUsername(value: unknown): string {
  return String(value ?? "")
    .slice(0, 80)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
    .replace(/[ٱآأإ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .slice(0, 40);
}

/** The digits of a code, typed with Latin or Arabic digits, with or without the space. Empty when it can't be a code. */
export function readCode(value: unknown): string {
  const digits = String(value ?? "")
    .slice(0, 40)
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, "");
  return digits.length === CODE_DIGITS ? digits : "";
}

export const findByUsername = (store: Store, username: string): Staff | undefined => store.staff.find((member) => member.login?.username === username);

export const loginView = ({ login }: Staff): StaffView["login"] =>
  login ? { username: login.username, enabled: login.enabled, lastSignInAt: login.lastSignInAt } : null;

const newSessionKey = (): string => randomBytes(9).toString("hex");

export function signOutEverywhere(member: Staff): void {
  if (member.login) {
    member.login.sessionKey = newSessionKey();
  }
}

/** The first name, with a number when someone else has it. */
function freeUsername(store: Store, member: Staff): string {
  const first = readUsername(member.name.trim().split(/\s+/)[0]);
  const wanted = first.length >= 2 ? first : readUsername(member.name) || "staff";
  for (let count = 1; ; count += 1) {
    const username = count === 1 ? wanted : `${wanted}${count}`;
    if (!findByUsername(store, username)) {
      return username;
    }
  }
}

function findMember(store: Store, staffId: string): Staff {
  const member = store.staff.find((candidate) => candidate.id === staffId);
  if (!member) {
    throw new StoreError("Staff member not found", 404);
  }
  return member;
}

/**
 * Gives someone a login, or a new code when they have one: the old code and every session of it stop working at once.
 * The code is returned this one time; only its hash is kept.
 */
export function issueStaffCode(slug: string, staffId: string): { username: string; code: string } {
  requireFeature(slug, "ordering");
  const store = getStore(slug);
  const member = findMember(store, staffId);
  const code = String(randomInt(10 ** CODE_DIGITS)).padStart(CODE_DIGITS, "0");
  member.login = {
    username: member.login?.username ?? freeUsername(store, member),
    codeHash: hashPassword(code),
    enabled: true,
    sessionKey: newSessionKey(),
    lastSignInAt: member.login?.lastSignInAt,
  };
  return { username: member.login.username, code };
}

/** Body: `enabled` switches the login on or off (off also signs it out), `signOut: true` only signs it out everywhere. */
export function updateStaffLogin(slug: string, staffId: string, body: Record<string, unknown>): { login: StaffView["login"] } {
  const member = findMember(getStore(slug), staffId);
  if (!member.login) {
    throw new StoreError("This person has no login yet", 404);
  }
  if (typeof body.enabled !== "boolean" && body.signOut !== true) {
    throw new StoreError("Nothing to change");
  }
  if (typeof body.enabled === "boolean") {
    member.login.enabled = body.enabled;
  }
  if (body.signOut === true || body.enabled === false) {
    signOutEverywhere(member);
  }
  return { login: loginView(member) };
}

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isDemoCopy } from "./demo";
import { generatePassword, hashPassword, verifyPassword } from "./password";
import { getPlatform, getStore, requireFeature, StoreError } from "./store";
import { findByUsername, readCode, readUsername, staffRole } from "./staff-login";
import type { Staff, StaffRole } from "./types";

/**
 * Sign-in for the platform's super admin, for each business owner and for the owner's staff.
 *
 * A session is an HttpOnly cookie holding `role.slug.expiry` signed with HMAC-SHA256. Set
 * SESSION_SECRET so sessions survive restarts; without it a random secret is made per process.
 * Passwords are hashed with scrypt.
 *
 * A staff session also names the person and their login's `sessionKey`, and is checked against the staff list on
 * every request: switching a login off, giving it a new code, changing the role or removing the person ends it at once.
 */
export const SESSION_COOKIE = "tawla_session";
const SESSION_HOURS = 12;
/**
 * A waiter's phone stays signed in for a long shift. The kitchen's shared screen stays on the wall for a month: it
 * shows no prices and no customer details, and the owner can sign it out from the Staff page.
 */
const STAFF_SESSION_HOURS: Record<StaffRole, number> = { waiter: 16, kitchen: 30 * 24 };

export type StaffSession = { role: "staff"; slug: string; staffId: string; staffRole: StaffRole; name: string };
export type Session = { role: "super" } | { role: "owner"; slug: string } | StaffSession;

const globalForAuth = globalThis as unknown as {
  __tawlaAuth?: { secret: string; superPassword: string; attempts: Map<string, { count: number; until: number }> };
};

function authState() {
  if (!globalForAuth.__tawlaAuth) {
    const superPassword = process.env.SUPER_ADMIN_PASSWORD || randomBytes(9).toString("base64url");
    if (!process.env.SUPER_ADMIN_PASSWORD) {
      console.log(`[tawla] Super admin password for this run: ${superPassword} (set SUPER_ADMIN_PASSWORD to choose one)`);
    }
    globalForAuth.__tawlaAuth = {
      secret: process.env.SESSION_SECRET || randomBytes(32).toString("hex"),
      superPassword,
      attempts: new Map(),
    };
  }
  return globalForAuth.__tawlaAuth;
}

function sameText(first: string, second: string): boolean {
  const a = createHmac("sha256", "compare").update(first).digest();
  const b = createHmac("sha256", "compare").update(second).digest();
  return timingSafeEqual(a, b);
}

function sign(value: string): string {
  return createHmac("sha256", authState().secret).update(value).digest("base64url");
}

function encodeSession(session: Exclude<Session, StaffSession>): string {
  const expires = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const value = `${session.role}.${session.role === "owner" ? session.slug : "-"}.${expires}`;
  return `${value}.${sign(value)}`;
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

export function getSession(request: Request): Session | null {
  const raw = readCookie(request, SESSION_COOKIE);
  const parts = raw?.split(".");
  if (parts?.length === 6 && parts[0] === "staff") {
    return readStaffSession(parts);
  }
  if (!parts || parts.length !== 4) {
    return null;
  }
  const [role, slug, expires, signature] = parts;
  const value = `${role}.${slug}.${expires}`;
  if (!sameText(signature, sign(value)) || Number(expires) < Date.now()) {
    return null;
  }
  if (role === "super") {
    return { role: "super" };
  }
  if (role === "owner" && getPlatform().venues.has(slug)) {
    return { role: "owner", slug };
  }
  return null;
}

/** `staff.slug.staffId.sessionKey.expires.signature`. Valid only while the login is on and still has that session key. */
function readStaffSession(parts: string[]): StaffSession | null {
  const [, slug, staffId, sessionKey, expires, signature] = parts;
  if (!sameText(signature, sign(parts.slice(0, 5).join("."))) || Number(expires) < Date.now()) {
    return null;
  }
  const member = getPlatform().venues.get(slug)?.staff.find((candidate) => candidate.id === staffId);
  if (!member?.login?.enabled || member.login.sessionKey !== sessionKey) {
    return null;
  }
  return { role: "staff", slug, staffId, staffRole: staffRole(member), name: member.name };
}

/**
 * The owner of this business, or the super admin. Staff never pass: what they may do is under `/shift` (`requireStaff`).
 * A visitor's demo copy is open to whoever has its link (see lib/demo.ts).
 */
export function requireOwner(request: Request, slug: string): Session {
  if (isDemoCopy(slug)) {
    return { role: "owner", slug };
  }
  const session = getSession(request);
  if (!session) {
    throw new StoreError("Sign in to continue", 401);
  }
  if (session.role === "super" || (session.role === "owner" && session.slug === slug)) {
    return session;
  }
  throw new StoreError(session.role === "owner" ? "You can only manage your own business" : "Only the owner can do this", 403);
}

/** A signed-in waiter or kitchen login of this business. In a demo copy, `?as=waiter` or `?as=kitchen` is enough. */
export function requireStaff(request: Request, slug: string): StaffSession {
  const session = getSession(request);
  const role = isDemoCopy(slug) ? new URL(request.url).searchParams.get("as") : null;
  const member = role ? getStore(slug).staff.find((candidate) => staffRole(candidate) === role) : undefined;
  if (member) {
    return { role: "staff", slug, staffId: member.id, staffRole: staffRole(member), name: member.name };
  }
  if (!session) {
    throw new StoreError("Sign in to continue", 401);
  }
  if (session.role !== "staff" || session.slug !== slug) {
    throw new StoreError("This page is for the staff of this business", 403);
  }
  return session;
}

export function requireSuper(request: Request): void {
  const session = getSession(request);
  if (!session) {
    throw new StoreError("Sign in to continue", 401);
  }
  if (session.role !== "super") {
    throw new StoreError("Super admin only", 403);
  }
}

/** Slows down password guessing: `limit` wrong tries lock that key for some minutes (5 and 5 unless told otherwise). */
function throttle(key: string, failed: boolean | null, limit = 5, minutes = 5): void {
  const { attempts } = authState();
  const now = Date.now();
  const entry = attempts.get(key);
  if (failed === null) {
    if (entry && entry.until > now) {
      throw new StoreError("Too many attempts. Try again in a few minutes.", 429);
    }
    return;
  }
  if (!failed) {
    attempts.delete(key);
    return;
  }
  const count = (entry && entry.until <= now && entry.count >= limit ? 0 : (entry?.count ?? 0)) + 1;
  attempts.set(key, { count, until: count >= limit ? now + minutes * 60 * 1000 : 0 });
}

/** The address a request comes from, for limits on tries. */
export function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

const globalForSignups = globalThis as unknown as { __tawlaSignups?: Map<string, number[]> };

/** At most 10 self sign-ups per address per hour. */
export function limitSignups(request: Request): void {
  const signups = (globalForSignups.__tawlaSignups ??= new Map<string, number[]>());
  const key = clientKey(request);
  const now = Date.now();
  const recent = (signups.get(key) ?? []).filter((time) => time > now - 60 * 60 * 1000);
  if (recent.length >= 10) {
    throw new StoreError("Too many sign-ups. Try again later.", 429);
  }
  signups.set(key, [...recent, now]);
}

export function loginOwner(request: Request, emailInput: unknown, passwordInput: unknown): { slug: string; cookie: string } {
  const email = String(emailInput ?? "").trim().toLowerCase();
  const password = String(passwordInput ?? "");
  const key = `owner:${clientKey(request)}:${email}`;
  throttle(key, null);
  const store = [...getPlatform().venues.values()].find((candidate) => candidate.login.email.toLowerCase() === email);
  const valid = Boolean(store && password && verifyPassword(password, store.login.passwordHash));
  throttle(key, !valid);
  if (!store || !valid) {
    throw new StoreError("Wrong email or password", 401);
  }
  return { slug: store.entity.slug, cookie: sessionCookie(request, { role: "owner", slug: store.entity.slug }) };
}

/** Checked when there is no such login, so a wrong name takes as long to answer as a wrong code. */
let nobodyHash: string | undefined;

/**
 * Staff sign-in, with the name and 8-digit code the owner gave them. On top of the lock per address, 30 wrong codes
 * from any address lock the login for 15 minutes: a code is short, and an address is easy to change.
 */
export function loginStaff(request: Request, slugInput: unknown, nameInput: unknown, codeInput: unknown): { slug: string; cookie: string } {
  const slug = String(slugInput ?? "").slice(0, 60);
  const username = readUsername(nameInput);
  const code = readCode(codeInput);
  const store = getPlatform().venues.get(slug);
  const member = store && username ? findByUsername(store, username) : undefined;
  const account = attemptsKey(slug, member?.id ?? `?${username}`);
  const fromHere = `${account}${clientKey(request)}`;
  throttle(fromHere, null);
  throttle(account, null);
  const matches = verifyPassword(code || "-", member?.login?.codeHash ?? (nobodyHash ??= hashPassword(generatePassword())));
  const valid = Boolean(member && code && matches);
  throttle(fromHere, !valid);
  throttle(account, !valid, 30, 15);
  if (!member?.login || !valid) {
    throw new StoreError("Wrong name or code", 401);
  }
  if (!member.login.enabled) {
    throw new StoreError("This login is switched off. Ask the owner.", 403);
  }
  requireFeature(slug, "ordering");
  member.login.lastSignInAt = new Date().toISOString();
  return { slug, cookie: staffCookie(request, slug, member) };
}

const attemptsKey = (slug: string, who: string): string => `staff:${slug}:${who}:`;

/** A new code starts with a clean slate, so someone locked out can sign in with it at once. */
export function forgetStaffAttempts(slug: string, staffId: string): void {
  const { attempts } = authState();
  for (const key of attempts.keys()) {
    if (key.startsWith(attemptsKey(slug, staffId))) {
      attempts.delete(key);
    }
  }
}

function staffCookie(request: Request, slug: string, member: Staff): string {
  const seconds = STAFF_SESSION_HOURS[staffRole(member)] * 3600;
  const value = `staff.${slug}.${member.id}.${member.login!.sessionKey}.${Date.now() + seconds * 1000}`;
  return `${SESSION_COOKIE}=${value}.${sign(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secureFlag(request)}`;
}

export function loginSuper(request: Request, passwordInput: unknown): { cookie: string } {
  const key = `super:${clientKey(request)}`;
  throttle(key, null);
  const valid = typeof passwordInput === "string" && sameText(passwordInput, authState().superPassword);
  throttle(key, !valid);
  if (!valid) {
    throw new StoreError("Wrong password", 401);
  }
  return { cookie: sessionCookie(request, { role: "super" }) };
}

/** Sets a business owner's password (super admin), returning the new one. */
export function setOwnerPassword(slug: string, password = generatePassword()): string {
  getStore(slug).login.passwordHash = hashPassword(password);
  return password;
}

export function secureFlag(request: Request): string {
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return proto === "https" ? "; Secure" : "";
}

export function sessionCookie(request: Request, session: Exclude<Session, StaffSession>): string {
  return `${SESSION_COOKIE}=${encodeSession(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${secureFlag(request)}`;
}

export function clearedCookie(request: Request): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag(request)}`;
}


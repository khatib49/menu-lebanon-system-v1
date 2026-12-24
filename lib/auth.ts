import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { generatePassword, hashPassword, verifyPassword } from "./password";
import { getPlatform, getStore, StoreError } from "./store";

/**
 * Sign-in for the platform's super admin and for each business owner.
 *
 * A session is an HttpOnly cookie holding `role.slug.expiry` signed with HMAC-SHA256. Set
 * SESSION_SECRET so sessions survive restarts; without it a random secret is made per process.
 * Passwords are hashed with scrypt.
 */
export const SESSION_COOKIE = "tawla_session";
const SESSION_HOURS = 12;

export type Session = { role: "super" } | { role: "owner"; slug: string };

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

function encodeSession(session: Session): string {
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

/** The owner of this business, or the super admin. */
export function requireOwner(request: Request, slug: string): Session {
  const session = getSession(request);
  if (!session) {
    throw new StoreError("Sign in to continue", 401);
  }
  if (session.role === "owner" && session.slug !== slug) {
    throw new StoreError("You can only manage your own business", 403);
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

/** Slows down password guessing: 5 wrong tries lock that key for 5 minutes. */
function throttle(key: string, failed: boolean | null): void {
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
  const count = (entry && entry.until <= now && entry.count >= 5 ? 0 : (entry?.count ?? 0)) + 1;
  attempts.set(key, { count, until: count >= 5 ? now + 5 * 60 * 1000 : 0 });
}

function clientKey(request: Request): string {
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

export function sessionCookie(request: Request, session: Session): string {
  return `${SESSION_COOKIE}=${encodeSession(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${secureFlag(request)}`;
}

export function clearedCookie(request: Request): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureFlag(request)}`;
}


import { deflateRawSync, inflateRawSync } from "node:zlib";
import { readCookie, secureFlag } from "./auth";
import { readLastOrder, type LastOrder } from "./usual";

/*
 * A copy of the guest's last order in a cookie on their own phone. Safari on iPhone deletes what a page stored
 * itself after 7 days without a visit, but keeps cookies set by the server, and most guests come back later than
 * that. Nothing is kept on our side, and the cookie goes only to this business's own `usual` address.
 */

const COOKIE = "tawla_usual";
const KEEP_DAYS = 180;
/** Browsers drop cookies above 4 KB. */
const MAX_LENGTH = 3800;

const attributes = (request: Request, slug: string, maxAge: number): string =>
  `Path=/api/restaurants/${slug}/usual; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureFlag(request)}`;

export function usualFromCookie(request: Request): LastOrder | null {
  try {
    const raw = readCookie(request, COOKIE);
    return raw ? readLastOrder(JSON.parse(inflateRawSync(Buffer.from(raw, "base64url"), { maxOutputLength: 64 * 1024 }).toString("utf8"))) : null;
  } catch {
    // Cut short or tampered with: the same as no memory.
    return null;
  }
}

/** The cookie holding the order. An order too long for a cookie is cleared, and stays only in the phone's own storage. */
export function usualCookie(request: Request, slug: string, order: LastOrder | null): string {
  const value = order ? deflateRawSync(JSON.stringify(order)).toString("base64url") : "";
  return value && value.length <= MAX_LENGTH ? `${COOKIE}=${value}; ${attributes(request, slug, KEEP_DAYS * 24 * 60 * 60)}` : `${COOKIE}=; ${attributes(request, slug, 0)}`;
}

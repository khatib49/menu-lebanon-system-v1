/*
 * The full demo of Soubra's (`/demo`) gives every visitor a private copy of the business, under a link name of its own.
 * This file is shared with the browser; the copies themselves are in lib/demo.ts.
 */

/** No business can take a link name that starts like this (see `createEntity` in lib/admin.ts). */
export const DEMO_PREFIX = "demo-";
const demoSlug = /^demo-soubras-[0-9a-f]{18}$/;

/** Looks like a visitor's copy. Only the server can tell whether it handed the name out (`isDemoCopy` in lib/demo.ts). */
export const isDemoSlug = (slug: string): boolean => demoSlug.test(slug);

/** The table the tour orders from: empty when the demo starts. */
export const DEMO_TABLE = 5;
/** A table with a bill to split. */
export const DEMO_BILL_TABLE = 2;

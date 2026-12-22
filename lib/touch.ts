/**
 * Which businesses were read or changed since the last save. lib/store.ts records every business it hands out,
 * and lib/persistence.ts saves the ones whose data changed. Kept on globalThis because Next.js bundles this file
 * more than once (routes, pages, instrumentation) while they all share one process.
 */
type TouchState = { slugs: Set<string> };

const globalForTouch = globalThis as unknown as { __tawlaTouched?: TouchState };

function state(): TouchState {
  return (globalForTouch.__tawlaTouched ??= { slugs: new Set() });
}

export function touch(slug: string): void {
  state().slugs.add(slug);
}

/** The businesses touched since the last call, emptying the list. */
export function takeTouched(): string[] {
  const { slugs } = state();
  const taken = [...slugs];
  slugs.clear();
  return taken;
}

/**
 * JSON that keeps Maps and Sets, so a business's data (see Store in lib/store.ts) can be saved as text
 * and read back with the same shape.
 */
const MAP = "$tawlaMap";
const SET = "$tawlaSet";

export function encode(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item instanceof Map) {
      return { [MAP]: [...item.entries()] };
    }
    if (item instanceof Set) {
      return { [SET]: [...item.values()] };
    }
    return item;
  });
}

export function decode<T>(text: string): T {
  return JSON.parse(text, (_key, item: unknown) => {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      if (MAP in record && Array.isArray(record[MAP])) {
        return new Map(record[MAP] as Array<[unknown, unknown]>);
      }
      if (SET in record && Array.isArray(record[SET])) {
        return new Set(record[SET] as unknown[]);
      }
    }
    return item;
  }) as T;
}

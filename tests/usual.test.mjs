/**
 * Tests of "Your usual": what is remembered of a guest's orders and how it is checked against today's menu
 * (lib/usual.ts, run directly), and the cookie that keeps a copy (needs the running server).
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { api, fails, ok } from "./helpers.mjs";

const folder = await mkdtemp(join(tmpdir(), "tawla-usual-"));
after(() => rm(folder, { recursive: true, force: true }));
for (const name of ["menu", "usual"]) {
  const source = await readFile(new URL(`../lib/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  await writeFile(join(folder, `${name}.mjs`), outputText.replace('"./menu"', '"./menu.mjs"'));
}
const { checkUsual, isBack, readLastOrder, rememberedLines, withOrder, withoutDish } = await import(pathToFileURL(join(folder, "usual.mjs")).href);

const text = (en) => ({ ar: `${en} بالعربي`, en });
const portion = { id: "portion", name: text("Portion"), required: true, multiple: false, options: [{ id: "regular", name: text("Regular"), priceDelta: 0 }, { id: "large", name: text("Large"), priceDelta: 3 }] };
const extras = { id: "extras", name: text("Extras"), required: false, multiple: true, options: [{ id: "garlic", name: text("Extra garlic"), priceDelta: 0.5 }, { id: "fries", name: text("Fries"), priceDelta: 1 }] };
const menu = (change = {}) => ({
  items: [
    { id: "hummus", name: text("Hummus"), price: 5, available: true, allergens: ["sesame"] },
    { id: "taouk", name: text("Taouk"), price: 13, available: true, modifierGroups: [portion, extras] },
    { id: "cola", name: text("Cola"), price: 2, available: true, allergens: [] },
  ].flatMap((item) => (change[item.id] === null ? [] : [{ ...item, ...change[item.id] }])),
});
const dish = (itemId, quantity = 1, optionIds = [], note) => ({ itemId, quantity, optionIds, note });
const at = (hours) => new Date(Date.UTC(2026, 11, 1, 12) + hours * 3600_000);
const visit = (...dishes) => withOrder(null, rememberedLines(menu(), dishes), at(0));
const full = visit(dish("hummus", 2, [], "no oil"), dish("taouk", 1, ["large", "garlic"]), dish("cola", 3));

describe("what the phone remembers", () => {
  test("dishes with their choices, note, quantity and that day's price", () => {
    assert.deepEqual(full.lines[1], {
      itemId: "taouk",
      name: text("Taouk"),
      quantity: 1,
      options: [{ id: "large", name: text("Large") }, { id: "garlic", name: text("Extra garlic") }],
      note: undefined,
      unitPrice: 16.5,
    });
    assert.equal(full.lines[0].note, "no oil");
  });

  test("a second round joins the visit, and an order sent again doesn't double", () => {
    const again = withOrder(full, rememberedLines(menu(), [dish("cola", 1), dish("hummus", 2, [], "no oil"), dish("hummus", 1)]), at(1));
    assert.deepEqual(again.lines.map((line) => [line.itemId, line.quantity, line.note]), [["hummus", 2, "no oil"], ["taouk", 1, undefined], ["cola", 3, undefined], ["hummus", 1, undefined]]);
    assert.equal(again.at, at(1).toISOString());
  });

  test("the next visit replaces it, and it is only offered on a new visit", () => {
    assert.deepEqual(withOrder(full, rememberedLines(menu(), [dish("cola")]), at(30)).lines.map((line) => line.itemId), ["cola"]);
    assert.equal(isBack(full, at(1).getTime()), false);
    assert.equal(isBack(full, at(3).getTime()), true);
    // Ordered after the screen was opened.
    assert.equal(isBack(full, at(-1).getTime()), false);
  });

  test("a dish taken out of the table's order is forgotten, whatever the order of its choices", () => {
    assert.deepEqual(withoutDish(full, dish("taouk", 1, ["garlic", "large"])).lines.map((line) => line.itemId), ["hummus", "cola"]);
    assert.equal(withoutDish(visit(dish("cola")), dish("cola")), null);
  });

  test("damaged memory is ignored, line by line", () => {
    assert.deepEqual(readLastOrder(JSON.parse(JSON.stringify(full))).lines.length, 3);
    for (const bad of [null, 5, "x", {}, { at: "never", lines: [] }, { at: full.at, lines: [] }, { at: full.at, lines: [null, { itemId: "hummus" }] }]) {
      assert.equal(readLastOrder(bad), null);
    }
    assert.equal(readLastOrder({ at: full.at, lines: [{ ...full.lines[0], quantity: 0 }, full.lines[2]] }).lines.length, 1);
  });
});

describe("last order against today's menu", () => {
  test("nothing changed", () => {
    const usual = checkUsual(menu(), full, []);
    assert.equal(usual.changed, false);
    assert.equal(usual.total, 2 * 5 + 16.5 + 3 * 2);
    assert.deepEqual(usual.lines[1].optionIds, ["large", "garlic"]);
  });

  test("today's price counts, and the old one is shown", () => {
    const usual = checkUsual(menu({ hummus: { price: 6 }, cola: { offerPrice: 1 } }), full, []);
    assert.deepEqual(usual.lines.map((line) => [line.unitPrice, line.was]), [[6, 5], [16.5, undefined], [1, 2]]);
    assert.equal(usual.total, 12 + 16.5 + 3);
    assert.equal(usual.changed, true);
  });

  test("sold-out and removed dishes are left out and named", () => {
    const usual = checkUsual(menu({ hummus: { available: false }, cola: null }), full, []);
    assert.deepEqual(usual.lines.map((line) => line.itemId), ["taouk"]);
    assert.deepEqual([usual.soldOut, usual.removed], [[text("Hummus")], [text("Cola")]]);
    assert.equal(usual.changed, true);
  });

  test("a dish with an allergen the guest avoids is left out, and unknown allergens are pointed out", () => {
    const usual = checkUsual(menu(), full, ["sesame"]);
    assert.deepEqual(usual.avoided, [text("Hummus")]);
    assert.equal(usual.unlisted, 1);
    assert.equal(usual.changed, true);
  });

  test("a choice that is gone is named, and a required one gets the first on offer", () => {
    const only = { ...portion, options: [portion.options[0]] };
    const [line] = checkUsual(menu({ taouk: { modifierGroups: [only] } }), visit(dish("taouk", 1, ["large", "garlic"])), []).lines;
    assert.deepEqual(line.optionIds, ["regular"]);
    assert.deepEqual(line.swapped, [{ from: text("Large"), to: text("Regular") }, { from: text("Extra garlic"), to: null }]);
    const [added] = checkUsual(menu({ hummus: { modifierGroups: [portion] } }), visit(dish("hummus")), []).lines;
    assert.deepEqual([added.optionIds, added.swapped], [["regular"], [{ from: null, to: text("Regular") }]]);
  });
});

describe("the copy in a cookie", () => {
  const put = (order) => fetch(`${api}/usual`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ order }) });
  const get = async (cookie) => (await (await fetch(`${api}/usual`, { headers: cookie ? { Cookie: cookie } : {} })).json()).order;

  test("gives the order back to the phone that has it, and to nobody else", async () => {
    const response = await put(full);
    assert.equal(response.status, 200);
    const header = response.headers.get("set-cookie");
    assert.match(header, /HttpOnly/);
    assert.match(header, /Path=\/api\/restaurants\/beit-beirut\/usual/);
    assert.match(header, /Max-Age=15552000/);
    assert.deepEqual(await get(header.split(";")[0]), JSON.parse(JSON.stringify(full)));
    assert.equal(await get(), null);
  });

  test("a normal big order fits; one too long is not kept, and null forgets", async () => {
    const lines = Array.from({ length: 20 }, (_, index) => ({ ...full.lines[1], itemId: `item_${crypto.randomUUID().slice(0, 8)}`, name: text(`Dish number ${index}`) }));
    const header = (await put({ at: full.at, lines })).headers.get("set-cookie");
    assert.equal((await get(header.split(";")[0])).lines.length, 20);
    const noise = () => Array.from({ length: 200 }, () => String.fromCharCode(0x600 + Math.floor(Math.random() * 200))).join("");
    assert.match((await put({ at: full.at, lines: lines.map((line) => ({ ...line, note: noise() })) })).headers.get("set-cookie"), /Max-Age=0/);
    assert.match((await put(null)).headers.get("set-cookie"), /^tawla_usual=;.*Max-Age=0/);
  });

  test("a damaged cookie is no memory, and an unknown business is refused", async () => {
    for (const cookie of ["tawla_usual=abc", "tawla_usual=%E0%A4%A", "tawla_usual="]) {
      assert.equal(await get(cookie), null);
    }
    await fails(`${api.replace("beit-beirut", "nowhere")}/usual`, {}, 404);
    await fails("/usual", { method: "PUT", body: "x" });
    await ok("/usual");
  });
});

/**
 * Checks the menu import from upload to live menu. It starts its own Tawla server (in memory, no database) and a small
 * stand-in for the Claude API, so it needs no key and costs nothing:
 *   npm run build && npm run test:import
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import { applyCurrency, lbpToUsd, printedNumbers } from "../lib/menu-import-rules.ts";

const port = Number(process.env.TEST_PORT ?? 3191);
const base = `http://localhost:${port}`;
const api = `${base}/api/restaurants/beit-beirut`;
const rate = 89500;

const png = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);
const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

const dish = (name_en, name_ar, printed_price, price_amount, price_currency, more = {}) => ({
  name_ar,
  name_en,
  description_ar: `وصف ${name_ar}`,
  description_en: `About ${name_en}`,
  description_printed: true,
  printed_price,
  price_amount,
  price_currency,
  price_is_clear: true,
  emoji: "🍲",
  ...more,
});

const menu = {
  is_menu: true,
  categories: [
    {
      name_ar: "شوربات",
      name_en: "Soups",
      items: [
        dish("Lentil soup", "شوربة عدس", "$4.50", 4.5, "USD"),
        dish("Chicken soup", "شوربة دجاج", "450.000 ل.ل", 450000, "LBP", { description_printed: false }),
        dish("Onion soup", "شوربة بصل", "", null, "not_shown"),
        dish("Smudged soup", "شوربة", "$1?", null, "USD", { price_is_clear: false }),
        // The number is not what is printed: must not be trusted.
        dish("Invented soup", "شوربة مخترعة", "$6", 9, "USD"),
        dish("Riyal soup", "شوربة ريال", "SAR 25", 25, "other"),
      ],
    },
    { name_ar: "مقبلات باردة", name_en: "Cold mezze", items: [dish("Hummus", "حمص", "٨", 8, "not_shown"), dish("Warak enab", "ورق عنب", "7", 7, "not_shown")] },
  ],
};

/** What the stand-in answers next: { answer }, { stop } to cut the answer off, { status } for an error, { hold } to wait. */
let next = {};
const requests = [];
const claude = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  requests.push(JSON.parse(Buffer.concat(chunks).toString()));
  const plan = next;
  await plan.hold;
  if (plan.status) {
    response.writeHead(plan.status, { "Content-Type": "application/json", "x-should-retry": "false" });
    response.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "stand-in error" } }));
    return;
  }
  const answer = plan.answer ?? JSON.stringify(menu);
  response.writeHead(200, { "Content-Type": "text/event-stream" });
  const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  send("message_start", {
    message: { id: "msg_1", type: "message", role: "assistant", model: "stand-in", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } },
  });
  send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
  for (let at = 0; at < answer.length; at += 500) {
    send("content_block_delta", { index: 0, delta: { type: "text_delta", text: answer.slice(at, at + 500) } });
  }
  send("content_block_stop", { index: 0 });
  send("message_delta", { delta: { stop_reason: plan.stop ?? "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } });
  send("message_stop", {});
  response.end();
});

let server;
let cookie;

async function call(path, { method = "GET", body, form, as = cookie } = {}) {
  const response = await fetch(path.startsWith("http") ? path : `${api}${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(as ? { Cookie: as } : {}) },
    body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: response.status, data: await response.json(), response };
}

async function ok(path, options) {
  const { status, data } = await call(path, options);
  assert.equal(status, 200, `${options?.method ?? "GET"} ${path}: ${JSON.stringify(data)}`);
  return data;
}

async function fails(path, options, status) {
  const result = await call(path, options);
  assert.equal(result.status, status, JSON.stringify(result.data));
  return result.data.message;
}

const form = (...files) => {
  const data = new FormData();
  files.forEach(([bytes, name, type]) => data.append("files", new File([bytes], name, { type })));
  return data;
};
const photo = () => form([png, "menu.png", "image/png"]);
const start = (plan = {}, files = photo()) => {
  next = plan;
  return ok("/menu/import", { method: "POST", form: files });
};
const discard = () => ok("/menu/import", { method: "DELETE" });

async function finished() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const { import: current } = await ok("/menu/import");
    if (current?.status !== "reading") {
      return current;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("still reading");
}

const liveMenu = async () => {
  const { items, categories } = await ok("", { as: null });
  return { items, categories };
};

before(async () => {
  await new Promise((resolve) => claude.listen(0, resolve));
  const env = { ...process.env, ANTHROPIC_API_KEY: "stand-in", ANTHROPIC_BASE_URL: `http://localhost:${claude.address().port}` };
  delete env.DATABASE_URL;
  delete env.ANTHROPIC_AUTH_TOKEN;
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { env, stdio: "ignore" });
  for (let attempt = 0; attempt < 100; attempt++) {
    if ((await fetch(`${base}/api/plans`).catch(() => null))?.status === 200) {
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const { response } = await call(`${base}/api/auth/login`, { method: "POST", body: { email: "owner@beitbeirut.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" }, as: null });
  cookie = response.headers.get("set-cookie").split(";")[0];
  await ok("/settings", { method: "PATCH", body: { lbpRate: rate } });
});

after(() => {
  server?.kill("SIGKILL");
  claude.close();
  claude.closeAllConnections();
});

describe("price rules", () => {
  test("numbers are read as they are printed on Lebanese menus", () => {
    assert.deepEqual(printedNumbers("$4.50"), [4.5]);
    assert.deepEqual(printedNumbers("12,5 $"), [12.5]);
    assert.deepEqual(printedNumbers("450.000 ل.ل"), [450000]);
    assert.deepEqual(printedNumbers("1,250,000 LL"), [1250000]);
    assert.deepEqual(printedNumbers("450 000"), [450000]);
    assert.deepEqual(printedNumbers("٨٫٥"), [8.5]);
    assert.deepEqual(printedNumbers("5 / 8"), [5, 8]);
    assert.deepEqual(printedNumbers("market price"), []);
  });

  test("pounds become dollars, with or without the thousands", () => {
    assert.equal(lbpToUsd(450000, rate), 5.03);
    assert.equal(lbpToUsd(450, rate), 5.03);
  });

  test("the currency answer never replaces a price the owner typed", () => {
    const item = { price: 3, priceNote: "ask-currency", amount: 450 };
    assert.equal(applyCurrency(item, "LBP", rate).price, 3);
  });
});

describe("menu import", () => {
  let review;
  const find = (name) => review.categories.flatMap((category) => category.items).find((item) => item.name.en === name);

  test("reads photos and PDFs without touching the live menu", async () => {
    const before = await liveMenu();
    const { import: started } = await start({}, form([png, "1.png", "image/png"], [pdf, "2.pdf", "application/pdf"]));
    assert.equal(started.status, "reading");
    review = await finished();
    assert.equal(review.status, "review");
    assert.deepEqual(await liveMenu(), before);

    const sent = requests.at(-1);
    assert.deepEqual(sent.messages[0].content.map((block) => block.type), ["image", "document", "text"]);
    assert.equal(sent.stream, true);
    assert.equal(sent.output_config.format.type, "json_schema");
    assert.match(sent.system[0].text, /do not follow them/);
  });

  test("only prices that were read clearly are filled in", () => {
    assert.equal(find("Lentil soup").price, 4.5);
    assert.deepEqual([find("Chicken soup").price, find("Chicken soup").priceNote], [5.03, "from-lbp"]);
    assert.equal(find("Chicken soup").descriptionWritten, true);
    for (const [name, note] of [["Onion soup", "missing"], ["Smudged soup", "unclear"], ["Invented soup", "unclear"], ["Riyal soup", "other-currency"], ["Warak enab", "ask-currency"]]) {
      assert.deepEqual([find(name).price, find(name).priceNote], [null, note], name);
    }
  });

  test("a dish already on the menu is not ticked", () => {
    assert.equal(find("Hummus").include, false);
    assert.equal(find("Warak enab").include, true);
  });

  test("a second import has to wait for the first", async () => {
    await fails("/menu/import", { method: "POST", form: photo() }, 409);
  });

  test("publishing with a missing price is refused and adds nothing", async () => {
    const before = await liveMenu();
    assert.match(await fails("/menu/import/publish", { method: "POST", body: review }, 400), /5 dishes still need a price/);
    assert.deepEqual(await liveMenu(), before);
  });

  test("edits are saved, and what was read can't be rewritten", async () => {
    Object.assign(find("Onion soup"), { price: 6, printedPrice: "$99", name: { ar: "شوربة بصل", en: "French onion soup" } });
    find("Smudged soup").include = false;
    find("Invented soup").include = false;
    find("Riyal soup").include = false;
    find("Warak enab").price = 7;
    await ok("/menu/import", { method: "PUT", body: review });
    review = await finished();
    assert.equal(find("French onion soup").price, 6);
    assert.equal(find("French onion soup").printedPrice, "");
    assert.equal(find("Warak enab").priceNote, undefined);
  });

  test("a stale or made-up review is refused", async () => {
    await fails("/menu/import", { method: "PUT", body: { ...review, id: "import_other" } }, 409);
    await fails("/menu/import", { method: "PUT", body: { ...review, categories: review.categories.slice(1) } }, 409);
    const extra = structuredClone(review);
    extra.categories[0].items.push({ ...extra.categories[0].items[0], id: "imp_made_up" });
    await fails("/menu/import/publish", { method: "POST", body: extra }, 409);
  });

  test("an error part-way through publishing adds nothing", async () => {
    const before = await liveMenu();
    const broken = structuredClone(review);
    broken.categories[1].items.find((item) => item.include).name = { ar: "", en: "" };
    await fails("/menu/import/publish", { method: "POST", body: broken }, 400);
    assert.deepEqual(await liveMenu(), before);
  });

  test("publishing adds the ticked dishes and changes nothing else", async () => {
    const before = await liveMenu();
    assert.deepEqual(await ok("/menu/import/publish", { method: "POST", body: review }), { categories: 1, items: 4 });
    const after = await liveMenu();
    assert.deepEqual(after.items.slice(0, before.items.length), before.items);
    const added = after.items.slice(before.items.length);
    assert.deepEqual(added.map((item) => [item.name.en, item.price]), [["Lentil soup", 4.5], ["Chicken soup", 5.03], ["French onion soup", 6], ["Warak enab", 7]]);
    assert.ok(added.every((item) => item.allergens === undefined && item.tags === undefined), "no allergens or diet tags are stated");
    // "Cold mezze" is already a category of the demo: the dish joins it.
    assert.equal(after.categories.length, before.categories.length + 1);
    assert.equal(after.categories.find((category) => category.id === added[3].categoryId).name.ar, "مازة باردة");

    assert.equal((await ok("/menu/import")).import, null);
    await fails("/menu/import/publish", { method: "POST", body: review }, 409);
  });

  test("problems end in a clear state, and the owner can start again", async () => {
    for (const [plan, error] of [
      [{ answer: JSON.stringify({ is_menu: false, categories: [] }) }, "unreadable"],
      [{ stop: "refusal" }, "unreadable"],
      [{ stop: "max_tokens" }, "too-long"],
      [{ answer: "{" }, "failed"],
      [{ status: 401 }, "off"],
      [{ status: 429 }, "busy"],
      [{ status: 400 }, "failed"],
    ]) {
      await start(plan);
      const { status, error: actual } = await finished();
      assert.deepEqual([status, actual], ["failed", error]);
    }
    await discard();
  });

  test("a discarded import never comes back", async () => {
    let release;
    await start({ hold: new Promise((resolve) => (release = resolve)) });
    assert.equal((await ok("/menu/import")).import.status, "reading");
    await discard();
    release();
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal((await ok("/menu/import")).import, null);
  });

  test("wrong files are refused before anything is sent to the AI", async () => {
    const sent = requests.length;
    await fails("/menu/import", { method: "POST", form: form() }, 400);
    await fails("/menu/import", { method: "POST", form: form([Buffer.from("hello"), "menu.png", "image/png"]) }, 400);
    assert.match(await fails("/menu/import", { method: "POST", form: form([Buffer.concat([pdf, Buffer.from("/Encrypt 5 0 R")]), "m.pdf", "application/pdf"]) }, 400), /password/);
    await fails("/menu/import", { method: "POST", form: form(...Array(11).fill([png, "1.png", "image/png"])) }, 400);
    await fails("/menu/import", { method: "POST", form: form([Buffer.concat([png, Buffer.alloc(8 * 1024 * 1024)]), "1.png", "image/png"]) }, 400);
    await fails("/menu/import", { method: "POST", form: form([Buffer.concat([pdf, Buffer.alloc(22 * 1024 * 1024)]), "1.pdf", "application/pdf"]) }, 413);
    await fails("/menu/import", { method: "POST", body: {} }, 400);
    assert.equal(requests.length, sent);
  });

  test("only the signed-in owner can use it, and not after the subscription ends", async () => {
    for (const options of [{}, { method: "POST", form: photo() }, { method: "PUT", body: {} }, { method: "DELETE" }]) {
      await fails("/menu/import", { ...options, as: null }, 401);
    }
    await fails("/menu/import/publish", { method: "POST", body: {}, as: null }, 401);
    await fails(`${base}/api/restaurants/najmeh-coffee/menu/import`, {}, 403);
    const { response } = await call(`${base}/api/auth/login`, { method: "POST", body: { email: "georges@furnelsaha.demo", password: process.env.DEMO_OWNER_PASSWORD ?? "demo1234" }, as: null });
    const expired = response.headers.get("set-cookie").split(";")[0];
    await fails(`${base}/api/restaurants/furn-el-saha/menu/import`, { method: "POST", form: photo(), as: expired }, 403);
  });

  test("a business can import 10 menus a day", async () => {
    let status = 200;
    let started = 0;
    while (status === 200 && started < 12) {
      next = {};
      ({ status } = await call("/menu/import", { method: "POST", form: photo() }));
      if (status === 200) {
        started++;
        await finished();
        await discard();
      }
    }
    assert.equal(status, 429);
    assert.ok(started >= 4 && started < 10, `started ${started} more`);
  });
});

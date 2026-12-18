/**
 * The Soubra's (Saida) demo: its own menu link, its real menu with sizes, a guest order at an empty table
 * and the owner's sign-in. Uses table 9 of Soubra's.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { base, call, demoPassword, signIn } from "./helpers.mjs";

const soubras = `${base}/api/restaurants/soubras`;

describe("Soubra's demo", () => {
  test("has its own menu link next to Beit Beirut", async () => {
    const page = await fetch(`${base}/soubras`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Soubra/);
    assert.equal((await fetch(`${base}/beit-beirut`)).status, 200);
  });

  test("serves its real menu with categories, Arabic names and photos", async () => {
    const { status, data } = await call(soubras, { as: null });
    assert.equal(status, 200);
    const entity = data.entity ?? data;
    assert.equal(entity.name.en, "Soubra's");
    assert.ok(entity.categories.length >= 12);
    assert.ok(entity.items.length >= 70);
    const shawarma = entity.items.find((item) => item.id === "chicken-shawarma");
    assert.equal(shawarma.name.ar, "شاورما دجاج");
    assert.deepEqual(shawarma.modifierGroups[0].options.map((option) => option.priceDelta), [0, 2, 3]);
    for (const item of entity.items) {
      assert.ok(entity.categories.some((category) => category.id === item.categoryId), item.id);
      assert.ok(item.name.ar && item.name.en, item.id);
    }
  });

  test("photos from the menu site are served by the app, since that site blocks them elsewhere", async () => {
    const { data } = await call(soubras, { as: null });
    const entity = data.entity ?? data;
    const urls = [
      entity.brand?.logo,
      ...entity.categories.map((category) => category.banner),
      ...entity.items.map((item) => item.photo?.url),
    ].filter(Boolean);
    assert.ok(!urls.some((url) => url.includes("gravitymenu")), "no photo loads from the menu site");
    const local = [...new Set(urls.filter((url) => url.startsWith("/images/soubras/")))];
    assert.equal(local.length, 5);
    for (const url of local) {
      const response = await fetch(`${base}${url}`);
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get("content-type") ?? "", /image\/jpeg/, url);
    }
  });

  test("five dishes have a real 3D scan for the table view, each with its credit", async () => {
    const { data } = await call(soubras, { as: null });
    const entity = data.entity ?? data;
    const withModel = entity.items.filter((item) => item.model3d);
    assert.deepEqual(
      withModel.map((item) => item.id).sort(),
      ["chicken-shawarma", "classic-fried-chicken", "franchise", "honey-bunny", "soubras-classic"],
    );
    for (const item of withModel) {
      assert.equal(item.model3d.credit?.license, "CC BY 4.0", item.id);
      assert.match(item.model3d.credit.source, /^https:\/\/sketchfab\.com\/3d-models\//, item.id);
      assert.ok(item.model3d.credit.author, item.id);
      const response = await fetch(`${base}${item.model3d.glb}`);
      assert.equal(response.status, 200, item.model3d.glb);
      const bytes = new Uint8Array(await response.arrayBuffer());
      assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), "glTF", item.model3d.glb);
    }
  });

  test("its opening screen has the logo, eight cut-out dishes around it and the Franchise as the speciality", async () => {
    const { data } = await call(soubras, { as: null });
    const entity = data.entity ?? data;
    assert.equal(entity.brand.logo, "/images/soubras/logo.jpg");
    const { itemIds, signatureId } = entity.brand.showcase;
    assert.equal(itemIds.length, 8);
    assert.equal(signatureId, "franchise");
    const franchise = entity.items.find((item) => item.id === "franchise");
    assert.ok(franchise.model3d, "the speciality turns in 3D");
    for (const id of [...itemIds, signatureId]) {
      const item = entity.items.find((candidate) => candidate.id === id);
      assert.ok(item?.available, id);
      assert.match(item.cutout ?? "", /^\/images\/soubras\/cutouts\/[\w-]+\.png$/, id);
      const response = await fetch(`${base}${item.cutout}`);
      assert.equal(response.status, 200, item.cutout);
      assert.match(response.headers.get("content-type") ?? "", /image\/png/, item.cutout);
    }
  });

  test("a guest orders a large shawarma at an empty table", async () => {
    const result = await call(`${soubras}/tables/9/orders`, {
      method: "POST",
      as: null,
      body: { lines: [{ itemId: "chicken-shawarma", quantity: 2, optionIds: ["large"] }, { itemId: "soft-drinks", quantity: 2, optionIds: ["pepsi"] }] },
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
    const placed = result.data.order ?? result.data;
    assert.equal(placed.total, 2 * 7 + 2 * 1.5);
  });

  test("the Soubra's owner can sign in", async () => {
    const cookie = await signIn("/api/auth/login", { email: "owner@soubras.demo", password: demoPassword });
    const { status } = await call(`${soubras}/dashboard`, { as: cookie });
    assert.equal(status, 200);
  });
});

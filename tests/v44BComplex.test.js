// v44: Vitamin B Complex (Nature's Supreme etiketi) — katalog, eski adla kayıtlı planın kabulü, yazıyla giriş ve plan özetindeki açılım.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog, SUPP_LABELS, SUPP_RENAMED, SUPP_UNIT_MAP, SUPP_GROUPS } from "../src/utils/planCatalog.js";
import { validatePlanData } from "../src/utils/planData.js";

const NAME = "Vitamin B Complex";
const LABEL = [["Vitamin B1 (Tiamin)", 100, "mg"], ["Vitamin B2 (Riboflavin)", 100, "mg"], ["Vitamin B3 (Niasin)", 100, "mg"], ["Kolin (B4)", 50, "mg"],
  ["Vitamin B5 (Pantotenik asit)", 100, "mg"], ["Vitamin B6", 10, "mg"], ["Vitamin B7 (Biotin)", 100, "mcg"], ["İnositol (B8)", 50, "mg"],
  ["Vitamin B9 (Folat)", 100, "mcg"], ["Vitamin B12", 100, "mcg"]];

test("katalog: Vitamin B Complex vitamin grubunda, kapsül / tablet birimiyle ve etiket içeriğiyle", () => {
  const g = SUPP_GROUPS.find((x) => x.key === "vitamin");
  assert.ok(g.items.includes(NAME) && !g.items.includes("B Kompleks"));
  assert.deepEqual(SUPP_UNIT_MAP[NAME], ["kapsül", "tablet"]);
  assert.deepEqual(SUPP_LABELS[NAME].items.map((x) => x.slice(0, 3)), LABEL, "Nature's Supreme ürün sayfasındaki 1 kapsül içeriği");
  assert.match(SUPP_LABELS[NAME].src, /Nature's Supreme Vitamin B Complex/);
  assert.ok(catalog().suppLabels[NAME], "istemciye giden katalogda içerik var");
  // içerikteki tekil vitamin adları katalogdaki adlarla aynı olmalı (özet satırında toplanabilmesi için)
  const all = new Set(SUPP_GROUPS.flatMap((x) => x.items));
  for (const [n] of LABEL) if (!/^(Kolin|İnositol)/.test(n)) assert.ok(all.has(n), n);
});

test("eski adla (B Kompleks) gelen kalem yeni ada çevrilerek kabul edilir", () => {
  assert.equal(SUPP_RENAMED["B Kompleks"], NAME);
  const v = validatePlanData("supplement", { items: [{ group: "vitamin", name: "B Kompleks", amount: 1, unit: "kapsül", times: 1, when: ["morning"] }] });
  assert.equal(v.error, undefined, v.error);
  assert.equal(v.data.items[0].name, NAME);
  const bad = validatePlanData("supplement", { items: [{ group: "vitamin", name: NAME, amount: 1, unit: "g", times: 1, when: ["morning"] }] });
  assert.match(bad.error, /kapsül \/ tablet/);
});

test("yazıyla giriş: “sabah 1 kapsül b complex”", () => {
  const box = { module: { exports: {} } };
  vm.runInNewContext(readFileSync(new URL("../site/assets/avf-planparse.js", import.meta.url), "utf8"), box);
  const r = JSON.parse(JSON.stringify(box.module.exports.supplement("sabah 1 kapsül b complex\nakşam 1 kapsül vitamin b complex", catalog())));
  assert.deepEqual(r.errors, []);
  const it = r.data.items.find((x) => x.name === NAME);
  assert.ok(it, JSON.stringify(r.data.items));
  assert.equal(it.unit, "kapsül");
});

test("migrate-v38: kayıtlı planlardaki eski ad yeni ada çevrilir", () => {
  const sql = readFileSync(new URL("../src/db/migrate-v38.sql", import.meta.url), "utf8");
  assert.match(sql, /'B Kompleks'/); assert.match(sql, /"Vitamin B Complex"/); assert.match(sql, /kind = 'supplement'/);
});

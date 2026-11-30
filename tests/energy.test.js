// v31: günlük enerji tahmini (Mifflin–St Jeor) ve plandaki günlük hedefin doğrulanması.
import test from "node:test";
import assert from "node:assert/strict";
import { estimateEnergy, ageOf } from "../src/utils/energy.js";
import { validatePlanData } from "../src/utils/planData.js";
const cleanPlanData = (k, d) => { const r = validatePlanData(k, d); if (r.error) throw new Error(r.error); return r.data; };

const NOW = new Date("2026-11-30T12:00:00Z");

test("bazal metabolizma Mifflin–St Jeor ile hesaplanır, hedefe göre düzeltilir", () => {
  const e = estimateEnergy({ weight_kg: 80, height_cm: 180, birth_date: "1995-06-01", gender: "male", steps_range: "6000-8000", training_days: 4, goal: "Yağ Yakımı" }, NOW);
  assert.equal(e.bmr, 1775);                       // 10·80 + 6,25·180 − 5·31 + 5
  assert.equal(e.pal, 1.57);                       // 1,45 + 4 × 0,03
  assert.equal(e.kcal, 2230);                      // tdee × 0,8, 10'a yuvarlı
  assert.ok(Math.abs(e.p * 4 + e.c * 4 + e.f * 9 - e.kcal) <= 20);
  assert.deepEqual(e.missing, []);
});

test("kadın formülü, eksik beyanlar işaretlenir; boy/kilo/yaş yoksa tahmin yapılmaz", () => {
  const e = estimateEnergy({ weight_kg: 60, height_cm: 165, birth_year: 2000, gender: "female" }, NOW);
  assert.equal(e.bmr, Math.round(600 + 1031.25 - 130 - 161));
  assert.deepEqual(e.missing.sort(), ["goal", "steps", "training_days"]);
  assert.equal(estimateEnergy({ weight_kg: 60, height_cm: 165 }, NOW), null);
  assert.equal(estimateEnergy(null), null);
  assert.equal(ageOf({ birth_date: "2000-12-01" }, NOW), 25);   // doğum günü henüz gelmedi
});

const meals = [{ items: [{ food: "chicken_breast", qty: 200 }] }, { items: [{ food: "egg_whole_m", qty: 2 }] }];
test("plandaki günlük hedef: tutarlı değerler saklanır, makrolarla uyuşmayan hedef reddedilir", () => {
  const ok = cleanPlanData("nutrition", { meals, target: { kcal: 2230, p: 175, c: 235, f: 65 } });
  assert.deepEqual(ok.target, { kcal: 2230, p: 175, c: 235, f: 65 });
  assert.equal(cleanPlanData("nutrition", { meals }).target, undefined);
  assert.throws(() => cleanPlanData("nutrition", { meals, target: { kcal: 3000, p: 100, c: 100, f: 50 } }), /uyuşmuyor/);
  assert.throws(() => cleanPlanData("nutrition", { meals, target: { kcal: 500, p: 50, c: 50, f: 10 } }), /800–6000/);
});

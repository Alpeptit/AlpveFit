// v25 — yazıyla plan girişi: serbest metin → katalog kalemleri. Her çıktı sunucu doğrulamasından (validatePlanData) da geçirilir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { catalog, FOODS, FIXED_NOTE } from "../src/utils/planCatalog.js";
import { validatePlanData, planDataHasContent } from "../src/utils/planData.js";
const box = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL("../site/assets/avf-planparse.js", import.meta.url), "utf8"), box);
// vm bağlamındaki nesneler farklı prototiptedir; karşılaştırma için düz JSON'a çevrilir
const RAW = box.module.exports, CAT = catalog();
const J = (x) => JSON.parse(JSON.stringify(x));
const P = { nutrition: (t, c) => J(RAW.nutrition(t, c)), training: (t, c) => J(RAW.training(t, c)), supplement: (t, c) => J(RAW.supplement(t, c)), kinds: J(RAW.kinds), pharmacology: RAW.pharmacology };
const ok = (kind, r) => { const v = validatePlanData(kind, r.data); assert.equal(v.error, undefined, v.error); assert.ok(planDataHasContent(kind, v.data)); return v.data; };

const USER_EXAMPLE = `Sabah Kahvaltısı
5 yumurta beyazı m
1 yumurta bütün m
75 gram yulaf ezmesi
50 gram yaban mersini
5 gram bal

Öğün 1
50 gram basmati pirinç
200 gram tavuk göğsü
10 gram zeytinyağı

Öğün 2
50 gram basmati pirinç
200 gram tavuk göğsü
10 gram zeytinyağı
100 gram brokoli

Son Öğün
50 gram basmati pirinç
200 gram tavuk göğsü
10 gram zeytinyağı
50 gram kabak`;

test("beslenme: kullanıcının örnek programı birebir — 4 öğün, 16 kalem, hata/uyarı yok", () => {
  const r = P.nutrition(USER_EXAMPLE, CAT);
  assert.deepEqual(r.errors, []); assert.deepEqual(r.warnings, []); assert.equal(r.count, 16);
  const d = ok("nutrition", r);
  assert.equal(d.meals.length, 4);
  assert.deepEqual(d.meals[0].items.map((x) => [x.food, x.qty]), [["egg_white_m", 5], ["egg_whole_m", 1], ["oats", 75], ["blueberry", 50], ["honey", 5]]);
  assert.deepEqual(d.meals[2].items.map((x) => x.food), ["rice_basmati", "chicken_breast", "olive_oil", "broccoli"]);
  assert.deepEqual(d.meals[3].items.at(-1), { food: "zucchini", qty: 50, note: "" });
});

test("beslenme: yazım biçimleri — birim önde/sonda, kg, gr, g bitişik, L yumurta, x adet, iki nokta", () => {
  const r = P.nutrition(`Kahvaltı:
yulaf ezmesi 80 g
200g tavuk göğsü
0,25 kg somon
yumurta beyazı (L) x4
3 yumurta L
fıstık ezmesi: 15 gr
badem ezmesi 10 gram
150 g sakız kabağı
tere 20 g
Son Öğün
100 g muz`, CAT);
  assert.deepEqual(r.errors, []);
  const d = ok("nutrition", r);
  assert.deepEqual(d.meals[0].items.map((x) => [x.food, x.qty]), [["oats", 80], ["chicken_breast", 200], ["salmon", 250], ["egg_white_l", 4], ["egg_whole_l", 3], ["peanut_butter", 15], ["almond_butter", 10], ["zucchini", 150], ["watercress", 20]]);
});

test("beslenme: varsayılanlar uyarıyla — boy yazılmayan yumurta M, tür yazılmayan pirinç/ekmek/elma, birimsiz gram, mL yağ", () => {
  const r = P.nutrition(`2 yumurta
60 g pirinç
40 g ekmek
1 elma 150
100 brokoli
10 ml zeytinyağı
Son Öğün
100 g muz`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [4], "“1 elma 150” anlaşılamaz (iki sayı)");
  const msgs = r.warnings.map((w) => w.msg).join(" | ");
  for (const k of ["Yumurta boyu yazılmadı", "Pirinç türü yazılmadı", "Ekmek türü yazılmadı", "Birim yazılmadı", "mL, grama çevrildi (9.2 g)"]) assert.ok(msgs.includes(k), k);
  const d = ok("nutrition", r);
  assert.deepEqual(d.meals[0].items.map((x) => [x.food, x.qty]), [["egg_whole_m", 2], ["rice_basmati", 60], ["ww_bread", 40], ["broccoli", 100], ["olive_oil", 9.2]]);
});

test("beslenme: hatalar satır numarasıyla, hiçbiri sessizce atılmaz", () => {
  const r = P.nutrition(`Sabah Kahvaltısı
100 g amarant
5 g yumurta beyazı m
2 adet tavuk göğsü
3000 g yulaf
40 yumurta beyazı m
maydanoz
abc`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3, 4, 5, 6, 7]);
  assert.match(r.errors[0].msg, /listede bulunamadı: “amarant”/);
  assert.match(r.errors[1].msg, /adet ile yazılır/); assert.match(r.errors[2].msg, /gram ile yazılır/);
  assert.match(r.errors[3].msg, /1–2000 g/); assert.match(r.errors[4].msg, /1–30/); assert.match(r.errors[5].msg, /Miktar yazılmadı/);
  assert.equal(r.count, 0);
});

test("beslenme: günlere göre program (Pazartesi / Salı …) ve notlar", () => {
  const r = P.nutrition(`Not: Hafta boyunca su 4 L
Pazartesi
Sabah Kahvaltısı
75 g yulaf
Not: Kahveyi şekersiz için
Öğün 1
200 g tavuk göğsü
Salı:
Kahvaltı
4 yumurta bütün m
Antrenman sonrası
1 muz 120 g`, CAT);
  assert.ok(r.errors.some((e) => e.line === 12), JSON.stringify(r.errors));   // “1 muz 120 g” iki sayı (o gün tek öğün kalınca ayrıca uyarılır)
  const r2 = P.nutrition(`Not: Hafta boyunca su 4 L
Pazartesi
Sabah Kahvaltısı
75 g yulaf
Not: Kahveyi şekersiz için
Öğün 1
200 g tavuk göğsü
Salı:
Kahvaltı
4 yumurta bütün m
Antrenman sonrası
120 g muz`, CAT);
  assert.deepEqual(r2.errors, []);
  const d = ok("nutrition", r2);
  assert.deepEqual(d.days.map((x) => x.title), ["Pazartesi", "Salı"]);
  assert.equal(d.note, "Hafta boyunca su 4 L");
  assert.equal(d.days[0].meals[0].note, "Kahveyi şekersiz için");
  assert.equal(d.days[1].meals[1].note, "Antrenman sonrası", "standart olmayan öğün adı öğün notu olarak korunur");
  assert.deepEqual(d.days[1].meals[1].items, [{ food: "banana", qty: 120, note: "" }]);
});

test("beslenme: sınırlar — 8'den fazla öğün, 7'den fazla gün hata verir", () => {
  const many = Array.from({ length: 9 }, (_, i) => `Öğün ${i + 1}\n100 g yulaf`).join("\n");
  assert.ok(P.nutrition(many, CAT).errors.some((e) => /En fazla 8 öğün/.test(e.msg)));
  const days = ["1. Gün", "2. Gün", "3. Gün", "4. Gün", "5. Gün", "6. Gün", "7. Gün", "8. Gün"].map((d) => d + "\nSabah\n100 g yulaf\nSon öğün\n100 g muz").join("\n");
  assert.ok(P.nutrition(days, CAT).errors.some((e) => /En fazla 7 gün/.test(e.msg)));
});

test("v36: sebzeler makroya eklenir; yeşillik ve serbest sebzeler (tere, roka, maydanoz, dereotu, marul, salatalık, biber, limon) yalnız lif", () => {
  const veg = FOODS.filter((f) => f.group === "veg"), herb = FOODS.filter((f) => f.group === "herb");
  assert.ok(veg.length >= 15 && herb.length >= 10);
  for (const k of ["artichoke", "asparagus", "broccoli", "cauliflower", "zucchini", "pumpkin", "tomato", "carrot", "eggplant", "onion"]) assert.ok(veg.some((f) => f.key === k), k);
  for (const k of ["watercress", "arugula", "parsley", "dill", "lettuce", "cucumber", "green_pepper", "bell_green", "bell_red", "red_pepper", "lemon"]) assert.ok(herb.some((f) => f.key === k), k);
  for (const f of veg) { assert.ok(f.kcal > 0 && !f.fiberOnly, f.key); assert.ok(Math.abs(f.protein * 4 + f.carb * 4 + f.fat * 9 - f.kcal) <= f.kcal * 0.35 + 6, f.key); }
  for (const f of herb) { assert.deepEqual([f.kcal, f.protein, f.carb, f.fat], [0, 0, 0, 0], f.key); assert.ok(f.fiber > 0 && f.fiberOnly); }
  // her besin: makrolardan hesaplanan enerji etiket enerjisiyle tutarlı (Atwater 4/4/9; lif ve su farkı payı)
  for (const f of FOODS.filter((x) => !x.fiberOnly)) assert.ok(Math.abs(f.protein * 4 + f.carb * 4 + f.fat * 9 - f.kcal) <= Math.max(10, f.kcal * 0.22), f.key + " enerji/makro uyumsuz");
  const pb = FOODS.find((f) => f.key === "peanut_butter"), ab = FOODS.find((f) => f.key === "almond_butter");
  assert.equal(pb.group, "fat"); assert.equal(ab.group, "fat"); assert.ok(pb.kcal > 500 && ab.kcal > 500);
  assert.match(FIXED_NOTE, /yağ kesinlikle kullanılmamalıdır/); assert.match(FIXED_NOTE, /çiğ ağırlıktır/);
});
test("v36: yeni besinler yazıyla tanınır (hindi, pirinç patlağı, mısır gevreği, makarna, çiğ kuruyemiş, nar, bal kabağı, biberler, limon)", () => {
  const r = P.nutrition(`Sabah
150 g hindi göğsü
30 g pirinç patlağı
40 g şekersiz mısır gevreği
20 g çiğ badem
15 g çiğ fındık
10 g kaju
10 g çiğ fıstık
100 g nar
Son öğün
80 g tam buğday makarna
80 g makarna
60 g siyah pirinç
200 g bal kabağı
50 g silor salatalık
40 g kırmızı biber
40 g kırmızı dolma biber
40 g yeşil dolma biber
3 g limon (1 çay kaşığı)`, CAT);
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors));
  const keys = r.data.meals.flatMap((m) => m.items.map((i) => i.food));
  assert.deepEqual(keys, ["turkey_breast", "rice_cake", "corn_flakes", "almond_raw", "hazelnut_raw", "cashew_raw", "peanut_raw", "pomegranate", "pasta_ww", "pasta", "rice_black", "pumpkin", "cucumber", "red_pepper", "bell_red", "bell_green", "lemon"]);
  assert.equal(r.data.meals[1].items.at(-1).note, "1 çay kaşığı");
  ok("nutrition", r);
});
test("antrenman: günler, set × tekrar biçimleri, kardiyo, özel hareket, notlar", () => {
  const r = P.training(`Pazartesi — Göğüs / Triceps
Bench Press 4x10
Incline Dumbbell Press 3 x 8-12
4 set 12 tekrar Pec Deck
Rope Pushdown 3x15
Not: son sette tükenişe git
Kablo ile özel göğüs itişi 3x12
Salı: Bacak
Back Squat 5x5
Leg Extension 3x12
Koşu bandı (eğimli yürüyüş) 20 dk`, CAT);
  assert.deepEqual(r.errors, []);
  const d = ok("training", r);
  assert.deepEqual(d.days.map((x) => x.title), ["Pazartesi", "Salı"], "v29: gün başlığı gün adına çevrilir");
  const mon = d.days[0];
  assert.deepEqual(mon.exercises.map((e) => [e.group, e.name, e.sets, e.reps]).slice(0, 4), [["chest", "Bench Press", 4, "10"], ["chest", "Incline Dumbbell Press", 3, "8-12"], ["chest", "Pec Deck (Butterfly)", 4, "12"], ["triceps", "Rope Pushdown", 3, "15"]]);
  assert.equal(mon.exercises[3].note, "son sette tükenişe git");
  assert.equal(mon.exercises[4].custom, true);
  assert.ok(r.warnings.some((w) => /özel hareket/.test(w.msg)));
  const tue = d.days[1];
  assert.deepEqual(tue.groups.sort(), ["cardio", "legs"]);
  assert.equal(tue.exercises[1].reps, "12");
  assert.deepEqual(tue.exercises[2], { group: "cardio", name: "Koşu bandı (eğimli yürüyüş)", custom: false, minutes: 20, note: "" });
});

test("antrenman: hatalar — set/tekrar yok, grubu belirsiz bilinmeyen hareket, 20 setten fazla", () => {
  const r = P.training(`1. Gün
Bench Press
Garip Hareket 3x10
Bench Press 25x10`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3, 4]);
});

test("supplement: “sabah 1000 mg omega 3” ve benzerleri; aynı kalem birleşir", () => {
  const r = P.supplement(`Supplement programı:
sabah 1000 mg omega 3
akşam 1000 mg omega 3
antrenman sonrası 1 ölçek whey
5 g kreatin günde 1 sabah
yatmadan önce 400 mg magnezyum
sabah aç karnına 2000 IU d3
c vitamini 1000 mg günde 2 kez sabah ve akşam
zma 3 kapsül yatmadan önce`, CAT);
  assert.deepEqual(r.errors, []);
  const d = ok("supplement", r);
  const by = Object.fromEntries(d.items.map((x) => [x.name, x]));
  assert.deepEqual([by["Omega-3 (Balık Yağı)"].amount, by["Omega-3 (Balık Yağı)"].unit, by["Omega-3 (Balık Yağı)"].times, by["Omega-3 (Balık Yağı)"].when.sort()], [1000, "mg", 2, ["evening", "morning"]]);
  assert.deepEqual([by["Whey Protein"].amount, by["Whey Protein"].unit, by["Whey Protein"].when], [1, "ölçek", ["post"]]);
  assert.deepEqual([by["Kreatin Monohidrat"].amount, by["Kreatin Monohidrat"].unit, by["Kreatin Monohidrat"].times], [5, "g", 1]);
  assert.equal(by["Magnezyum (Sitrat / Bisglisinat)"].amount, 400);
  assert.deepEqual([by["Vitamin D3"].unit, by["Vitamin D3"].state], ["IU", "fasted"]);
  assert.equal(by["Vitamin C"].times, 2);
  assert.deepEqual([by["ZMA"].amount, by["ZMA"].unit, by["ZMA"].when], [3, "kapsül", ["night"]]);
});

test("supplement: tanınmayan kalem ve geçersiz sıklık hata verir", () => {
  const r = P.supplement(`sabah 5 g bilinmeyenmadde
kreatin 5 g günde 9 kez sabah`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [1, 2]);
});

test("farmakoloji ve değerli notlar yazıyla çözümlenmez (yalnız manuel)", () => {
  assert.deepEqual(P.kinds, ["nutrition", "training", "supplement"]);
  assert.equal(P.pharmacology, undefined);
});

test("sunucu: günlere bölünmüş beslenme doğrulanır; eski tek günlük biçim aynen geçerli", () => {
  const two = validatePlanData("nutrition", { days: [{ title: "Pazartesi", meals: [{ items: [{ food: "oats", qty: 80 }] }, { items: [{ food: "banana", qty: 100 }] }] }, { title: "Salı", meals: [{ items: [{ food: "broccoli", qty: 200 }] }, { items: [{ food: "oats", qty: 50 }] }] }] });
  assert.equal(two.error, undefined); assert.equal(two.data.days.length, 2);
  assert.equal(validatePlanData("nutrition", { meals: [{ items: [{ food: "oats", qty: 80 }] }, { items: [{ food: "banana", qty: 80 }] }] }).error, undefined);
  assert.match(validatePlanData("nutrition", { meals: [{ items: [{ food: "oats", qty: 80 }] }] }).error, /En az 2 öğün/);
  assert.match(validatePlanData("nutrition", { days: [] }).error, /En az bir gün/);
  assert.match(validatePlanData("nutrition", { days: Array.from({ length: 8 }, () => ({ meals: [] })) }).error, /En fazla 7/);
  assert.equal(planDataHasContent("nutrition", { days: [{ meals: [] }] }), false);
});

// ------------------------------------------------------------------ v29
test("v29 beslenme: haşlanmış ağırlık, aynı öğünde birleştirme, başka türün kalemi reddedilir, gün adı", () => {
  const r = P.nutrition(`pazartesi
Sabah Kahvaltısı
80 g yulaf
40 g yulaf
Son Öğün
250 g haşlanmış basmati pirinç
150 g tavuk göğsü çiğ
5 g kreatin
Bench Press 4x10`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [8, 9]);
  assert.match(r.errors[0].msg, /supplement; beslenme planına yazılamaz/); assert.match(r.errors[1].msg, /hareket; beslenme planına yazılamaz/);
  assert.ok(r.warnings.some((w) => /birleştirildi \(120 g\)/.test(w.msg)));
  const d = r.data.days ? r.data.days[0] : r.data;
  assert.equal(r.data.days[0].title, "Pazartesi");
  assert.deepEqual(d.meals[1].items[0], { food: "rice_basmati", qty: 250, note: "", basis: "cooked" });
  assert.ok(r.trace.some((t) => t.kind === "item" && t.key === "rice_basmati" && t.basis === "cooked"));
  const v = validatePlanData("nutrition", r.data); assert.equal(v.error, undefined, v.error);
  assert.match(P.nutrition("Kahvaltı\n100 g haşlanmış muz\nSon Öğün\n100 g muz", CAT).errors[0].msg, /haşlanmış ağırlıkla yazılamaz/);
});
test("v29 antrenman: set en fazla 5, tekrar 3–20, aynı gün aynı hareket bir kez, besin / supplement yazılamaz", () => {
  const r = P.training(`Pazartesi — Göğüs
Bench Press 6x10
Bench Press 4x25
Bench Press 4x2
Bench Press 4x8-12
Bench Press 3x10
200 g tavuk göğsü
sabah 5 g kreatin
Pec Deck 3x12-25`, CAT);
  assert.deepEqual(r.errors.filter((e) => e.line).map((e) => e.line), [2, 3, 4, 6, 7, 8, 9]);
  assert.ok(r.errors.some((e) => !e.line && /en az 3 hareket/.test(e.msg)), "v37: günde en az 3 hareket");
  assert.match(r.errors[0].msg, /1–5/); assert.match(r.errors[1].msg, /3–20/); assert.match(r.errors[3].msg, /zaten yazıldı/);
  assert.match(r.errors[4].msg, /besin; antrenman/); assert.match(r.errors[5].msg, /supplement; antrenman/);
  assert.equal(r.count, 1);
});
test("v29 supplement: ürüne uygun birim, miktar ve zaman zorunlu, aynı zamana iki kez yazılamaz, besin yazılamaz", () => {
  const r = P.supplement(`sabah 2000 mg d3
kreatin 5 g
kreatin sabah
sabah 5 g kreatin
2. öğünle 5 g kreatin
sabah 5 g kreatin
100 g tavuk göğsü
bench press 4x10`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [1, 2, 3, 6, 7, 8]);
  assert.match(r.errors[0].msg, /IU ile yazılır/); assert.match(r.errors[1].msg, /kullanım zamanını/); assert.match(r.errors[2].msg, /miktar ve birim/);
  assert.match(r.errors[3].msg, /aynı zamana iki kez/); assert.match(r.errors[4].msg, /besin; supplement/); assert.match(r.errors[5].msg, /hareket; supplement/);
  // v36: "2. öğünle" → 2. Öğün (tok karnına); açlık / tokluk durumu farklı olduğu için ayrı kalem
  const ks = r.data.items.filter((x) => x.name === "Kreatin Monohidrat");
  assert.deepEqual(ks.map((k) => [k.when.join(), k.state]), [["morning", "any"], ["m2", "fed"]]);
  ok("supplement", r);
});
test("v29 sunucu: boş öğün, sabit öğün sayısı, antrenman günleri dolu, supplement kuralları", () => {
  assert.match(validatePlanData("nutrition", { meals: [{ items: [{ food: "oats", qty: 80 }] }, { items: [] }, { items: [{ food: "banana", qty: 100 }] }] }).error, /2\. Öğün boş/);
  assert.equal(validatePlanData("nutrition", { meals: [{ items: [] }, { items: [] }] }).error, undefined, "tamamen boş taslak kaydedilebilir");
  assert.match(validatePlanData("nutrition", { meals: [{ items: [{ food: "oats", qty: 80 }, { food: "oats", qty: 20 }] }, { items: [{ food: "banana", qty: 100 }] }] }).error, /iki kez yazılamaz/);
  assert.equal(validatePlanData("nutrition", { meals: [{ items: [{ food: "oats", qty: 80 }, { food: "oats", qty: 300, basis: "cooked" }] }, { items: [{ food: "banana", qty: 100 }] }] }).error, undefined, "çiğ ve haşlanmış ayrı kalem olabilir");
  assert.match(validatePlanData("nutrition", { meals: [{ items: [{ food: "banana", qty: 80, basis: "cooked" }] }, { items: [{ food: "banana", qty: 100 }] }] }).error, /haşlanmış/);
  const ex = (o) => Object.assign({ group: "chest", name: "Bench Press", sets: 3, reps: "10" }, o);
  const two = [ex({ name: "Dumbbell Fly" }), ex({ name: "Dumbbell Press" })];   // v37: günde en az 3 hareket
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex({ sets: 6 })].concat(two) }] }).error, /1–5/);
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex({ reps: "25" })].concat(two) }] }).error, /3–20/);
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex({ reps: "MAX" })].concat(two) }] }).error, /3–20/);
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex(), ex()].concat(two) }] }).error, /iki kez/);
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex()].concat(two) }, { title: "Perşembe", exercises: [] }] }).error, /Perşembe: hareket girilmedi/);
  assert.match(validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [ex(), two[0]] }] }).error, /en az 3 hareket/);
  const it = (o) => Object.assign({ group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, when: ["morning"] }, o);
  assert.equal(validatePlanData("supplement", { items: [it(), it({ when: ["post"] })] }).error, undefined, "farklı zamanda ikinci kalem serbest");
  assert.match(validatePlanData("supplement", { items: [it(), it()] }).error, /aynı zamana/);
  assert.equal(validatePlanData("supplement", { items: [it(), it({ days: [0, 2, 4] })] }).error === undefined, false, "aynı zaman + çakışan gün yasak");
  assert.equal(validatePlanData("supplement", { items: [it({ days: [1, 3] }), it({ days: [0, 2, 4] })] }).error, undefined, "farklı günler serbest");
  assert.match(validatePlanData("supplement", { items: [it({ amount: "" })] }).error, /miktar/);
  assert.match(validatePlanData("supplement", { items: [it({ when: [] })] }).error, /kullanım zamanını/);
  assert.match(validatePlanData("supplement", { items: [{ group: "vitamin", name: "Vitamin D3", amount: 2000, unit: "mg", times: 1, when: ["morning"] }] }).error, /IU/);
});
test("v29 katalog: her supplementin birimi tanımlı; lif değerleri; haşlanma verimi", () => {
  const c = catalog();
  for (const g of c.supps) for (const x of g.items) assert.ok(c.suppUnitMap[x] && c.suppUnitMap[x].every((u) => c.suppUnits.includes(u)), x);
  assert.deepEqual(c.suppUnitMap["Vitamin D3"], ["IU"]); assert.ok(c.suppUnitMap["Kreatin Monohidrat"].includes("g"));
  const f = Object.fromEntries(c.foods.map((x) => [x.key, x]));
  assert.ok(f.oats.fiber > 9 && f.avocado.fiber > 6 && f.rice_basmati.cook > 2.5 && f.chicken_breast.cook < 1 && !f.banana.cook);
  for (const x of ["NAC-600 (N-Asetil Sistein)", "TUDCA", "Liv-52", "Saw Palmetto", "Proviron (Mesterolon)"]) assert.ok(c.pharma.find((g) => g.key === "protect").items.includes(x), x);
  assert.ok(c.fixedNotes.length >= 5 && /yağ kesinlikle/.test(c.fixedNotes[0][1]));
});

test("v36 supplement: öğün öğün — Sabah ve Son Öğün sabit, başlık altındaki satırlar o öğüne yazılır, parantez notu", () => {
  const r = P.supplement(`Sabah tok karna:
Vitamin D3 2000 IU
Omega-3 2 kapsül (yemekle birlikte)
2. Öğün: supp yok
3.öğün
Kreatin 5 g
Son öğün aç karna: Magnezyum 400 mg, ZMA 1 kapsül
Antrenman öncesi: Kafein 200 mg
Kreatin 5 g son öğün
8. öğün`, CAT);
  assert.deepEqual(r.errors.map((e) => e.line), [10]); assert.match(r.errors[0].msg, /8\. öğün yok/);
  const by = Object.fromEntries(r.data.items.map((i) => [i.name, i]));
  assert.deepEqual(by["Vitamin D3"].when, ["morning"]); assert.equal(by["Vitamin D3"].state, "fed");
  assert.equal(by["Omega-3 (Balık Yağı)"].note, "yemekle birlikte");
  assert.deepEqual(by["Kreatin Monohidrat"].when, ["m3", "last"]); assert.equal(by["Kreatin Monohidrat"].times, 2);
  assert.deepEqual([by.ZMA.when, by.ZMA.state], [["last"], "fasted"]); assert.deepEqual(by.Kafein.when, ["pre"]);
  ok("supplement", r);
  assert.equal(validatePlanData("supplement", { items: [{ group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["m8"] }] }).error !== undefined, true, "geçersiz öğün yuvası reddedilir");
});
test("v36 parantez notu: besin ve harekette not olur; katalog adındaki parantez (Dips (Göğüs), yumurta L) not sayılmaz", () => {
  const n = P.nutrition(`Sabah
100 gram baldo pirinç ( yağsız haşlayın )
3 yumurta beyazı (L)
Son öğün
200 g tavuk göğsü`, CAT);
  const tc = P.nutrition(`Sabah\n100 g ton balığı (konserve)\nSon öğün\n100 g tavuk göğsü`, CAT);
  assert.equal(tc.data.meals[0].items[0].food, "tuna_can", "parantez besin adının parçasıysa not sayılmaz");
  assert.equal(n.errors.length, 0); assert.equal(n.data.meals[0].items[0].note, "yağsız haşlayın"); assert.equal(n.data.meals[0].items[1].food, "egg_white_l"); assert.equal(n.data.meals[0].items[1].note, "");
  const t = P.training(`Pazartesi Göğüs
Bench Press (yavaş negatif) 4x10
Dips (Göğüs) 3x12
Dumbbell Press 3x12`, CAT);
  assert.equal(t.errors.length, 0); assert.equal(t.data.days[0].exercises[0].note, "yavaş negatif"); assert.equal(t.data.days[0].exercises[1].name, "Dips (Göğüs)"); assert.equal(t.data.days[0].exercises[1].note, "");
});

test("v37 gün grupları: art arda gün başlıkları, aralık (Pazartesi - Cuma), hafta içi / sonu — beslenme, antrenman, supplement", () => {
  const n = P.nutrition(`Pazartesi
Salı
Çarşamba
Perşembe
Cuma

Sabah Kahvaltısı
5 Yumurta Beyazı (M)
60 gram Yulaf Ezmesi
10 gram fıstık ezmesi.
Son Öğün
200 gram Tavuk Göğüs

Cumartesi
Pazar
Sabah Kahvaltısı
30 gram Yulaf Ezmesi
Son Öğün
200 gram Tavuk Göğüs`, CAT);
  assert.equal(n.errors.length, 0, JSON.stringify(n.errors));
  assert.deepEqual(n.data.days.map((d) => d.title), ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]);
  assert.deepEqual(n.data.days.map((d) => d.meals[0].items.find((i) => i.food === "oats").qty), [60, 60, 60, 60, 60, 30, 30]);
  assert.equal(n.data.days[0].meals[0].items[2].food, "peanut_butter", "fıstık ezmesi (sonda nokta) yer fıstığı sayılmaz");
  const r2 = P.nutrition(`Pazartesi - Cuma\nSabah\n60 g yulaf\nSon öğün\n200 g tavuk göğsü\nHafta sonu\nSabah\n30 g yulaf\nSon öğün\n150 g tavuk göğsü`, CAT);
  assert.equal(r2.errors.length, 0); assert.equal(r2.data.days.length, 7);
  const dup = P.nutrition(`Pazartesi\nSabah\n60 g yulaf\nSon öğün\n200 g tavuk göğsü\nPazartesi\nSabah\n30 g yulaf\nSon öğün\n100 g tavuk göğsü`, CAT);
  assert.ok(dup.errors.some((e) => /birden fazla kez/.test(e.msg)));
  const t = P.training(`Pazartesi
Çarşamba — Bacak
Leg Press 4x12
Leg Extension 3x12
Lying Leg Curl 3x12`, CAT);
  assert.equal(t.errors.length, 0, JSON.stringify(t.errors)); assert.deepEqual(t.data.days.map((d) => [d.title, d.exercises.length, d.groups.join()]), [["Pazartesi", 3, "legs"], ["Çarşamba", 3, "legs"]]);
  const s = P.supplement(`Pazartesi - Cuma\nSabah tok karna:\nKreatin 5 g\nCumartesi\nPazar\nSabah:\nKreatin 3 g\nHer gün\nSon öğün: Magnezyum 400 mg`, CAT);
  assert.equal(s.errors.length, 0, JSON.stringify(s.errors));
  assert.deepEqual(s.data.items.map((i) => [i.name, i.amount, i.days.join()]), [["Kreatin Monohidrat", 5, "0,1,2,3,4"], ["Kreatin Monohidrat", 3, "5,6"], ["Magnezyum (Sitrat / Bisglisinat)", 400, ""]]);
  ok("supplement", s); ok("nutrition", n); ok("training", t);
});
test("v37 süper set: aynı satırda + ile; her hareketin kendi set × tekrarı; sunucu ardışık 2–3 hareketi işaretler", () => {
  const t = P.training(`Pazartesi — Göğüs\nBench Press 4x10 + Dumbbell Fly 4x12\nIncline Dumbbell Press 3x10\nDumbbell Press 3x12`, CAT);
  assert.equal(t.errors.length, 0);
  const e = t.data.days[0].exercises;
  assert.deepEqual(e.map((x) => [x.name, x.sets + "x" + x.reps, x.ss || ""]), [["Bench Press", "4x10", "A"], ["Dumbbell Fly", "4x12", "A"], ["Incline Dumbbell Press", "3x10", ""], ["Dumbbell Press", "3x12", ""]]);
  const v = validatePlanData("training", t.data); assert.equal(v.error, undefined); assert.equal(v.data.days[0].exercises[1].ss, "A");
  const lone = validatePlanData("training", { days: [{ title: "Pazartesi", exercises: [{ group: "chest", name: "Bench Press", sets: 3, reps: "10", ss: "B" }, { group: "chest", name: "Dumbbell Press", sets: 3, reps: "10" }, { group: "chest", name: "Dumbbell Fly", sets: 3, reps: "10", ss: "B" }] }] });
  assert.ok(lone.data.days[0].exercises.every((x) => !x.ss), "ardışık olmayan işaret atılır");
});
test("v37 oruç: en fazla 2 öğün (Sahur, İftar); yazıyla 'Sahur' / 'İftar' başlıkları", () => {
  const meals3 = { meals: [{ items: [{ food: "oats", qty: 80 }] }, { items: [{ food: "banana", qty: 100 }] }, { items: [{ food: "chicken_breast", qty: 200 }] }] };
  assert.match(validatePlanData("nutrition", meals3, { fasting: true }).error, /oruç tutuyor: en fazla 2 öğün/);
  assert.equal(validatePlanData("nutrition", meals3).error, undefined);
  const ok2 = validatePlanData("nutrition", { meals: meals3.meals.slice(0, 2) }, { fasting: true }); assert.equal(ok2.data.fast, true);
  const r = P.nutrition(`Sahur\n200 g tavuk göğsü\nİftar\n200 g somon`, CAT);
  assert.equal(r.errors.length, 0); assert.equal(r.data.meals.length, 2); assert.equal(r.data.meals[0].note, "");
  const s = P.supplement(`Sahur: Kreatin 5 g\nİftar tok karna: Whey 1 ölçek`, CAT);
  assert.deepEqual(s.data.items.map((i) => i.when.join()), ["morning", "last"]);
});
test("v37 farmakoloji: haftada 4 / 5, HGH adı, koruyuculardan Omega-3 ve CoQ10 çıktı (eski kayıt kabul)", () => {
  assert.ok(CAT.pharmaFreq.some((f) => f[0] === "w4") && CAT.pharmaFreq.some((f) => f[0] === "w5") && CAT.freqPerWeek.w5 === 5);
  const pep = CAT.pharma.find((g) => g.key === "peptide"), pro = CAT.pharma.find((g) => g.key === "protect");
  assert.ok(pep.items.includes("HGH") && !pep.items.includes("HGH (Somatropin)"));
  assert.ok(!pro.items.includes("Omega-3 (Balık Yağı)") && !pro.items.includes("Koenzim Q10") && pro.items.includes("Ashwagandha"));
  const old = validatePlanData("pharmacology", { items: [{ group: "peptide", name: "HGH (Somatropin)", dose: 2, unit: "IU", freq: "daily", weeks: 8 }, { group: "protect", name: "Omega-3 (Balık Yağı)", freq: "custom" }] });
  assert.equal(old.error, undefined); assert.equal(old.data.items[0].name, "HGH");
});
test("v37 yeni besin: pirinç unu (tatlandırıcılı)", () => {
  const f = FOODS.find((x) => x.key === "rice_flour"); assert.equal(f.kcal, 366); assert.equal(f.group, "carb");
  assert.equal(P.nutrition(`Sabah\n40 g pirinç unu\nSon öğün\n100 g tavuk göğsü`, CAT).data.meals[0].items[0].food, "rice_flour");
});

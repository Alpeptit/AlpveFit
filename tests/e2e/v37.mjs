// v37: "Yazıyla gir"de veri kaybı (aktarılmadan Kaydet, aktarımdan sonra kaybolan metin), gün grupları (Pazartesi … Cuma aynı beslenme),
// fıstık ezmesi, oruç (en fazla 2 öğün: Sahur / İftar), supplement (Fark etmez, öğün adları, aromasız değer, protein beslenmede),
// antrenman (günde en az 3 hareket, süper set), farmakoloji (haftada 4/5, günlük ortalama, HGH), PDF'te aynı günler tek sayfada.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v37.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Grup Yonetici", "gra"), M = await signup("Grup Uye", "grm"), F = await signup("Oruc Uye", "gro");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
for (const p of [M, F]) for (const k of ["nutrition", "training", "supplement", "pharmacology", "notes"]) sql(`INSERT INTO member_access (member_id, kind) VALUES ('${p.id}', '${k}') ON CONFLICT DO NOTHING`);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
async function plan(P, kind, data) {
  const x = await A.c.call("POST", "/admin/plans", { memberId: P.id, kind, title: kind, startsOn: day(0), endsOn: day(56), data });
  return x;
}
const latest = (P, kind) => JSON.parse(sql(`SELECT data::text FROM plans WHERE member_id='${P.id}' AND kind='${kind}' ORDER BY created_at DESC LIMIT 1`) || "null");

// ---- API: oruç
let r = await F.c.call("PUT", "/profile", { fasting: true, healthConsent: true });
chk("profil: oruç tutuyorum kaydedilir", r.status === 200 && r.body.fasting === true, r.body);
const meal = (food, qty) => ({ items: [{ food, qty }] });
r = await plan(F, "nutrition", { meals: [meal("oats", 80), meal("banana", 100), meal("chicken_breast", 200)] });
chk("oruç: 3 öğün reddedilir (en fazla 2 — Sahur ve İftar)", r.status === 400 && /oruç tutuyor: en fazla 2 öğün/.test(r.body.error), r.body);
r = await plan(F, "nutrition", { meals: [meal("oats", 80), meal("chicken_breast", 200)] });
chk("oruç: 2 öğün kabul, plan 'fast' işaretli", r.status === 201 && latest(F, "nutrition").fast === true, r.body);

// ---- API: antrenman en az 3 hareket, süper set
const ex = (name, o) => Object.assign({ group: "chest", name, sets: 3, reps: "10" }, o || {});
r = await plan(M, "training", { days: [{ title: "Pazartesi", groups: ["chest"], exercises: [ex("Bench Press"), ex("Dumbbell Fly")] }] });
chk("antrenman: 2 hareketli gün reddedilir (en az 3)", r.status === 400 && /en az 3 hareket/.test(r.body.error), r.body);
r = await plan(M, "training", { days: [
  { title: "Pazartesi", groups: ["chest"], exercises: [ex("Bench Press", { sets: 4, reps: "8", ss: "A" }), ex("Dumbbell Fly", { reps: "12", ss: "A" }), ex("Incline Dumbbell Press"), ex("Dumbbell Press")] },
  { title: "Çarşamba", groups: ["chest"], exercises: [ex("Bench Press", { sets: 4, reps: "8", ss: "A" }), ex("Dumbbell Fly", { reps: "12", ss: "A" }), ex("Incline Dumbbell Press"), ex("Dumbbell Press")] },
  { title: "Cuma", groups: ["chest"], exercises: [ex("Bench Press"), ex("Dumbbell Fly"), ex("Dumbbell Press")] }] });
chk("antrenman: süper set kaydedilir (iki hareket, farklı tekrar)", r.status === 201 && latest(M, "training").days[0].exercises.filter((e) => e.ss === "A").map((e) => e.reps).join() === "8,12", r.body);

// ---- API: farmakoloji
r = await plan(M, "pharmacology", { items: [{ group: "oral", name: "Oksandrolon (Anavar)", dose: 10, unit: "mg", freq: "w5", weeks: 6, tabMg: 10 }, { group: "peptide", name: "HGH (Somatropin)", dose: 2, unit: "IU", freq: "w4", weeks: 12 }] });
chk("farmakoloji: haftada 5 / 4 kabul, HGH (Somatropin) → HGH", r.status === 201 && latest(M, "pharmacology").items[1].name === "HGH", r.body);
const cat = (await A.c.call("GET", "/admin/plan-catalog")).body;
chk("koruyucularda Omega-3 ve Koenzim Q10 yok; Ashwagandha var", !cat.pharma.find((g) => g.key === "protect").items.some((x) => /Omega|Koenzim/.test(x)) && cat.pharma.find((g) => g.key === "protect").items.includes("Ashwagandha"), null);
chk("pirinç unu (tatlandırıcılı) karbonhidrat listesinde", cat.foods.some((f) => f.key === "rice_flour" && f.group === "carb"), null);

// ---- supplement + beslenme (üye görünümü için)
await plan(M, "supplement", { items: [
  { group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["morning"], days: [], note: "" },
  { group: "protein", name: "Whey Protein", amount: 1, unit: "ölçek", times: 2, state: "fed", when: ["m2", "post"], days: [], note: "" },
  { group: "vitamin", name: "Vitamin D3", amount: 2000, unit: "IU", times: 1, state: "fed", when: ["last"], days: [], note: "" }] });

const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o, init) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
async function openPlans(q, un) {
  await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
  const s = q.locator('input[type="search"]').first(); if (await s.count()) { await s.fill(un); await q.waitForTimeout(900); }
  await q.locator(`tr:has-text("${un}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
  await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1500);
}
async function newPlan(q, kind, title) {
  await q.locator('button:has-text("Yeni plan")').first().click(); await q.waitForTimeout(700);
  await q.locator(".pl-form select").first().selectOption(kind); await q.waitForTimeout(800);
  await q.locator('.pl-form input[placeholder="Plan başlığı"]').fill(title);
}
const WEEK = `Pazartesi
Salı
Çarşamba
Perşembe
Cuma

Sabah Kahvaltısı
5 Yumurta Beyazı (M)
1 Yumurta Bütün (M)
60 gram Yulaf Ezmesi
10 gram fıstık ezmesi.

2. Öğün
35 gram Basmati Pirinç
200 gram Tavuk Göğüs
100 gram Kabak (Sakız Kabağı)

Son Öğün
200 gram Tavuk Göğüs
50 gram Kabak (Sakız Kabağı)

Cumartesi
Pazar
Sabah Kahvaltısı
30 gram Yulaf Ezmesi
5 Yumurta Beyazı (M)

Son Öğün
200 gram Tavuk Göğüs`;

// ================= yönetici: Çözümle'den sonra "Plana aktar" unutulup Kaydet'e basılırsa veri kaybolmaz
const q = await ctxOf(A);
await openPlans(q, uname);
await newPlan(q, "nutrition", "Hafta içi / hafta sonu");
await q.locator(".pl-txt-h").click(); await q.waitForTimeout(300);
await q.locator(".pl-txt textarea").fill(WEEK);
await q.locator('.pl-txt button:has-text("Çözümle")').click(); await q.waitForTimeout(500);
chk("çözümle: 7 gün tanınır, hata yok", /kalem tanındı/.test(await q.locator(".pl-txt-o").innerText()) && (await q.locator(".pl-txt-p .pl-day").count()) === 7, await q.locator(".pl-txt-o").innerText().then((x) => x.slice(0, 200)));
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(1800);
let nd = latest(M, "nutrition");
chk("Plana aktar'a basmadan Kaydet: metin otomatik aktarılıp kaydedilir (veri kaybolmaz)", nd && nd.days && nd.days.length === 7, nd && Object.keys(nd));
chk("Pazartesi–Cuma aynı (60 g yulaf), Cumartesi–Pazar aynı (30 g yulaf)", nd.days.map((d) => d.meals[0].items.find((i) => i.food === "oats").qty).join() === "60,60,60,60,60,30,30", nd.days.map((d) => d.title));
chk("fıstık ezmesi doğru besin (çiğ yer fıstığı değil)", nd.days[0].meals[0].items.some((i) => i.food === "peanut_butter") && !nd.days[0].meals[0].items.some((i) => i.food === "peanut_raw"), nd.days[0].meals[0].items);

// aktarım sonrası metin kutuda kalır; hatalı metinle Kaydet engellenir
await newPlan(q, "nutrition", "Deneme 2");
await q.locator(".pl-txt-h").click(); await q.waitForTimeout(300);
await q.locator(".pl-txt textarea").fill("Sabah\n100 g yulaf\nSon öğün\n200 g tavuk göğsü");
await q.locator('.pl-txt button:has-text("Çözümle")').click(); await q.waitForTimeout(400);
await q.locator('.pl-txt button:has-text("Plana aktar")').click(); await q.waitForTimeout(500);
chk("Plana aktar'dan sonra metin kutuda kalır", /100 g yulaf/.test(await q.locator(".pl-txt textarea").inputValue()) && await q.locator(".pl-txt-b").isVisible(), await q.locator(".pl-txt textarea").inputValue());
await q.locator(".pl-txt textarea").fill("Sabah\n100 g yulaf\nSon öğün\n200 g pizza");
const before = sql(`SELECT count(*) FROM plans WHERE member_id='${M.id}' AND kind='nutrition'`);
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(900);
chk("aktarılmamış hatalı metin varken Kaydet durdurulur ve uyarı verilir", sql(`SELECT count(*) FROM plans WHERE member_id='${M.id}' AND kind='nutrition'`) === before && /plana aktarılmadı/.test(await q.locator(".pl-form").innerText()), null);
await q.locator('.pl-form button:has-text("Vazgeç")').click(); await q.waitForTimeout(500);

// süper set düğmesi (editör)
await newPlan(q, "training", "Süper set denemesi");
await q.locator(".pl-txt-h").click(); await q.waitForTimeout(300);
await q.locator(".pl-txt textarea").fill("Pazartesi — Göğüs\nBench Press 4x10 + Dumbbell Fly 4x12\nIncline Dumbbell Press 3x10\nDumbbell Press 3x12");
await q.locator('.pl-txt button:has-text("Çözümle")').click(); await q.waitForTimeout(400);
chk("yazıyla süper set: önizlemede süper set kutusu", (await q.locator(".pl-txt-p .pl-ss").count()) === 1 && /Süper set/.test(await q.locator(".pl-txt-p .pl-ss").innerText()), null);
await q.locator('.pl-txt button:has-text("Plana aktar")').click(); await q.waitForTimeout(600);
chk("editörde süper set işaretli iki hareket", (await q.locator(".pl-ed .pl-ssrow").count()) === 2, await q.locator(".pl-ed .pl-ssrow").count());
await q.locator(".pl-ed .pl-ssrow .pl-ssb.on").first().click(); await q.waitForTimeout(300);
chk("süper set çözülür", (await q.locator(".pl-ed .pl-ssrow").count()) === 0, null);
await q.locator(".pl-ed .pl-row").nth(2).locator(".pl-ssb").click(); await q.waitForTimeout(300);
chk("editörde 'Süper set' düğmesi sonraki hareketle bağlar", (await q.locator(".pl-ed .pl-ssrow").count()) === 2, null);
await q.locator('.pl-form button:has-text("Vazgeç")').click(); await q.waitForTimeout(400);

// oruç tutan üyenin editörü
const fun = sql(`SELECT username FROM users WHERE id='${F.id}'`);
await openPlans(q, fun);
await newPlan(q, "nutrition", "Ramazan");
chk("oruç: editörde uyarı ve öğünler Sahur / İftar", /oruç tutuyor/.test(await q.locator(".pl-form").innerText()) && /Sahur/.test(await q.locator(".pl-ed").innerText()) && /İftar/.test(await q.locator(".pl-ed").innerText()) && (await q.locator('.pl-ed button:has-text("Öğün ekle")').count()) === 0 && (await q.locator('.pl-tbar button:has-text("Sahur")').count()) === 1, null);

// ================= üye: supplement, beslenme, antrenman, farmakoloji
const u = await ctxOf(M);
await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "4 öğün", startsOn: day(0), endsOn: day(56), data: { meals: [meal("oats", 80), meal("chicken_breast", 200), meal("rice_basmati", 80), meal("salmon", 150)] } });
await u.goto(BASE + "/panel/takviye"); await u.waitForTimeout(1600);
const slotTxt = await u.locator(".sp-slot").evaluateAll((els) => els.map((e) => e.querySelector(".pl-h b").textContent + "|" + (e.querySelector(".sp-num") || {}).textContent));
chk("supplement öğün adları beslenmedekiyle aynı ve numaralı", slotTxt[0] === "Sabah Kahvaltısı|1" && slotTxt[1] === "2. Öğün|2" && slotTxt.some((x) => x === "Son Öğün|S"), slotTxt);
chk("açlık / tokluk belirtilmeyen supplementte 'Fark etmez'", /Fark etmez/.test(await u.locator('.sp-slot[data-slot="morning"]').innerText()), null);
// v38: "Aromasız" yalnız kreatin, glutamin, arjinin, taurin, sitrülin; whey'de yok
chk("kreatinde 'Aromasız' ibaresi var, whey'de yok", (await u.locator('.sp-slot[data-slot="morning"] .sp-aro').count()) === 1 && (await u.locator('.sp-slot[data-slot="m2"] .sp-aro').count()) === 0 && (await u.locator('.sp-slot[data-slot="last"] .sp-aro').count()) === 0 && /aromasız \(sade\) ürün olarak planlanmıştır/.test((await u.locator(".pl-view").allInnerTexts()).join("\n")), null);
chk("protein supplementinde 'beslenmede de görünür, bir kez alın' uyarısı", /bir kez alın/.test(await u.locator('.sp-slot[data-slot="m2"]').innerText()), null);
if (SHOT) await u.locator(".sp-slots").screenshot({ path: SHOT + "/v37-supp.png" });

await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1600);
const ps = u.locator(".pl-list li.pl-psup");
chk("protein supplementi beslenmede 2. öğünde, makrosuyla (1 ölçek = 115 kcal, Scitec) ve uyarıyla", (await u.locator('.pl-fold[data-k]').count() >= 0) && (await ps.count()) >= 1 && /bir porsiyon daha almayın/.test(await ps.first().innerText()) && /115 kcal/.test(await ps.first().innerText()), await ps.count());
chk("antrenman sonrası protein 'öğün dışı' kutusunda", /Öğün dışı protein supplementi/.test((await u.locator(".pl-view").allInnerTexts()).join("\n")), null);
if (SHOT) { await ps.first().scrollIntoViewIfNeeded(); await u.evaluate(() => scrollBy(0, -140)); await u.locator(".pl-fold", { has: ps.first() }).screenshot({ path: SHOT + "/v37-protein.png" }); }

await u.goto(BASE + "/panel/antrenman"); await u.waitForTimeout(1600);
const ss = u.locator(".pl-ss").first();
chk("üye: süper set kutusu, iki hareket kendi tekrarıyla", (await u.locator(".pl-ss").count()) >= 1 && /Süper set/.test(await ss.innerText()) && /4 × 8/.test(await ss.innerText()) && /3 × 12/.test(await ss.innerText()), await ss.innerText().catch(() => ""));
if (SHOT) await ss.screenshot({ path: SHOT + "/v37-superset.png" });

// PDF: aynı günler tek sayfada
const pr = await u.evaluate(() => {
  const d = { days: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"].map((t, i) => ({ title: t, meals: [{ items: [{ food: "oats", qty: i < 5 ? 60 : 30 }] }, { items: [{ food: "chicken_breast", qty: 200 }] }], note: "" })) };
  const el = AVF.planDataView("nutrition", d, { print: true });
  return { pages: el.querySelectorAll(".pr-page").length, heads: Array.from(el.querySelectorAll(".pr-page .pl-dayh")).map((x) => x.textContent), merge: (el.querySelector(".pr-merge") || {}).textContent || "" };
});
chk("PDF: Pazartesi – Cuma tek sayfa, Cumartesi – Pazar ayrı sayfa", pr.pages === 2 && pr.heads.join("|") === "Pazartesi – Cuma|Cumartesi – Pazar" && /birleştirildi/.test(pr.merge), pr);
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1200);

await u.goto(BASE + "/panel/farmakoloji"); await u.waitForTimeout(1500);
const ph = (await u.locator(".ph-item").first().innerText()).toLocaleLowerCase("tr-TR");
chk("farmakoloji: günlük ortalama gösterilir (haftada 5 × 10 mg → 50 mg/hafta, ≈ 7,143 mg/gün)", /günlük ortalama\n7,143 mg/.test(ph) && /haftalık toplam\n50 mg/.test(ph) && /haftada 5 kez/.test(ph), ph.slice(0, 400));
if (SHOT) await u.locator(".ph-item").first().screenshot({ path: SHOT + "/v37-farma.png" });

// oruç tutan üye
const fu = await ctxOf(F);
await fu.goto(BASE + "/panel/beslenme"); await fu.waitForTimeout(1500);
const ft = (await fu.locator(".pl-view").allInnerTexts()).join("\n");
chk("oruç: üye öğünleri Sahur ve İftar olarak görür", /Sahur/.test(ft) && /İftar/.test(ft) && !/Sabah Kahvaltısı/.test(ft), ft.slice(0, 300));
await fu.goto(BASE + "/panel/profil"); await fu.waitForTimeout(1500);
chk("profil: 'Şu anda oruç tutuyor musunuz?' Evet seçili", /Şu anda oruç tutuyor musunuz/.test(await fu.locator("body").innerText()) && (await fu.locator('[role="radiogroup"][aria-label="Şu anda oruç tutuyor musunuz?"] [data-v="yes"][aria-checked="true"]').count()) === 1, null);

chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

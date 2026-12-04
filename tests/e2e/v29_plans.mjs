// v29 (plan oluşturucu, tarayıcı): tarih kuralları, gün adları, en az 2 öğün ve sabit ilk/son öğün, boş öğün uyarısı ve "boş ara öğünleri sil",
// çiğ / haşlanmış ağırlık, açılır öğünler, üyenin beyanına göre öğün ve antrenman günü sayısı, set ≤ 5 ve tekrar 3–20, aynı hareket bir kez,
// İzle (hareket gösterimi), supplement birimi / zaman zorunluluğu, yazıyla girişte sabit ifadeler + öneri + satır tanıma, üye panelinde açılır öğünler.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v29_plans.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Editor Yonetici", "eda"), M = await signup("Editor Uye", "edm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
for (const k of ["nutrition", "training", "supplement", "notes"]) sql(`INSERT INTO member_access (member_id, kind) VALUES ('${M.id}', '${k}') ON CONFLICT DO NOTHING`);
let r = await M.c.call("PUT", "/profile", { mealsPerDay: 4, trainingDays: 4, healthConsent: true });
chk("üye beyanı: 4 öğün, haftada 4 gün", r.status === 200, r);
r = await M.c.call("PUT", "/profile", { mealsPerDay: 1, healthConsent: true }); chk("üye en az 2 öğün seçebilir (1 reddedilir)", r.status === 400, r.status);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);

const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
await q.locator('input[type="search"]').first().fill(uname); await q.waitForTimeout(900);
await q.locator(`tr:has-text("${uname}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1500);
async function newPlan(kind, title) {
  await q.locator('button:has-text("Yeni plan")').first().click(); await q.waitForTimeout(700);
  await q.locator(".pl-form select").first().selectOption(kind); await q.waitForTimeout(900);
  await q.locator('.pl-form input[placeholder="Plan başlığı"]').fill(title);
}
const n = (sel) => q.locator(sel).count();

// ---- tarih kuralları
await newPlan("nutrition", "Kurallı beslenme");
const sIn = q.locator('.pl-form input[aria-label="Başlangıç"]'), eIn = q.locator('.pl-form input[aria-label="Bitiş"]');
const tdy = await q.evaluate(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); });
chk("tarih: bitiş, başlangıç seçilene kadar kapalı; başlangıç en erken bugün", await eIn.isDisabled() && (await sIn.getAttribute("min")) === tdy, null);
const plus = (d) => q.evaluate((k) => { const x = new Date(); x.setDate(x.getDate() + k); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); }, d);
await sIn.fill(await plus(5)); await sIn.dispatchEvent("change"); await q.waitForTimeout(150);
chk("tarih: başlangıç seçilince bitiş açılır ve en erken başlangıç", !(await eIn.isDisabled()) && (await eIn.getAttribute("min")) === await plus(5), null);
await eIn.fill(await plus(30));
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "notes", title: "Geçmiş", startsOn: "2020-01-01" }); chk("sunucu: geçmiş başlangıçlı yeni plan reddedilir", r.status === 400, r.body);
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "notes", title: "Ters", startsOn: await plus(9), endsOn: await plus(3) }); chk("sunucu: bitiş başlangıçtan önce olamaz", r.status === 400, r.body);

// ---- beslenme: üyenin beyanı (4 öğün), sabit ilk/son öğün, boş öğün
chk("beslenme: üye beyanı gösterilir ve 4 öğünle başlar", /günde 4 öğün/.test(await q.locator(".pl-prof").innerText()) && (await n(".pl-ed .pl-card[data-meal]")) === 4, await n(".pl-ed .pl-card[data-meal]"));
chk("beslenme: ilk ve son öğün sabit (silme düğmesi yok), aradakiler silinebilir",
  (await q.locator('.pl-card[data-meal="0"] .pl-fix').count()) === 1 && (await q.locator('.pl-card[data-meal="3"] .pl-fix').count()) === 1 && (await q.locator('.pl-card[data-meal="1"] button[aria-label="Öğünü kaldır"]').count()) === 1 && (await q.locator('.pl-card[data-meal="0"] button[aria-label="Öğünü kaldır"]').count()) === 0, null);
chk("beslenme: gün seçimi gün adlarıyla (Her gün + Pazartesi…)", /Her gün/.test(await q.locator(".pl-dayed select").innerText()) && /Pazartesi/.test(await q.locator(".pl-dayed select").innerText()), null);
async function addFood(meal, name) {
  const card = q.locator(`.pl-card[data-meal="${meal}"]`);
  if (!(await card.locator(".pk.open").count())) await card.locator(".pk-btn").click();
  await card.locator(".pk-q").fill(name); await q.waitForTimeout(150);
  await card.locator(".pk-i").first().click(); await q.waitForTimeout(250);
}
await addFood(0, "Yulaf"); await addFood(3, "Tavuk");
await addFood(0, "Yulaf");
chk("beslenme: aynı besin aynı öğüne ikinci kez eklenmez", (await q.locator('.pl-card[data-meal="0"] .pl-row').count()) === 1, await q.locator('.pl-card[data-meal="0"] .pl-row').count());
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(700);
chk("kaydet: boş ara öğünler kayda engel ve listelenir", /2\. Öğün: en az bir besin/.test(await q.locator(".pl-errs").innerText()) && (await q.locator('.pl-errs button:has-text("Boş ara öğünleri sil")').count()) === 1, await q.locator(".pl-errs").innerText().catch(() => ""));
await q.locator('.pl-errs button:has-text("Boş ara öğünleri sil")').click(); await q.waitForTimeout(400);
chk("boş ara öğünler silinir; sabit öğünler kalır", (await n(".pl-ed .pl-card[data-meal]")) === 2, await n(".pl-ed .pl-card[data-meal]"));
// haşlanmış ağırlık
await q.locator('.pl-card[data-meal="1"] .pl-row').first().locator('.pl-basis button:has-text("Haşlanmış")').click(); await q.waitForTimeout(200);
const chOut = await q.locator('.pl-card[data-meal="1"] .pl-row .pl-m').first().innerText();
chk("haşlanmış ağırlıkta çiğ karşılığı gösterilir (100 g pişmiş tavuk ≈ 135 g çiğ)", /≈ 135 g çiğ/.test(chOut), chOut);
// açılır öğün
await q.locator('.pl-card[data-meal="0"] .pl-fbtn').click(); await q.waitForTimeout(150);
chk("öğün kapanır (içerik gizli, başlıkta özet)", await q.locator('.pl-card[data-meal="0"]').evaluate((e) => e.classList.contains("shut")) && /1 besin/.test(await q.locator('.pl-card[data-meal="0"] .pl-kc').innerText()), null);
if (SHOT) await q.locator(".pl-form").screenshot({ path: SHOT + "/v29-ed-beslenme.png" });
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(1300);
const nd = JSON.parse(sql(`SELECT data::text FROM plans WHERE member_id='${M.id}' AND kind='nutrition' ORDER BY created_at DESC LIMIT 1`) || "null");
chk("beslenme kaydedildi: 2 öğün, haşlanmış tavuk", nd && nd.meals.length === 2 && nd.meals[1].items[0].basis === "cooked" && nd.meals[1].items[0].food === "chicken_breast", nd);

// ---- yazıyla gir: sabit ifadeler, öneri, satır tanıma
await newPlan("nutrition", "Metinden");
await q.locator(".pl-txt-h").click(); await q.waitForTimeout(250);
const ta = q.locator(".pl-txt textarea");
await q.locator('.pl-tbar button:has-text("Salı")').click(); await q.locator('.pl-tbar button:has-text("Sabah Kahvaltısı")').click();
chk("sabit ifadeler satır olarak eklenir (gün + öğün)", (await ta.inputValue()).startsWith("Salı\nSabah Kahvaltısı\n"), await ta.inputValue());
await ta.press("End"); await q.keyboard.type("80 g yula"); await q.waitForTimeout(300);
chk("yazarken besin önerisi çıkar", (await q.locator(".pl-sug:not([hidden]) .pl-sg").count()) >= 1 && /Yulaf Ezmesi/.test(await q.locator(".pl-sug").innerText()), null);
await q.keyboard.press("Enter"); await q.waitForTimeout(200);
chk("öneri seçilince ad tamamlanır", /80 g Yulaf Ezmesi/.test(await ta.inputValue()), await ta.inputValue());
await q.keyboard.press("End"); await q.keyboard.press("Enter");
await q.locator('.pl-tbar button:has-text("Öğün ekle")').click(); await q.keyboard.type("200 g haşlanmış basmati");
await q.keyboard.press("Escape"); await q.keyboard.press("Enter"); await q.keyboard.type("5 g kreatin"); await q.keyboard.press("Escape");
await q.waitForTimeout(500);
const live = await q.locator(".pl-txt-live").innerText();
chk("satırlar anında simgeyle tanınır; supplement satırı hata", /Yulaf Ezmesi · 80 g/.test(live) && /haşlanmış/.test(live) && /supplement/.test(live) && (await q.locator(".pl-txt-live li .gly").count()) >= 2, live);
if (SHOT) await q.locator(".pl-txt").screenshot({ path: SHOT + "/v29-yaziyla.png" });
await q.locator('.pl-form button:has-text("Vazgeç")').click(); await q.waitForTimeout(400);

// ---- antrenman
await newPlan("training", "Antrenman");
chk("antrenman: üye beyanı 4 gün → 4 gün, gün adlarıyla", (await n(".pl-ed .pl-card[data-day]")) === 4 && (await q.locator('.pl-card[data-day="0"] select.pl-dsel').inputValue()) === "Pazartesi", await n(".pl-ed .pl-card[data-day]"));
await q.locator('.pl-card[data-day="0"] .pl-gsel button:has-text("Göğüs")').click(); await q.waitForTimeout(200);
await q.locator('.pl-card[data-day="0"] .pk-btn').click(); await q.locator('.pl-card[data-day="0"] .pk-i:has-text("Bench Press")').first().click(); await q.waitForTimeout(250);
await q.locator('.pl-card[data-day="0"] .pk-i:has-text("Bench Press")').first().click(); await q.waitForTimeout(250);
chk("antrenman: aynı hareket aynı güne ikinci kez eklenmez (listede işaretli)", (await q.locator('.pl-card[data-day="0"] .pl-row').count()) === 1 && (await q.locator('.pl-card[data-day="0"] .pk-i.on').count()) >= 1, null);
const setOpts = await q.locator('.pl-card[data-day="0"] .pl-row select[aria-label="Set"] option').allInnerTexts();
chk("antrenman: set en fazla 5", setOpts.length === 5 && setOpts[4] === "5 set", setOpts);
await q.locator('.pl-card[data-day="0"] .pl-row input[aria-label="Tekrar"]').fill("25"); await q.waitForTimeout(100);
chk("antrenman: 3–20 dışı tekrar kırmızı", await q.locator('.pl-card[data-day="0"] .pl-row .pl-qi.bad').count() === 1, null);
await q.locator('.pl-card[data-day="0"] .pl-row .mv-btn').click(); await q.waitForTimeout(700);
chk("İzle: hareket gösterimi açılır (figür + çalışan kaslar)", await q.locator(".mv-dlg svg.mv-svg").count() === 1 && /Birincil kaslar/.test(await q.locator(".mv-dlg").innerText()) && /Göğüs/.test(await q.locator(".mv-lgd").innerText()), null);
const fr1 = await q.locator(".mv-dlg svg.mv-svg").innerHTML(); await q.waitForTimeout(500); const fr2 = await q.locator(".mv-dlg svg.mv-svg").innerHTML();
chk("İzle: figür hareket ediyor", fr1 !== fr2, null);
if (SHOT) await q.locator(".mv-dlg").screenshot({ path: SHOT + "/v29-izle.png" });
await q.keyboard.press("Escape"); await q.waitForTimeout(200);
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(700);
const terr = await q.locator(".pl-errs").innerText().catch(() => "");
chk("antrenman: boş günler ve geçersiz tekrar kayda engel", /Perşembe: en az 3 hareket ekleyin \(şu an 0\)/.test(terr) && /Pazartesi: en az 3 hareket ekleyin \(şu an 1\)/.test(terr) && /tekrar 3–20/.test(terr), terr);
await q.locator('.pl-dcount select').selectOption("1"); await q.waitForTimeout(300);
await q.locator('.pl-card[data-day="0"] .pl-row input[aria-label="Tekrar"]').first().fill("8-12");
// v37: günde en az 3 hareket
await q.locator('.pl-card[data-day="0"] .pk-btn').click(); await q.locator('.pl-card[data-day="0"] .pk-i:has-text("Dumbbell Fly")').first().click(); await q.waitForTimeout(250);
await q.locator('.pl-card[data-day="0"] .pk-i:has-text("Incline Dumbbell Press")').first().click(); await q.waitForTimeout(250);
await q.keyboard.press("Escape"); await q.waitForTimeout(150);
chk("antrenman: gün sayısı değişince üyenin beyanından farklı olduğu belirtilir", /Üye 4 gün belirtti/.test(await q.locator(".pl-dcount").innerText()), null);
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(1300);
const td = JSON.parse(sql(`SELECT data::text FROM plans WHERE member_id='${M.id}' AND kind='training' ORDER BY created_at DESC LIMIT 1`) || "null");
chk("antrenman kaydedildi (Pazartesi, Bench Press 3×8-12)", td && td.days.length === 1 && td.days[0].title === "Pazartesi" && td.days[0].exercises[0].reps === "8-12", td);

// ---- supplement
await newPlan("supplement", "Supplement");
const card = q.locator(".pl-ed .pk");
await card.locator(".pk-q").fill("D3"); await q.waitForTimeout(150); await card.locator('.pk-i:has-text("Vitamin D3")').first().click(); await q.waitForTimeout(250);
const units = await q.locator('.pl-row select[aria-label="Birim"] option').allInnerTexts();
chk("supplement: D3 yalnız IU", units.join() === "IU", units);
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(600);
chk("supplement: miktar ve zaman zorunlu", /miktar girin/.test(await q.locator(".pl-errs").innerText()) && /kullanım zamanını/.test(await q.locator(".pl-errs").innerText()), null);
await q.locator('.pl-row input[aria-label="Miktar"]').fill("2000");
await q.locator('.pl-when label:has-text("Sabah") input').check();
await card.locator(".pk-q").fill("Kreatin Mono"); await q.waitForTimeout(150); await card.locator(".pk-i").first().click(); await q.waitForTimeout(250);
chk("supplement: kreatin g / ölçek ve lbs karşılığı", (await q.locator('.pl-row').nth(1).locator('select[aria-label="Birim"] option').allInnerTexts()).join() === "g,ölçek", null);
await q.locator('.pl-row').nth(1).locator('select[aria-label="Birim"]').selectOption("g");
await q.locator('.pl-row').nth(1).locator('input[aria-label="Miktar"]').fill("5");
chk("supplement: gram değerin lbs karşılığı", /lbs/.test(await q.locator('.pl-row').nth(1).locator(".pl-m").innerText()), null);
await q.locator('.pl-row').nth(1).locator('.pl-when label:has-text("Sabah") input').check();
await card.locator(".pk-q").fill("Kreatin Mono"); await q.waitForTimeout(150); await card.locator(".pk-i").first().click(); await q.waitForTimeout(250);
await q.locator('.pl-row').nth(2).locator('select[aria-label="Birim"]').selectOption("g");
await q.locator('.pl-row').nth(2).locator('input[aria-label="Miktar"]').fill("5");
await q.locator('.pl-row').nth(2).locator('.pl-when label:has-text("Sabah") input').check();
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(600);
chk("supplement: aynı zamana iki kez yazılamaz", /aynı zamana iki kez/.test(await q.locator(".pl-errs").innerText()), null);
await q.locator('.pl-row').nth(2).locator('.pl-when label:has-text("Sabah") input').uncheck();
await q.locator('.pl-row').nth(2).locator('.pl-when label:has-text("3. Öğün") input').check();
await q.locator('.pl-form button[type="submit"]').click(); await q.waitForTimeout(1300);
const sd = JSON.parse(sql(`SELECT data::text FROM plans WHERE member_id='${M.id}' AND kind='supplement' ORDER BY created_at DESC LIMIT 1`) || "null");
chk("supplement kaydedildi: kreatin sabah ve 3. öğünde iki kalem", sd && sd.items.length === 3 && sd.items.filter((x) => x.name === "Kreatin Monohidrat").map((x) => x.when.join()).sort().join("|") === "m3|morning", sd && sd.items);

// ---- üye paneli
for (const id of sql(`SELECT id FROM plans WHERE member_id='${M.id}'`).split("\n").filter(Boolean)) await A.c.call("POST", `/admin/plans/${id}/publish`, {});
const u = await ctxOf(M);
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1600);
chk("üye: öğünler açılır kapanır, 'Tümünü kapat' çalışır", (await u.locator(".pl-view .pl-fold:not(.pl-shop)").count()) === 2 && (await u.locator('.pl-tog button:has-text("Tümünü kapat")').count()) === 1, null);
await u.locator('.pl-tog button:has-text("Tümünü kapat")').first().click(); await u.waitForTimeout(150);
chk("üye: tüm öğünler kapandı", await u.locator(".pl-view .pl-fold.shut:not(.pl-shop)").count() === 2, null);
await u.locator(".pl-view .pl-fold .pl-fh").first().click(); await u.waitForTimeout(150);
chk("üye: tek öğün açılır", await u.locator(".pl-view .pl-fold.shut:not(.pl-shop)").count() === 1, null);
chk("üye: haşlanmış ağırlık etiketi ve yağ uyarısı", /Haşlanmış ağırlık/.test(await u.locator(".pl-view").innerText()) && /yağ kesinlikle kullanılmamalıdır/.test(await u.locator(".pl-view .pl-fixed").innerText()), null);
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v29-uye-beslenme.png" });
await u.goto(BASE + "/panel/antrenman"); await u.waitForTimeout(1600);
chk("üye: antrenmanda her hareketin yanında İzle", (await u.locator(".pl-view .mv-btn").count()) >= 1, null);
await u.locator(".pl-view .mv-btn").first().click(); await u.waitForTimeout(500);
chk("üye: İzle penceresi açılır", await u.locator(".mv-dlg svg.mv-svg").count() === 1, null);
await u.keyboard.press("Escape");
const mu = await ctxOf(M, { ...devices["iPhone 13"] });
await mu.goto(BASE + "/panel/beslenme"); await mu.waitForTimeout(1600);
chk("[mobil] üye beslenme: yatay taşma yok", (await mu.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, null);
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

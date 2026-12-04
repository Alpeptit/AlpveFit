// v36: supplement öğün öğün, parantez notu, haşlanmış ağırlık ibaresi, yeni besinler (sebzeler makroya eklenir, yeşillikler eklenmez),
// farmakolojide açık etiketli değerler (haftalık toplam, kullanım süresi), değerli notlar (dinlenme ≥ 45 sn, su 8 L'ye kadar),
// antrenman günlerinde kas grubu simgeleri, hareket gösteriminin 2 tekrar + durdur / oynat ile oynaması ("hareketi azalt" açıkken de).
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v36.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Ogun Yonetici", "oga"), M = await signup("Ogun Uye", "ogm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
let r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "training", "supplement", "pharmacology", "notes"], weeks: 8 });
async function plan(kind, data) {
  const x = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind, title: kind, startsOn: day(0), endsOn: day(56), data });
  if (x.status >= 300) throw new Error(kind + " " + JSON.stringify(x.body));
  const id = x.body.id || x.body.plan.id; await A.c.call("POST", `/admin/plans/${id}/publish`, {}); return id;
}

// ---- katalog: yeni besinler, sebze / yeşillik ayrımı, zaman yuvaları, not seçenekleri
const cat = (await A.c.call("GET", "/admin/plan-catalog")).body;
const F = Object.fromEntries(cat.foods.map((f) => [f.key, f]));
chk("yeni besinler katalogda (hindi, pirinç patlağı, mısır gevreği, makarnalar, siyah pirinç, çiğ kuruyemişler, nar, greyfurt, portakal, bal kabağı, biberler, limon)",
  ["turkey_breast", "rice_cake", "corn_flakes", "pasta", "pasta_ww", "rice_black", "almond_raw", "hazelnut_raw", "cashew_raw", "peanut_raw", "pomegranate", "grapefruit", "orange", "pumpkin", "bell_green", "bell_red", "red_pepper", "lemon"].every((k) => F[k]), null);
chk("sebzeler makroya eklenir, yeşillik / serbest sebzeler eklenmez", F.broccoli.kcal === 34 && !F.broccoli.fiberOnly && F.arugula.fiberOnly && F.lemon.fiberOnly && F.cucumber.fiberOnly && F.bell_red.fiberOnly, [F.broccoli, F.arugula]);
chk("besin değerleri USDA kaynaklı (hindi göğüs 100 g: 114 kcal, 23,3 g protein)", F.turkey_breast.kcal === 114 && F.turkey_breast.protein === 23.3 && /USDA/.test(F.turkey_breast.source), F.turkey_breast);
chk("supplement zamanları: Sabah, 2.–7. öğün, Son Öğün", cat.suppWhen.filter((w) => w[2] === "meal").map((w) => w[0]).join() === "morning,m2,m3,m4,m5,m6,m7,last", cat.suppWhen);
chk("set arası dinlenme 45 sn'den başlar, su 8 L'ye kadar", cat.notes.rest.options[0] === "45 sn" && !cat.notes.rest.options.includes("30 sn") && cat.notes.water.options.at(-1) === "8 L", [cat.notes.rest.options, cat.notes.water.options]);

// ---- planlar
const meals = [
  { items: [{ food: "oats", qty: 80, note: "suyla pişirin" }, { food: "egg_white_l", qty: 5 }] },
  { items: [{ food: "turkey_breast", qty: 150 }, { food: "rice_baldo", qty: 300, basis: "cooked" }, { food: "broccoli", qty: 100 }] },
  { items: [{ food: "rice_cake", qty: 30 }, { food: "almond_raw", qty: 20 }] },
  { items: [{ food: "chicken_breast", qty: 200 }, { food: "pumpkin", qty: 150 }, { food: "arugula", qty: 30 }, { food: "lemon", qty: 3, note: "1 çay kaşığı" }] },
];
await plan("nutrition", { meals });
await plan("training", { days: [{ title: "Pazartesi", groups: ["chest", "shoulder"], exercises: [{ group: "chest", name: "Bench Press", sets: 4, reps: "8-10", note: "yavaş negatif" }, { group: "chest", name: "Incline Dumbbell Press", sets: 3, reps: "10" }, { group: "shoulder", name: "Lateral Raise (Dumbbell)", sets: 4, reps: "12" }], note: "" }] });
await plan("supplement", { items: [
  { group: "vitamin", name: "Vitamin D3", amount: 2000, unit: "IU", times: 1, state: "fed", when: ["morning"], days: [], note: "" },
  { group: "fat", name: "Omega-3 (Balık Yağı)", amount: 2, unit: "kapsül", times: 2, state: "fed", when: ["morning", "last"], days: [], note: "yemekle birlikte" },
  { group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["m3"], days: [], note: "" },
  { group: "mineral", name: "Magnezyum (Sitrat / Bisglisinat)", amount: 400, unit: "mg", times: 1, state: "fasted", when: ["night"], days: [], note: "" }] });
await plan("pharmacology", { items: [{ group: "protect", name: "Arimidex (Anastrozol)", dose: 1, unit: "mg", freq: "w1", weeks: 12, tabMg: 1, note: "" }] });
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "notes", title: "eski", data: { values: { rest: "30 sn" }, notes: {} } });
chk("eski '30 sn' kaydı yeniden kaydedilince kabul edilir (yeni seçimde sunulmaz)", r.status < 300, r.body);
await plan("notes", { values: { rest: "45 sn", water: "8 L" }, notes: {} });

const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o, theme) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  if (p) await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((th) => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); if (th) localStorage.setItem("avf_theme", th); } catch (e) {} }, theme || "");
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
const u = await ctxOf(M);

// ---- supplement: öğün öğün
await u.goto(BASE + "/panel/takviye"); await u.waitForTimeout(1600);
const slots = await u.locator(".sp-slot").evaluateAll((els) => els.map((e) => [e.dataset.slot, e.querySelector(".pl-h b").textContent, e.classList.contains("empty"), Array.from(e.querySelectorAll(".pl-n span:last-child")).map((x) => x.textContent)]));
chk("supplement öğün sırasıyla: Sabah, 2., 3. öğün, Son Öğün (beslenme planı 4 öğün), sonra Yatmadan önce",
  slots.map((s) => s[0]).join() === "morning,m2,m3,last,night", slots);
chk("supplement olmayan öğünde 'Supplement yok'", slots[1][2] === true && /Supplement yok/.test(await u.locator('.sp-slot[data-slot="m2"]').innerText()), slots[1]);
chk("Sabah: D3 ve Omega-3; Son Öğün: Omega-3 (aynı kalem iki öğünde)", slots[0][3].join() === "Vitamin D3,Omega-3 (Balık Yağı)" && slots[3][3].join() === "Omega-3 (Balık Yağı)", slots);
chk("aç / tok karna etiketi ve parantez notu", (await u.locator('.sp-slot[data-slot="morning"] .sp-st.fed').count()) === 2 && (await u.locator('.sp-slot[data-slot="night"] .sp-st.fasted').count()) === 1 && /yemekle birlikte/.test(await u.locator('.sp-slot[data-slot="morning"]').innerText()), null);
chk("günlük özet: Omega-3 günde 2 kez", /Günde 2 kez/.test(await u.locator(".sp-sum").innerText()), null);
if (SHOT) await u.locator(".sp-slots").screenshot({ path: SHOT + "/v36-supp.png" });

// ---- beslenme: haşlanmış ağırlık ibaresi, not, sebze makrosu
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1600);
const ck = u.locator(".pl-list li.pl-ck").first();
chk("haşlanmış ağırlık renkli ibareyle ve satır vurgusuyla", (await u.locator(".pl-list li.pl-ck").count()) === 1 && /Haşlanmış ağırlık · pişmiş hâliyle tartın/.test(await ck.innerText())
  && await ck.locator(".pl-bas.cooked").evaluate((e) => getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)"), null);
chk("besine özel not gösterilir (parantez notu)", /1 çay kaşığı/.test(await u.locator(".pl-view").innerText()) && /suyla pişirin/.test(await u.locator(".pl-view").innerText()), null);
const brocLine = await u.locator(".pl-list:not(.sh-l) li", { hasText: "Brokoli" }).first().innerText(), rokaLine = await u.locator(".pl-list:not(.sh-l) li", { hasText: "Roka" }).first().innerText();
chk("brokoli makroya eklenir, roka yalnız lif", /34 kcal/.test(brocLine) && /makroya eklenmez/.test(rokaLine), [brocLine, rokaLine]);
if (SHOT) { await ck.scrollIntoViewIfNeeded(); await u.evaluate(() => scrollBy(0, -160)); await u.locator(".pl-fold", { has: ck }).screenshot({ path: SHOT + "/v36-haslanmis.png" }); }

// ---- antrenman: kas grubu simgeleri, hareket gösterimi
await u.goto(BASE + "/panel/antrenman"); await u.waitForTimeout(1600);
const tg = await u.locator(".tg").evaluateAll((els) => els.map((e) => [e.dataset.g, e.querySelector("b").textContent, !!e.querySelector("svg.mi-svg .mi-h")]));
chk("gün altında kas grubu simgeleri (Göğüs, Omuz) — çalışan bölge işaretli", tg.map((x) => x[0]).join() === "chest,shoulder" && tg.every((x) => x[2]), tg);
chk("grup kutusunda hareket ve set sayısı", /2 hareket · 7 set/.test(await u.locator('.tg[data-g="chest"]').innerText()), await u.locator('.tg[data-g="chest"]').innerText());
if (SHOT) await u.locator(".pl-card", { has: u.locator(".tg-row") }).first().screenshot({ path: SHOT + "/v36-antrenman.png" });

// hareket gösterimi: "hareketi azalt" açıkken de oynar, 2 tekrar sayacı, durdur / oynat
const rm = await ctxOf(M, { viewport: { width: 1100, height: 900 }, reducedMotion: "reduce" });
await rm.goto(BASE + "/panel/antrenman"); await rm.waitForTimeout(1500);
await rm.locator(".mv-btn").first().click(); await rm.waitForTimeout(400);
const frame = () => rm.evaluate(() => document.querySelector(".mv-dlg .mv-svg").innerHTML);
const f1 = await frame(); await rm.waitForTimeout(600); const f2 = await frame();
chk("[hareketi azalt açık] gösterim yine de oynar", f1 !== f2, null);
const reps = new Set(); for (let i = 0; i < 14; i++) { reps.add(await rm.locator(".mv-rep").innerText()); await rm.waitForTimeout(450); }
chk("tekrar sayacı 1 / 2 → 2 / 2 → dinlenme", [...reps].some((x) => /1 \/ 2/.test(x)) && [...reps].some((x) => /2 \/ 2/.test(x)), [...reps]);
await rm.locator(".mv-pp").click(); await rm.waitForTimeout(150); const p1 = await frame(); await rm.waitForTimeout(600); const p2 = await frame();
chk("Durdur: figür durur, düğme Oynat olur", p1 === p2 && /Oynat/.test(await rm.locator(".mv-pp").innerText()), null);
await rm.locator(".mv-pp").click(); await rm.waitForTimeout(700);
chk("Oynat: yeniden oynar", (await frame()) !== p2, null);
if (SHOT) await rm.locator(".mv-dlg").screenshot({ path: SHOT + "/v36-hareket.png" });
await rm.keyboard.press("Escape");

// ---- farmakoloji: açık etiketli değerler
await u.goto(BASE + "/panel/farmakoloji"); await u.waitForTimeout(1600);
const ph = await u.locator(".ph-item").first().innerText();
const pl = ph.toLocaleLowerCase("tr-TR");   // başlıklar büyük harfle yazılır (CSS)
chk("farmakoloji: Her uygulamada / Ne sıklıkla / Haftalık toplam / Kullanım süresi etiketleri", /her uygulamada\n1 mg/.test(pl) && /ne sıklıkla\nhaftada 1 kez/.test(pl) && /haftalık toplam\n1 mg/.test(pl) && /kullanım süresi\n12 hafta/.test(pl), ph);
chk("farmakoloji: tek cümlelik açıklama ve toplam uygulama sayısı", /Her uygulamada 1 mg, haftada 1 kez kullanılır; haftada toplam 1 mg \(günlük ortalama 0,143 mg\) eder\. Kullanım süresi 12 haftadır\./.test(ph) && /toplam 12 uygulama/.test(ph), ph);
chk("haftalık toplam kutusu belirgin (koyu zemin)", await u.locator(".ph-t.hl").first().evaluate((e) => { const m = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number); return m[0] < 60 && m[1] < 60; }), null);
if (SHOT) await u.locator(".ph-item").first().screenshot({ path: SHOT + "/v36-farma.png" });

// ---- değerli notlar
await u.goto(BASE + "/panel/notlar"); await u.waitForTimeout(1500);
const nt = await u.locator(".pl-view").first().innerText();
chk("değerli notlar: 45 sn ve 8 L gösterilir, sabit notlar her zaman var", /45 sn/.test(nt) && /8 L/.test(nt) && /Önemli notlar/.test(nt), nt.slice(0, 300));

// ---- koyu tema okunurluğu (yeni bileşenler)
const d = await ctxOf(M, null, "dark");
await d.goto(BASE + "/panel/takviye"); await d.waitForTimeout(1500);
const lum = (s) => { const m = s.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
const st = await d.locator(".sp-st.fed").first().evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
chk("[koyu] aç / tok karna etiketi okunur", lum(st[0]) > 0.5 && lum(st[1]) < 0.25, st);

// ---- yönetici: hızlı çözümleme ile öğün başlıklı supplement
const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

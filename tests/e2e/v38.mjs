// v38: whey makroya dahil (öğün ve gün toplamı), "Aromasız" yalnız sade ürünlerde, üye panelinde günlük / haftalık toplam değerler
// (farklı beslenen günler ayrı kutuda), mikro değerler (lif + supplement miktarları).
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v38.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Toplam Yonetici", "tta"), M = await signup("Toplam Uye", "ttm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
for (const k of ["nutrition", "supplement"]) sql(`INSERT INTO member_access (member_id, kind) VALUES ('${M.id}', '${k}') ON CONFLICT DO NOTHING`);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const W = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
// hafta içi: 60 g yulaf + 5 yumurta beyazı (M) | 80 g basmati + 200 g tavuk | 200 g tavuk + 150 g brokoli ; hafta sonu: 30 g yulaf + 5 yumurta beyazı | 150 g somon + 50 g basmati
const wkd = [{ items: [{ food: "oats", qty: 60 }, { food: "egg_white_m", qty: 5 }] }, { items: [{ food: "rice_basmati", qty: 80 }, { food: "chicken_breast", qty: 200 }] }, { items: [{ food: "chicken_breast", qty: 200 }, { food: "broccoli", qty: 150 }] }];
const wke = [{ items: [{ food: "oats", qty: 30 }, { food: "egg_white_m", qty: 5 }] }, { items: [{ food: "salmon", qty: 150 }, { food: "rice_basmati", qty: 50 }] }];
let r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "Hafta", startsOn: day(0), endsOn: day(56), data: { days: W.map((t, i) => ({ title: t, meals: i < 5 ? wkd : wke, note: "" })) } });
chk("7 günlük beslenme planı kaydedilir", r.status === 201, r.body);
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "supplement", title: "Supp", startsOn: day(0), endsOn: day(56), data: { items: [
  { group: "protein", name: "Whey Protein", amount: 1, unit: "ölçek", times: 2, state: "fed", when: ["m2", "post"], days: [], note: "" },
  { group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["morning"], days: [], note: "" },
  { group: "amino", name: "L-Glutamin", amount: 5, unit: "g", times: 1, state: "any", when: ["post"], days: [0, 1, 2, 3, 4], note: "" },
  { group: "vitamin", name: "Vitamin D3", amount: 2000, unit: "IU", times: 1, state: "fed", when: ["last"], days: [], note: "" }] } });
chk("supplement planı kaydedilir", r.status === 201, r.body);

const b = await chromium.launch(); const errs = [];
const c = await b.newContext({ viewport: { width: 1360, height: 900 } });
await c.addCookies(Object.entries(M.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
await c.addInitScript(() => { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); });
const u = await c.newPage(); u.on("pageerror", (e) => errs.push(e.message));
const num = (t) => Number(String(t).replace(/\./g, "").replace(",", "."));
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1800);

// beklenen değerler katalogdan (USDA) bağımsız hesaplanır
const cat = (await A.c.call("GET", "/admin/plan-catalog")).body, F = Object.fromEntries(cat.foods.map((f) => [f.key, f]));
const kc = (key, q) => { const f = F[key], g = f.unit === "adet" ? q * f.pieceG : q; return f.fiberOnly ? 0 : f.kcal * g / 100; };
const foodK = (meals) => meals.reduce((a, m) => a + m.items.reduce((x, i) => x + kc(i.food, i.qty), 0), 0);
const WHEY = 2 * 30 * 382 / 100;   // 2 ölçek × 30 g, Scitec 100% Whey Protein Professional: 100 g = 382 kcal
const d1 = foodK(wkd) + WHEY, d2 = foodK(wke) + WHEY;

const boxes = u.locator(".ns-sum .ns-box");
chk("toplam değerler: 2 günlük kutu (Pazartesi – Cuma, Cumartesi – Pazar) + haftalık", (await boxes.count()) === 3 && /Pazartesi – Cuma · 5 gün/.test(await boxes.nth(0).innerText()) && /Cumartesi – Pazar · 2 gün/.test(await boxes.nth(1).innerText()) && /Haftalık toplam/.test(await boxes.nth(2).innerText()), await u.locator(".ns-sum").innerText().catch(() => ""));
const k1 = num(await boxes.nth(0).locator(".mb-k b").innerText()), k2 = num(await boxes.nth(1).locator(".mb-k b").innerText()), kw = num(await boxes.nth(2).locator(".mb-k b").innerText());
chk("günlük kcal = besin + whey (hafta içi / hafta sonu)", Math.abs(k1 - d1) <= 1 && Math.abs(k2 - d2) <= 1, { k1, d1, k2, d2 });
chk("haftalık kcal = 5 × hafta içi + 2 × hafta sonu", Math.abs(kw - (5 * d1 + 2 * d2)) <= 2, { kw, exp: 5 * d1 + 2 * d2 });
const wt = await boxes.nth(2).innerText(), we = await boxes.nth(1).innerText();
chk("haftalık mikro: kreatin 35 g, glutamin 25 g (yalnız hafta içi), D3 14.000 IU, lif", /Kreatin Monohidrat\n35 g/.test(wt) && /L-Glutamin\n25 g/.test(wt) && /Vitamin D3\n14\.000 IU/.test(wt) && /Lif\n[\d,]+ g/.test(wt), wt);
chk("hafta sonu kutusunda glutamin yok (yalnız hafta içi alınıyor)", !/Glutamin/.test(we) && /Kreatin/.test(we), we);
// mikro: sodyum = besinler (USDA, katalog) + whey (Scitec: 1,3 g tuz / 100 g → 520 mg Na); D vitamini hafta sonu = 150 g somon × 11 µg / 100 g
const MK = cat.microKeys.map((x) => x[0]), mi = (key, q, k) => { const f = F[key], g = f.unit === "adet" ? q * f.pieceG : q; return (f.micro[MK.indexOf(k)] || 0) * g / 100; };
const naDay = (meals) => meals.reduce((a, m) => a + m.items.reduce((x, i) => x + mi(i.food, i.qty, "na"), 0), 0) + 60 * 520 / 100;
const row = (t, name) => { const m = new RegExp(name + "\\n([\\d.,]+) ").exec(t); return m ? num(m[1]) : null; };
const t1 = await boxes.nth(0).innerText(), t2 = await boxes.nth(1).innerText();
chk("mikro: sodyum (besin + whey) hafta içi / hafta sonu doğru", Math.abs(row(t1, "Sodyum") - naDay(wkd)) <= 1 && Math.abs(row(t2, "Sodyum") - naDay(wke)) <= 1, { got: [row(t1, "Sodyum"), row(t2, "Sodyum")], exp: [naDay(wkd), naDay(wke)] });
chk("mikro: D vitamini hafta sonu 16,5 µg (somon), haftalık 33 µg", /D Vitamini\n16,5 µg/.test(t2) && /D Vitamini\n33 µg/.test(wt), null);
chk("besin kataloğunda 94 besinin hepsinde mikro veri var (11 değer)", cat.foods.every((f) => Array.isArray(f.micro) && f.micro.length === 11), null);
if (SHOT) await u.locator(".ns-sum").screenshot({ path: SHOT + "/v38-toplam.png" });

await u.locator(".pl-view .pl-day").first().click(); await u.waitForTimeout(400);
const tot = await u.locator(".pl-view .pl-total").first().innerText();
chk("gün toplamı 'besin + supplement', whey satırı ayrı gösterilir", /Günlük toplam \(besin \+ supplement\)/.test(tot) && /Besinlerden/.test(tot) && /Whey Protein 2 ölçek/.test(tot) && num(/(\d[\d.]*)\s*kcal/.exec(tot)[1]) === Math.round(d1), tot.slice(0, 300));
const ps = u.locator("li.pl-psup").first();
chk("öğündeki whey: 1 ölçek ≈ 30 g · 115 kcal (Scitec etiketi), makroya dahil", /1 ölçek · ≈ 30 g/.test(await ps.innerText()) && /115 kcal/.test(await ps.innerText()) && /P 21,9/.test(await ps.innerText()) && /günlük toplama eklendi/.test(await ps.innerText()), await ps.innerText());

await u.goto(BASE + "/panel/takviye"); await u.waitForTimeout(1600);
const aro = await u.locator(".sp-slot li").evaluateAll((els) => els.map((e) => (e.querySelector(".pl-n > span:last-child") || {}).textContent + ":" + !!e.querySelector(".sp-aro")));
chk("'Aromasız' yalnız kreatin ve glutamin satırında, whey ve D3'te yok", aro.includes("Kreatin Monohidrat:true") && aro.includes("L-Glutamin:true") && aro.filter((x) => x.startsWith("Whey")).every((x) => x.endsWith("false")) && aro.includes("Vitamin D3:false"), aro);

chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

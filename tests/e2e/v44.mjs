// v44: Vitamin B Complex (Nature's Supreme etiketi): supplement planında 1 kapsül → plan özetinde 10 etken madde (adetle çarpılarak),
// aynı adlı tekil vitaminle (B6) toplanır; supplement sayfasında etiket kaynağı ve 1 kapsüldeki içerik; eski adla (B Kompleks) kayıt.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v44.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Bkompleks Yonetici", "bka"), M = await signup("Bkompleks Uye", "bkm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
for (const k of ["nutrition", "supplement"]) sql(`INSERT INTO member_access (member_id, kind) VALUES ('${M.id}', '${k}') ON CONFLICT DO NOTHING`);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
let r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "Gün", startsOn: day(0), endsOn: day(56), data: { days: [{ title: "", meals: [{ items: [{ food: "oats", qty: 60 }] }, { items: [{ food: "chicken_breast", qty: 200 }] }] }] } });
chk("beslenme planı kaydedilir", r.status === 201, r.body);
// eski adla gönderilen kalem yeni ada çevrilir (eski istemci / kayıtlı taslak)
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "supplement", title: "Supp", startsOn: day(0), endsOn: day(56), data: { items: [
  { group: "vitamin", name: "B Kompleks", amount: 1, unit: "kapsül", times: 1, state: "fed", when: ["morning"], days: [], note: "" },
  { group: "vitamin", name: "Vitamin B6", amount: 10, unit: "mg", times: 1, state: "any", when: ["last"], days: [], note: "" }] } });
const stored = r.body && r.body.id ? sql(`SELECT data::text FROM plans WHERE id = '${r.body.id}'`) : "";
chk("supplement planı kaydedilir; eski ad 'Vitamin B Complex' olarak saklanır", r.status === 201 && stored.includes("Vitamin B Complex") && !stored.includes("B Kompleks"), [r.status, stored.slice(0, 200)]);
const cat = (await A.c.call("GET", "/admin/plan-catalog")).body;
chk("katalogda Vitamin B Complex ve etiket içeriği", cat.suppLabels && cat.suppLabels["Vitamin B Complex"] && cat.suppLabels["Vitamin B Complex"].items.length === 10, cat.suppLabels);

const b = await chromium.launch(); const errs = [];
async function page(lang) {
  const c = await b.newContext({ viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(M.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((L) => { localStorage.setItem("avf_lang", L); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); }, lang);
  const u = await c.newPage(); u.on("pageerror", (e) => errs.push(e.message)); return u;
}
const u = await page("tr");
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1800);
const box = await u.locator(".ns-sum .ns-box").first().innerText();
const want = [["Vitamin B1 \\(Tiamin\\)", "100 mg"], ["Vitamin B2 \\(Riboflavin\\)", "100 mg"], ["Vitamin B3 \\(Niasin\\)", "100 mg"], ["Kolin \\(B4\\)", "50 mg"], ["Vitamin B5 \\(Pantotenik asit\\)", "100 mg"],
  ["Vitamin B6", "20 mg"], ["Vitamin B7 \\(Biotin\\)", "100 mcg"], ["İnositol \\(B8\\)", "50 mg"], ["Vitamin B9 \\(Folat\\)", "100 mcg"], ["Vitamin B12", "100 mcg"]];
const miss = want.filter(([n, v]) => !new RegExp(n + "\\n" + v).test(box));
chk("günlük özet: 1 kapsül → 10 etken madde; B6 = 10 (kapsül) + 10 (tekil) = 20 mg", miss.length === 0, { miss, box: box.slice(-700) });
chk("ürün adı ayrıca '1 kapsül' satırı olarak tekrarlanmaz", !/Vitamin B Complex\n1 kapsül/.test(box), null);
const wk = await u.locator(".ns-sum .ns-box.wk").innerText();
chk("haftalık: B1 700 mg, B12 700 mcg", /Vitamin B1 \(Tiamin\)\n700 mg/.test(wk) && /Vitamin B12\n700 mcg/.test(wk), wk.slice(-600));
if (SHOT) await u.locator(".ns-sum").screenshot({ path: SHOT + "/v44-ozet.png" });

await u.goto(BASE + "/panel/takviye"); await u.waitForTimeout(1600);
const src = await u.locator(".sp-src").allInnerTexts();
chk("supplement sayfası: kaynak ve 1 kapsüldeki içerik", src.some((t) => /Nature's Supreme Vitamin B Complex etiketi · 1 kapsülde: B1 100 mg, B2 100 mg, B3 100 mg, B4 50 mg, B5 100 mg, B6 10 mg, B7 100 mcg, B8 50 mg, B9 100 mcg, B12 100 mcg/.test(t)), src);
if (SHOT) await u.locator(".sp-slot").first().screenshot({ path: SHOT + "/v44-takviye.png" });

const e = await page("en");
await e.goto(BASE + "/panel/takviye"); await e.waitForTimeout(1600);
const srcEn = await e.locator(".sp-src").allInnerTexts();
chk("İngilizce: kaynak ve 'per capsule' içeriği", srcEn.some((t) => /Nature's Supreme Vitamin B Complex label · per capsule: B1 100 mg/.test(t)), srcEn);
await e.goto(BASE + "/panel/beslenme"); await e.waitForTimeout(1800);
const boxEn = await e.locator(".ns-sum .ns-box").first().innerText();
chk("İngilizce özet: Choline (B4), Inositol (B8)", /Choline \(B4\)/.test(boxEn) && /Inositol \(B8\)/.test(boxEn), boxEn.slice(-500));

chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

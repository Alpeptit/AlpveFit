// Tarama (v42): her rol (misafir, üye, yönetici, uzman) × dil (TR, EN) × ekran (masaüstü, 390 px telefon) için siteyi
// bağlantıları izleyerek gezer, yönetici panelinde her sekmeyi ve alt sekmeyi, bir üyenin tüm ayrıntı sekmelerini açar.
// Her sayfada: JS hatası, konsol hatası, başarısız istek, yatay taşma, erişilebilir adı olmayan düğme / bağlantı / alan,
// alt metinsiz görsel, yinelenen kimlik, başlıksız sayfa ve (EN'de) çevrilmemiş metin aranır. Forum bilinçli olarak yalnız
// Türkçedir; EN denetiminin dışındadır.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/crawl.mjs   (devserver açıkken; ~20 dk)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH + "/");
const { chromium } = require(process.env.PWPATH + "/playwright");
const MAX = Number(process.env.MAXP || 70);

const A = await signup("Tarama Yonetici", "cra"), C = await signup("Tarama Uzman", "crc"), M = await signup("Tarama Uye", "crm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
sql(`UPDATE users SET role='coach', plan_kinds='{training,nutrition}' WHERE id='${C.id}'`); await enableTotp(C);
for (const k of ["nutrition", "training", "supplement"]) sql(`INSERT INTO member_access (member_id, kind, granted_at) VALUES ('${M.id}', '${k}', now() - interval '30 days') ON CONFLICT DO NOTHING`);
sql(`INSERT INTO coach_clients (coach_id, member_id, delivery) VALUES ('${C.id}', '${M.id}', 'online')`);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const W = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const P = (kind, data) => A.c.call("POST", "/admin/plans", { memberId: M.id, kind, title: kind, startsOn: day(0), endsOn: day(56), data });
const pub = async (r) => r.body.id && (await A.c.call("POST", `/admin/plans/${r.body.id}/publish`, {})).status;
const meals = [{ items: [{ food: "oats", qty: 60 }, { food: "egg_white", qty: 5 }] }, { items: [{ food: "rice_basmati", qty: 80 }, { food: "chicken_breast", qty: 200 }] }];
await pub(await P("nutrition", { target: { kcal: 1900, p: 170, c: 180, f: 55 }, days: W.map((t) => ({ title: t, meals, note: "" })) }));
await pub(await P("training", { days: W.slice(0, 3).map((t) => ({ title: t, groups: ["chest"], exercises: ["Bench Press", "Dumbbell Fly", "Dumbbell Press"].map((n) => ({ group: "chest", name: n, sets: 3, reps: "8" })) })) }));
await pub(await P("supplement", { items: [{ group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["morning"], days: [], note: "" }] }));
for (const [d, w] of [[-14, 60], [-7, 62.5], [-1, 65]]) await M.c.call("PUT", "/workouts", { date: day(d), exercise: "Bench Press", sets: [{ weightKg: w, reps: 8 }] });
for (const [d, w] of [[-14, 82], [-7, 81.4], [-1, 80.9]]) await M.c.call("PUT", "/journal/entries", { date: day(d), weight: w, waist: 86 });
await M.c.call("PUT", "/checkins/current", { weightKg: 80.9, adherenceNutrition: 4, adherenceTraining: 4, sleepHours: 7, energy: 4, hunger: 3, stress: 2, note: "" });
for (const p of [M, A]) await p.c.call("PUT", "/forum/me", { acceptRules: true, healthConsent: true });
const t1 = await M.c.call("POST", "/board/topics", { category: "beslenme", title: "Akşam öğününde karbonhidrat", body: "Akşam karbonhidrat almak yağ kaybını yavaşlatır mı?" });
if (t1.body.id) await A.c.call("POST", `/board/t/${t1.body.id}/posts`, { body: "Toplam günlük alım belirleyicidir." });
await A.c.call("POST", "/board/topics", { category: "duyurular", title: "Forum kuralları güncellendi", body: "Lütfen kuralları okuyun." });
const tk = await M.c.call("POST", "/tickets", { subject: "Plan sorusu", category: "plan", body: "Plan hakkında sorum var." });
console.log("seed ok", t1.status, tk.status);

const b = await chromium.launch();
const report = [];
const TRCH = /[çğıöşüÇĞİÖŞÜ]/;
async function crawl(role, U, lang, vw, starts) {
  const c = await b.newContext({ viewport: { width: vw, height: 900 }, hasTouch: vw < 600 });
  if (U) await c.addCookies(Object.entries(U.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((L) => { localStorage.setItem("avf_lang", L); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); localStorage.setItem("avf_age_ok", "1"); }, lang);
  const p = await c.newPage(), seen = new Set(), queue = [...starts], tag = `${role}/${lang}/${vw}`;
  let cur = "";
  const add = (kind, msg) => report.push({ tag, url: cur, kind, msg: String(msg).slice(0, 300) });
  p.on("pageerror", (e) => add("pageerror", e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) add("console", m.text()); });
  p.on("response", (r) => { const u = r.url(); if (!u.startsWith(BASE)) return; const s = r.status(); if (s >= 500 || (s >= 400 && !(role === "guest" && s === 401) && !/\/api\/(auth\/me|forum\/me)$/.test(u))) add("http " + s, r.request().method() + " " + u.replace(BASE, "")); });
  while (queue.length && seen.size < MAX) {
    const u = queue.shift(); if (seen.has(u)) continue; seen.add(u); cur = u;
    try { await p.goto(BASE + u, { waitUntil: "domcontentloaded" }); } catch (e) { add("goto", e.message); continue; }
    // geç çizilen kartlar (ör. cihaz bildirimleri) da denetlensin: ağ durulana kadar bekle (en çok 6 sn), sonra kısa bir pay
    await p.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(700);
    const info = await p.evaluate((en) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!e.checkVisibility || e.checkVisibility({ visibilityProperty: true, opacityProperty: true })); };
      const name = (e) => (e.getAttribute("aria-label") || e.getAttribute("title") || e.innerText || "").trim() || (e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby")) ? "x" : "") || (e.querySelector("img[alt]:not([alt=''])") ? "img" : "");
      const noname = [...document.querySelectorAll("button, a[href], [role=button]")].filter((e) => vis(e) && !name(e) && e.getAttribute("aria-hidden") !== "true").map((e) => e.outerHTML.slice(0, 140));
      const inputs = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => vis(e) && !(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest("label") || e.getAttribute("title"))).map((e) => e.outerHTML.slice(0, 140));
      const imgs = [...document.querySelectorAll("img")].filter((e) => vis(e) && !e.hasAttribute("alt")).map((e) => e.outerHTML.slice(0, 120));
      const ids = {}; document.querySelectorAll("[id]").forEach((e) => { ids[e.id] = (ids[e.id] || 0) + 1; });
      const dup = Object.keys(ids).filter((k) => ids[k] > 1);
      const over = document.documentElement.scrollWidth - window.innerWidth;
      let tr = [];
      if (en) {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(); const el = n.parentElement;
          if (!t || !el || !vis(el) || el.closest("[data-notr],script,style,textarea,.notranslate,input")) continue;
          if (/[çğıöşüÇĞİÖŞÜ]/.test(t)) tr.push(t.slice(0, 90)); }
      }
      const links = [...document.querySelectorAll("a[href^='/']")].map((a) => a.getAttribute("href").split("#")[0]).filter((h) => h && !h.startsWith("/api") && !/cikis|logout|\.(pdf|png|jpg|webp|svg|xml|txt|json|ics)$/.test(h));
      return { noname, inputs, imgs, dup, over, tr: [...new Set(tr)].slice(0, 80), links, title: document.title, h: (document.querySelector("main h1, main h2, h1") || {}).innerText };
    }, lang === "en");
    if (info.over > 1) add("overflow", info.over + "px");
    for (const x of info.noname) add("noname", x);
    for (const x of info.inputs) add("nolabel", x);
    for (const x of info.imgs) add("noalt", x);
    if (info.dup.length) add("dupid", info.dup.join(","));
    for (const x of info.tr) add("untranslated", x);
    if (!info.h) add("noheading", info.title);
    for (const l of info.links) if (!seen.has(l) && !queue.includes(l)) queue.push(l);
  }
  report.push({ tag, url: "-", kind: "visited", msg: seen.size + " sayfa" + (queue.length ? ", kuyrukta " + queue.length : "") });
  await c.close();
  return seen;
}
async function uzman(role, U, lang, vw) {
  const c = await b.newContext({ viewport: { width: vw, height: 900 } });
  await c.addCookies(Object.entries(U.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((L) => { localStorage.setItem("avf_lang", L); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); }, lang);
  const p = await c.newPage(), tag = `${role}-uzman/${lang}/${vw}`; let cur = "/uzman";
  const add = (kind, msg) => report.push({ tag, url: cur, kind, msg: String(msg).slice(0, 300) });
  p.on("pageerror", (e) => add("pageerror", e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) add("console", m.text()); });
  p.on("response", (r) => { const s = r.status(); if (r.url().startsWith(BASE) && s >= 400) add("http " + s, r.request().method() + " " + r.url().replace(BASE, "")); });
  await p.goto(BASE + "/uzman"); await p.waitForTimeout(2500);
  const NAV = "nav.menu a"; const tabs = await p.locator(NAV).allInnerTexts();
  for (let i = 0; i < tabs.length; i++) {
    cur = "/uzman#" + tabs[i].trim();
    try { await p.locator(NAV).nth(i).click({ timeout: 5000 }); } catch (e) { add("click", e.message.slice(0, 120)); continue; }
    await p.waitForTimeout(1500);
    await scan();
    const sub = await p.locator("main .ftabs button").count();
    for (let j = 1; j < Math.min(sub, 12); j++) { cur = "/uzman#" + tabs[i].trim() + "/" + j; try { await p.locator("main .ftabs button").nth(j).click({ timeout: 4000 }); await p.waitForTimeout(1200); await scan(); } catch (e) { add("click", e.message.slice(0, 120)); } }
    if (i === 0 && role === "admin") { // üye ayrıntısı: ilk üye ve tüm sekmeleri
      try { await p.locator("tr.rowlink", { hasText: "Tarama Uye" }).first().click({ timeout: 4000 }); await p.waitForTimeout(1800); cur = "/uzman#uye"; await scan();
        const ht = await p.locator(".hub-tabs button").count(); for (let j = 1; j < ht; j++) { await p.locator(".hub-tabs button").nth(j).click(); await p.waitForTimeout(1300); cur = "/uzman#uye/" + j; await scan(); } } catch (e) { add("click", "üye: " + e.message.slice(0, 100)); }
      try { await p.locator(NAV).nth(0).click(); await p.waitForTimeout(1200); } catch (e) {}
    }
  }
  async function scan() {
    const info = await p.evaluate((en) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!e.checkVisibility || e.checkVisibility({ visibilityProperty: true, opacityProperty: true })); };
      const noname = [...document.querySelectorAll("button, a[href]")].filter((e) => vis(e) && !((e.getAttribute("aria-label") || e.getAttribute("title") || e.innerText || "").trim())).map((e) => e.outerHTML.slice(0, 140));
      const inputs = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => vis(e) && !(e.getAttribute("aria-label") || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest("label") || e.getAttribute("title"))).map((e) => e.outerHTML.slice(0, 140));
      let tr = [];
      if (en) { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const t = n.nodeValue.trim(), el = n.parentElement; if (t && el && vis(el) && !el.closest("[data-notr],script,style,textarea") && /[çğıöşüÇĞİÖŞÜ]/.test(t)) tr.push(t.slice(0, 90)); } }
      return { noname, inputs, over: document.documentElement.scrollWidth - window.innerWidth, tr: [...new Set(tr)].slice(0, 80) };
    }, lang === "en");
    if (info.over > 1) add("overflow", info.over + "px");
    info.noname.forEach((x) => add("noname", x)); info.inputs.forEach((x) => add("nolabel", x)); info.tr.forEach((x) => add("untranslated", x));
  }
  report.push({ tag, url: "-", kind: "visited", msg: tabs.length + " sekme: " + tabs.join(" | ").replace(/\n/g, " ") });
  await c.close();
}
const PUB = ["/", "/paketler", "/sss", "/hakkimizda", "/blog", "/araclar", "/forum", "/giris", "/kayit", "/sifremi-unuttum", "/yasal/kvkk", "/olmayan-sayfa"];
const PAN = ["/panel", "/panel/planlarim", "/panel/gelisimim", "/panel/hesabim", "/panel/beslenme", "/panel/antrenman", "/panel/supplement", "/panel/antrenman-kaydi", "/panel/gelisim", "/panel/haftalik-kontrol", "/panel/asistan", "/panel/hatirlatmalar", "/panel/arkadaslar", "/panel/bildirimler", "/panel/profil", "/panel/siparisler", "/panel/destek", "/panel/forum-ayarlari", "/panel/hesap", "/forum"];
const only = (process.env.ONLY || "").split(",").filter(Boolean), run = (k) => !only.length || only.includes(k);
if (run("guest")) for (const [l, v] of [["tr", 1360], ["tr", 390], ["en", 1360]]) await crawl("guest", null, l, v, PUB);
if (run("member")) for (const [l, v] of [["tr", 1360], ["tr", 390], ["en", 1360]]) await crawl("member", M, l, v, PAN);
if (run("admin")) for (const [l, v] of [["tr", 1360], ["en", 1360]]) await crawl("admin", A, l, v, ["/panel", "/forum", "/forum/moderasyon"]);
if (run("uzman")) { for (const [l, v] of [["tr", 1360], ["tr", 390], ["en", 1360]]) await uzman("admin", A, l, v); await uzman("coach", C, "tr", 1360); }
await b.close();
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(report, null, 1));
const of = (k) => report.filter((r) => r.kind === k);
const show = (a) => a.slice(0, 8).map((r) => `${r.tag} ${r.url} | ${r.msg.slice(0, 120)}`);
for (const r of of("visited")) console.log("gezildi:", r.tag, r.msg.slice(0, 160));
chk("her taramada yeterli sayfa / sekme gezildi", of("visited").every((r) => parseInt(r.msg, 10) >= (r.tag.includes("uzman") ? 1 : 30)), of("visited").map((r) => r.tag + " " + r.msg.slice(0, 20)));
chk("JS hatası yok", of("pageerror").length === 0, show(of("pageerror")));
chk("konsol hatası yok", of("console").length === 0, show(of("console")));
chk("tıklama / gezinme hatası yok", of("click").length === 0 && of("goto").length === 0, show(of("click").concat(of("goto"))));
// beklenen: yok sayfası 404; yönetici, üyeye özel bölümlerde "üyelere açıktır" durumu (403 no_access) görür
const okHttp = (r) => (r.kind === "http 404" && r.url === "/olmayan-sayfa") || (r.kind === "http 403" && r.tag.startsWith("admin/") && /\/api\/(workouts|checkins|plan-reminders)$/.test(r.msg.split(" ")[1] || ""));
const http = report.filter((r) => r.kind.startsWith("http ") && !okHttp(r));
chk("beklenmeyen 4xx / 5xx yanıt yok", http.length === 0, show(http));
chk("yatay taşma yok (390 px dahil)", of("overflow").length === 0, show(of("overflow")));
chk("erişilebilir adı olmayan düğme / bağlantı yok", of("noname").length === 0, show(of("noname")));
chk("etiketsiz form alanı yok", of("nolabel").length === 0, show(of("nolabel")));
chk("alt metinsiz görsel yok", of("noalt").length === 0, show(of("noalt")));
chk("yinelenen kimlik (id) yok", of("dupid").length === 0, show(of("dupid")));
chk("her sayfada başlık var", of("noheading").length === 0, show(of("noheading")));
const ALLOW = new Set(["No Turkish characters (ç, ğ, ı, ö, ş, ü)", "Gelişim Günlükleri", "Serbest Kürsü"]);   // açıklamanın kendisi / forum kategori adları
const ut = of("untranslated").filter((r) => !/^\/forum/.test(r.url) && !ALLOW.has(r.msg));
chk("İngilizce arayüzde çevrilmemiş metin yok (forum hariç)", ut.length === 0, show(ut));
finish();

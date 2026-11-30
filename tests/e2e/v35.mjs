// v35: karanlık ve aydınlık temada okunurluk. Herkese açık sayfalar (yasal metinler, Hakkımızda, blog yazısı, araçlar…),
// üye paneli ve yönetici panelinin her bölümünde görünen her yazının zeminine karşı kontrastı ölçülür (WCAG AA: 4,5:1,
// büyük yazıda 3:1). Yarı saydam zeminler üst üste bindirilerek hesaplanır; devre dışı öğeler hariç tutulur.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v35.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Kontrast Yonetici", "kta"), M = await signup("Kontrast Uye", "ktm");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "training", "supplement", "pharmacology", "notes"], weeks: 4 });
await M.c.call("PUT", "/forum/me", { acceptRules: true });

const b = await chromium.launch(); const errs = [];
async function ctxOf(p, theme) {
  const c = await b.newContext({ viewport: { width: 1360, height: 900 }, colorScheme: theme });
  if (p) await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((th) => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_theme", th); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} }, theme);
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}

// Sayfadaki her görünür yazı için kontrast; eşik altında kalanları döndürür.
async function lowContrast(q) {
  await q.evaluate(() => document.querySelectorAll(".acc > button[aria-expanded='false']").forEach((x) => x.click()));
  await q.waitForTimeout(450);
  return q.evaluate(() => {
    function rgba(s) { const m = s.match(/[\d.]+/g); if (!m) return null; return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 }; }
    function lum(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); }
    const root = rgba(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255 };
    function bgOf(el) {
      let e = el; const layers = [];
      while (e) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== "none" && /gradient|url/.test(cs.backgroundImage) && e !== document.body) return null;
        const c = rgba(cs.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; } e = e.parentElement; }
      let base = root; for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i]; base = { r: l.r * l.a + base.r * (1 - l.a), g: l.g * l.a + base.g * (1 - l.a), b: l.b * l.a + base.b * (1 - l.a) }; }
      return base;
    }
    function opac(el) { let o = 1; for (let e = el; e; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; }
    const out = [], seen = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode; if (!t.textContent.trim()) continue;
      const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
      if (el.closest("[disabled],[aria-disabled='true'],.locked,svg,[aria-hidden='true'],noscript,script,style,.skel,.sk")) continue;
      const cs = getComputedStyle(el); if (cs.visibility === "hidden") continue;
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") continue;
      const o = opac(el); if (o < 0.05) continue;   // görünmez (geçiş animasyonu ya da gizli)
      const fg = rgba(cs.color), bg = bgOf(el); if (!fg || !bg) continue;
      const a = fg.a * o, f = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
      const L1 = lum(f), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const fs = parseFloat(cs.fontSize), big = fs >= 24 || (fs >= 18.6 && +cs.fontWeight >= 700);
      if (ratio < (big ? 3 : 4.5)) out.push({ sel: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).join(".") : "") + " < " + (el.parentElement ? el.parentElement.tagName.toLowerCase() + "." + String(el.parentElement.className).trim().split(/\s+/).join(".") : ""), text: t.textContent.trim().slice(0, 32), ratio: Math.round(ratio * 100) / 100, fg: cs.color });
    }
    return out;
  });
}
const report = (list) => { const u = {}; list.forEach((x) => { const k = x.sel + "|" + x.fg; (u[k] = u[k] || { ...x, n: 0 }).n++; }); return Object.values(u).slice(0, 6); };

async function audit(q, label, path) {
  if (path) { await q.goto(BASE + path); await q.waitForTimeout(1400); }
  const bad = await lowContrast(q);
  chk(label + " okunur", bad.length === 0, report(bad));
  if (SHOT && /yasal\/kvkk|hakkimizda/.test(path || "")) await q.screenshot({ path: SHOT + "/v35-" + label.replace(/[^\w]+/g, "-") + ".png" });
}

for (const theme of ["dark", "light"]) {
  const T = theme === "dark" ? "[koyu]" : "[açık]";
  // ---- herkese açık sayfalar
  const g = await ctxOf(null, theme);
  const PUB = ["/", "/hakkimizda", "/sss", "/paketler", "/araclar", "/blog", "/forum", "/yasal/kvkk", "/yasal/kullanim-kosullari", "/yasal/gizlilik-cerez", "/bu-sayfa-yok"];
  for (const p of PUB) await audit(g, T + " " + p, p);
  if (theme === "dark") chk("[koyu] yasal metin gövdesi açık renkte", await g.goto(BASE + "/yasal/kvkk").then(() => g.waitForTimeout(1200)).then(() => g.evaluate(() => {
    const m = getComputedStyle(document.querySelector(".legal p")).color.match(/\d+/g).map(Number); return m[0] > 180 && m[1] > 180 && m[2] > 180; })), null);
  await g.goto(BASE + "/blog"); await g.waitForTimeout(1200);
  const post = await g.locator('a[href^="/blog/"]').first().getAttribute("href").catch(() => null);
  if (post) await audit(g, T + " blog yazısı", post);
  await g.goto(BASE + "/araclar"); await g.waitForTimeout(1200);
  const tools = [...new Set(await g.locator('a[href^="/araclar/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href"))))].slice(0, 4);
  for (const p of tools) await audit(g, T + " " + p, p);
  await g.goto(BASE + "/giris"); await g.waitForTimeout(1200); await audit(g, T + " giriş penceresi");
  await g.context().close();

  // ---- üye paneli: menüdeki her bölüm
  const u = await ctxOf(M, theme);
  await u.goto(BASE + "/panel"); await u.waitForTimeout(1600);
  const panel = [...new Set(await u.locator('a[href^="/panel"]').evaluateAll((as) => as.map((a) => a.getAttribute("href"))))];
  chk(T + " panel bölümleri bulundu", panel.length >= 12, panel);
  for (const p of panel) await audit(u, T + " " + p, p);
  await u.context().close();

  // ---- yönetici paneli: menüdeki her bölüm
  const a = await ctxOf(A, theme);
  await a.goto(BASE + "/uzman"); await a.waitForTimeout(1500);
  const items = await a.locator("nav.menu a").allInnerTexts();
  chk(T + " yönetici bölümleri bulundu", items.length >= 6, items);
  for (const it of items) {
    const name = it.trim().split("\n")[0]; if (!name) continue;
    await a.locator("nav.menu a").filter({ hasText: name }).first().click(); await a.waitForTimeout(1200);
    await audit(a, T + " yönetici › " + name);
  }
  await a.context().close();
}
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

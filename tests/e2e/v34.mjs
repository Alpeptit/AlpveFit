// v34: forum seviye çubuğu ve sıralama, Cutting / Bulking, yönetici forum yasağında kullanıcı adı arama, SSS üzerine gelince
// okunurluk (koyu tema), arkadaş aramada dönen işaretin yeri, mobilde sekme geçişi (alt sekmeler satıra sarılır + ‹ › düğmeleri).
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v34.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Seviye Yonetici", "sva"), M = await signup("Seviye Uye", "svm"), O = await signup("Diger Uye", "svo");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
for (const p of [M, O]) { const r = await p.c.call("PUT", "/forum/me", { acceptRules: true }); if (r.status !== 200) throw new Error(JSON.stringify(r.body)); }
// M: 10 konu (50) + 20 mesaj (40) + 10 beğeni (30) − 2 beğenmeme (4) = 116 puan → Barın Çırağı (50–150)
sql(`UPDATE forum_profiles SET topics = 10, posts = 20, likes = 10, dislikes = 2 WHERE user_id='${M.id}'`);
sql(`UPDATE forum_profiles SET topics = 100, posts = 0 WHERE user_id='${O.id}'`);

// ---- API: kendi puanı, ilerleme, sıralama, puan kuralları
let r = await M.c.call("GET", "/forum/me");
chk("puan ve seviye içi ilerleme", r.status === 200 && r.body.xp && r.body.xp.score === 116 && r.body.xp.levelMin === 50 && r.body.xp.nextMin === 150 && r.body.xp.pct === 66, r.body.xp);
chk("forum sıralaması (daha yüksek puanlı üyeden sonra)", r.body.xp.rank >= 2 && r.body.xp.ranked >= 2, r.body.xp);
chk("puan kuralları ve eşikler", r.body.points.topic === 5 && r.body.points.upheld === -25 && r.body.levels[1].min === 50, r.body.points);
sql(`UPDATE forum_profiles SET level_override = 5 WHERE user_id='${M.id}'`);
r = await M.c.call("GET", "/forum/me"); chk("elle verilen seviyede puan çubuğu gösterilmez (elle verildiği açılmaz)", r.body.xp === null && !("manual" in r.body.level), r.body);
sql(`UPDATE forum_profiles SET level_override = NULL WHERE user_id='${M.id}'`);
sql(`UPDATE notifications SET read_at = now() WHERE user_id IN ('${M.id}', '${O.id}') AND read_at IS NULL`);   // seviye kutlaması testleri örtmesin
r = await O.c.call("GET", "/forum/me"); chk("başka üyenin puanı kendi yanıtında yok", r.body.xp.score === 500, r.body.xp);

const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o, init) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  if (p) await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript((th) => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); if (th) localStorage.setItem("avf_theme", th); } catch (e) {} }, init || "");
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}

// ---- forum ayarları › Seviye
const u = await ctxOf(M);
await u.goto(BASE + "/panel/forum-ayarlari/seviye"); await u.waitForTimeout(1500);
const lvText = await u.locator(".fs-lvh").innerText();
chk("seviye: puan, çubuk ve kalan puan", /116 puan/.test(lvText) && /116 \/ 150/.test(lvText) && /Pump Avcısı seviyesine 34 puan kaldı/.test(lvText) && (await u.locator(".fs-lvbar.xp i").getAttribute("style")).includes("66%"), lvText.slice(0, 200));
chk("seviye: forum sıralaması", /Forum sıralaman/.test(lvText) && /#\d+ \/ \d+/.test(lvText), null);
chk("seviye: basamaklarda eşik puanları ve puan kuralları", (await u.locator(".fs-lv .lv-min").count()) === 8 && (await u.locator(".fs-pts li").count()) === 5 && /\+5/.test(await u.locator(".fs-pts").innerText()), null);
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v34-seviye.png" });

// ---- kişisel bilgiler: Cutting / Bulking
await u.goto(BASE + "/panel/profil"); await u.waitForTimeout(1400);
const goals = await u.locator('[role="radiogroup"][aria-label="Hedefiniz"]').innerText();
chk("kişisel bilgiler: Cutting / Bulking", /Yağ Yakımı\s*Cutting/.test(goals) && /Kas Kazanımı\s*Bulking/.test(goals), goals);

// ---- arkadaş arama: dönen işaret temizle düğmesiyle çakışmaz
await u.goto(BASE + "/panel/arkadaslar"); await u.waitForTimeout(1300);
const qs = u.locator('.fr-qw input[type="search"]');
await qs.fill("abc");
const geo = await u.evaluate(() => { const w = document.querySelector(".fr-qw"), i = w.querySelector("input"); const a = getComputedStyle(w, "::after"); return { right: parseFloat(a.right), pad: parseFloat(getComputedStyle(i).paddingRight), busy: w.classList.contains("busy") }; });
chk("arkadaş arama: işaret × düğmesinin solunda, yazı altına girmez", geo.right >= 36 && geo.pad >= 60, geo);

// ---- SSS: koyu temada üzerine gelince başlık okunur kalır
const d = await ctxOf(null, null, "dark");
await d.goto(BASE + "/sss"); await d.waitForTimeout(1300);
const btn = d.locator(".faq .acc > button").first();
await btn.hover(); await d.waitForTimeout(400);
const col = await btn.evaluate((e) => { const bg = getComputedStyle(e).backgroundColor, fg = getComputedStyle(e.querySelector("b")).color; return { bg, fg }; });
const lum = (s) => { const m = s.match(/[\d.]+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; };
chk("SSS (koyu tema): üzerine gelince arka plan koyu kalır, yazı okunur", lum(col.bg.startsWith("rgba(0, 0, 0, 0)") ? "rgb(20,20,20)" : col.bg) < 0.3 && lum(col.fg) > 0.7, col);
if (SHOT) await btn.screenshot({ path: SHOT + "/v34-sss-koyu.png" });

// ---- yönetici: forum yasağında kullanıcı adı arama
const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
await q.locator('nav.menu a:has-text("Forum Yönetimi")').click(); await q.waitForTimeout(1200);
await q.locator('.ftab:has-text("Forum yasakları")').click(); await q.waitForTimeout(900);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);
const inp = q.locator('input[aria-label="Kullanıcı adı"]');
await inp.fill("Seviye Uy"); await q.waitForTimeout(900);
chk("forum yasağı: ad soyadla yazınca üye önerilir", (await q.locator(".upick li").count()) >= 1 && new RegExp("@" + uname).test(await q.locator(".upick").innerText()), await q.locator(".upick").innerText().catch(() => ""));
await q.locator(".upick li").first().dispatchEvent("mousedown"); await q.waitForTimeout(200);
chk("forum yasağı: seçilince kullanıcı adı yazılır", (await inp.inputValue()) === uname, await inp.inputValue());
await inp.fill(uname.slice(0, 5)); await q.waitForTimeout(800); await inp.press("Enter");
chk("forum yasağı: klavyeyle (Enter) seçilir", (await inp.inputValue()).length >= 5 && !(await q.locator(".upick").isVisible()), await inp.inputValue());
if (SHOT) { await inp.fill("Seviye"); await q.waitForTimeout(800); await q.locator(".upick-w").screenshot({ path: SHOT + "/v34-yasak-arama.png" }).catch(() => {}); }

// ---- mobil: sekmeler arası geçiş
await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "supplement"], weeks: 4 });
const mq = await ctxOf(M, { ...devices["iPhone 13"] });
await mq.goto(BASE + "/panel/takviye"); await mq.waitForTimeout(1600);
chk("[mobil] Planlarım alt sekmeleri satıra sarılır (kaydırma gerekmez)", await mq.evaluate(() => { const g = document.querySelector(".pm-gwrap.open .pm-group"); return !!g && g.scrollWidth <= g.clientWidth + 2 && getComputedStyle(g).display === "grid"; }), null);
await mq.locator('.pm-group a:has-text("Beslenme Programı")').click(); await mq.waitForTimeout(900);
chk("[mobil] Supplement'ten Beslenme'ye geçilir", /\/panel\/beslenme$/.test(mq.url()), mq.url());
chk("[mobil] ana şeritte sağ ok görünür", (await mq.locator(".strip-ar.r.on").count()) === 1, null);
const sl0 = await mq.locator(".pm-row").evaluate((e) => e.scrollLeft);
await mq.locator(".strip-ar.r").click(); await mq.waitForTimeout(700);
chk("[mobil] ok ile şerit kayar, sol ok çıkar", (await mq.locator(".pm-row").evaluate((e) => e.scrollLeft)) > sl0 && (await mq.locator(".strip-ar.l.on").count()) === 1, null);
chk("[mobil] yatay taşma yok", (await mq.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, null);
if (SHOT) await mq.locator(".menu").first().screenshot({ path: SHOT + "/v34-mobil-menu.png" });
const mqa = await ctxOf(A, { ...devices["iPhone 13"] });
await mqa.goto(BASE + "/uzman"); await mqa.waitForTimeout(1300);
await mqa.locator('nav.menu a:has-text("Forum Yönetimi")').click(); await mqa.waitForTimeout(1200);
chk("[mobil] yönetici sekmeleri satıra sarılır", await mqa.evaluate(() => { const t = document.querySelector(".ftabs"); return !!t && t.scrollWidth <= t.clientWidth + 2; }), null);
const mdesk = await ctxOf(M, { viewport: { width: 1360, height: 900 } });
await mdesk.goto(BASE + "/panel/takviye"); await mdesk.waitForTimeout(1300);
chk("masaüstünde oklar görünmez", (await mdesk.locator(".strip-ar.on").count()) === 0 || !(await mdesk.locator(".strip-ar").first().isVisible()), null);
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

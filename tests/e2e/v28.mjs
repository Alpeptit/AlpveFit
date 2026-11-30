// v28: üye paneli — (1) forum ayarları üyelik kapısı ve foruma git → onayla → ayarlara geri dön, (2) kullanıcı adı kuralları canlı denetim
//      ve değişiklik koşulları, (3) şu anki imza, (4) seviye numarası ve ilerleme, (5) plan bölümleri arası geçiş (Tüm planlar + önceki/sonraki),
//      (6) arkadaş aramada simge ve anlık sonuç, (7) siparişte tarih-saat-dakika-saniye ve zaman çizelgesi, (8) üst çubukta tek toplam sayaç (9+),
//      (9) kişisel bilgiler: doğum tarihi seçimi, "Belirtmek istemiyorum", bölüm sırası, (10) gelişim günlüğü: eksi değer yok, cm/inç,
//      (11) çalışma saatleri: gün listesi kendiliğinden açılmaz, gün adları dil değişince değişir, 24/12 saat çevirici.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v28.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const M = await signup("Panel Uye Sekiz", "pv8m"), F = await signup("Panel Arkadas", "pv8f");
sql(`INSERT INTO member_access (member_id, kind) VALUES ('${M.id}', 'nutrition'), ('${M.id}', 'training') ON CONFLICT DO NOTHING`);

const b = await chromium.launch();
async function ctx(lang = "tr", opt = { viewport: { width: 1360, height: 900 } }) {
  const cx = await b.newContext(opt);
  await cx.addCookies(Object.entries(M.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await cx.addInitScript((l) => { try { localStorage.setItem("avf_lang", l); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} }, lang);
  const q = await cx.newPage(); const errs = []; q.on("pageerror", (e) => errs.push(e.message)); q.errs = errs; return { cx, q };
}
const shot = async (q, name, sel) => { if (!SHOT) return; if (sel) { await q.addStyleTag({ content: "header.top{position:static!important}" }).catch(() => {}); return q.locator(sel).first().screenshot({ path: `${SHOT}/v28-${name}.png` }).catch(() => {}); } await q.screenshot({ path: `${SHOT}/v28-${name}.png`, fullPage: true }); };
let { cx, q } = await ctx();

// ---- (1) üyelik kapısı
await q.goto(BASE + "/panel/forum-ayarlari/imza"); await q.waitForTimeout(1500);
chk("kapı: kurallar onaylanmadan ayarlar yerine üyelik kartı", await q.locator(".fs-gate").isVisible() && (await q.locator(".fs-sec").count()) === 0, await q.locator("main").innerText().catch(() => ""));
chk("kapı: ayar sekmeleri gizli", !(await q.locator(".pbody nav.ktabs[aria-label='Forum ayarları bölümleri']").isVisible().catch(() => false)), null);
chk("kapı: yönlendirme metni ve düğme", (await q.locator(".fs-gate").innerText()).includes("Foruma git ve üyeliği tamamla"), null);
await shot(q, "gate", ".pbody");
await q.locator(".fs-gate a.btn").click(); await q.waitForTimeout(1500);
const age = q.locator("button").filter({ hasText: "18 yaşından büyüğüm, devam et" });
if (await age.count()) { await age.first().click(); await q.waitForTimeout(1500); }
chk("kapı: foruma gidildi, kurallar kartı açık", q.url().endsWith("/forum") && await q.locator(".fo-gate").isVisible(), q.url());
await q.locator(".fo-gate .fo-chk input").first().check(); await q.locator(".fo-gate button.btn").click(); await q.waitForTimeout(1800);
chk("kapı: onaydan sonra forum ayarlarına (aynı sekmeye) geri dönüldü", /\/panel\/forum-ayarlari\/imza$/.test(q.url()) && (await q.locator(".fs-gate").count()) === 0, q.url());
chk("kapı: üyelik kaydedildi", sql(`SELECT rules_accepted_at IS NOT NULL FROM forum_profiles WHERE user_id='${M.id}'`) === "t", null);

// ---- (3) şu anki imza
chk("imza: henüz imza yokken boş durum", await q.locator(".fs-sigempty").isVisible(), null);
await M.c.call("PUT", "/forum/me", { signature: "Disiplin her şeydir." });
await q.reload(); await q.waitForTimeout(1500);
const sig = await q.locator(".fs-sigcur").innerText().catch(() => "");
chk("imza: şu anki imza mesaj altındaki gibi görünür", sig.includes("Disiplin her şeydir.") && sig.includes("@" + M.username), sig);
await shot(q, "imza", ".pbody > div:last-child");

// ---- (2) kullanıcı adı kuralları
await q.goto(BASE + "/panel/forum-ayarlari/profil"); await q.waitForTimeout(1500);
const terms = await q.locator(".fs-unterms").innerText().catch(() => "");
chk("kullanıcı adı: koşullar (şifre, 14 gün, giriş) yazılı", /şifreniz/.test(terms) && /14 günde bir/.test(terms) && /girişte/.test(terms) && /şu an değiştirebilirsiniz/.test(terms), terms);
const un = q.locator(".fs-unf input").first();
await un.fill("a__"); await q.waitForTimeout(150);
const st = async () => q.$$eval(".fs-unchk li", (l) => Object.fromEntries(l.map((x) => [x.dataset.k, x.className])));
let s = await st();
chk("kullanıcı adı: canlı denetim — çift alt çizgi ve sonda alt çizgi hatalı", s.dbl === "bad" && s.end === "bad" && s.start === "ok" && s.len === "ok", s);
await un.fill("yeni.ad" + (Date.now() % 1000)); await q.waitForTimeout(150); s = await st();
chk("kullanıcı adı: kurallara uyan ad tüm maddeleri sağlar", Object.values(s).every((c) => c === "ok"), s);
await q.locator(".fs-unf button[type=submit], .fs-unf .row button").first().click(); await q.waitForTimeout(500);
chk("kullanıcı adı: şifre girilmeden gönderilmez", /mevcut şifrenizi girin/.test(await q.locator(".fs-unf").innerText()), null);
await shot(q, "profil", ".fs-sec:has(.fs-unterms)");

// ---- (4) seviye
await q.goto(BASE + "/panel/forum-ayarlari/seviye"); await q.waitForTimeout(1500);
const lv = await q.locator(".fs-lvh").innerText();
chk("seviye: şu anki seviye, numara ve sonraki seviye", /Şu anki seviyeniz/.test(lv) && /Seviye 1 \/ 8/.test(lv) && /seviyesine \d+ puan kaldı/.test(lv) && await q.locator(".fs-lvbar").isVisible(), lv);
await shot(q, "seviye", ".fs-lvh");

// ---- (5) plan geçişi
await q.goto(BASE + "/panel/beslenme"); await q.waitForTimeout(1500);
chk("planlar: üst sekmelerde ilk sırada Tüm planlar", (await q.locator(".pbody nav.ktabs a").first().innerText()).includes("Tüm planlar"), null);
const pg = await q.locator(".kpager").innerText().catch(() => "");
chk("planlar: altta önceki (genel bakış) ve sonraki bölüm", /Tüm planlar/.test(pg) && /Sonraki bölüm/.test(pg) && /Antrenman/.test(pg), pg);
await q.locator(".kpager .kp-next").click(); await q.waitForTimeout(1200);
chk("planlar: sonraki bölüme geçildi", /\/panel\/antrenman/.test(q.url()) && /Önceki bölüm/.test(await q.locator(".kpager").innerText()), q.url());
await shot(q, "plan", ".pbody > div:last-child");

// ---- (6) arkadaş arama
await q.goto(BASE + "/panel/arkadaslar"); await q.waitForTimeout(1500);
chk("arkadaş arama: kutuda arama simgesi ve yazı korunur", await q.locator(".fr-qw .fr-qi").isVisible() && /Kullanıcı adıyla ara/.test(await q.locator(".fr-qw input").getAttribute("placeholder")), null);
await q.locator(".fr-qw input").fill("pv"); await q.waitForTimeout(200);
chk("arkadaş arama: 3 harften kısa yazınca ipucu", /en az 3 harf/.test(await q.locator(".fr-res").innerText()), null);
await q.locator(".fr-qw input").fill(F.username.slice(0, 6)); await q.waitForTimeout(1200);
chk("arkadaş arama: yazarken sonuç anlık gelir", (await q.locator(".fr-res").innerText()).includes(F.username), await q.locator(".fr-res").innerText());
await shot(q, "arkadas", ".fr-search");

// ---- (7) siparişler
let r = await M.c.call("POST", "/orders", { packageKey: "starter", weeks: 12, consent: true });
const oid = r.body.order && r.body.order.id;
chk("sipariş oluşturuldu", !!oid, r);
r = await M.c.call("POST", `/orders/${oid}/pay/mock`, { outcome: "success" });
sql(`UPDATE orders SET delivery_status='preparing' WHERE id='${oid}'`);
r = await M.c.call("GET", "/orders"); const o = r.body.find((x) => x.id === oid);
chk("sipariş API: teslim durumu ve zamanlar döner", !!o && o.delivery_status === "preparing" && o.paid_at && o.consent_at && "delivered_at" in o, o);
await q.goto(BASE + "/panel/siparisler"); await q.waitForTimeout(1500);
const row = await q.locator(".ordrow").first().innerText();
chk("siparişlerim: sipariş ve ödeme zamanı saat:dakika:saniye ile", /Sipariş:/.test(row) && /Ödeme:/.test(row) && /\d{2}:\d{2}:\d{2}/.test(row), row);
await shot(q, "siparisler", ".pbody > div:last-child");
await q.locator(".ordrow").first().click(); await q.waitForTimeout(1500);
const det = await q.locator(".odet").innerText();
chk("sipariş ayrıntısı: numara, tarihler, teslim durumu, saat dilimi", /Sipariş numarası/.test(det) && /Ödeme tarihi/.test(det) && /Hazırlanıyor/.test(det) && /saat diliminde/.test(det), det);
chk("sipariş ayrıntısı: zaman çizelgesi (oluşturuldu, ödendi, hazırlanıyor tamam; teslim bekliyor)", (await q.locator(".otl li.done").count()) === 3 && (await q.locator(".otl li.todo").count()) === 1, null);
await shot(q, "siparis", ".pbody > div:last-child");

// ---- (8) tek toplam sayaç
sql(`DELETE FROM notifications WHERE user_id='${M.id}'`);
sql(`INSERT INTO notifications (user_id, type, text) SELECT '${M.id}', 'ticket', 'deneme ' || g FROM generate_series(1, 3) g`);
sql(`INSERT INTO notifications (user_id, type, text, data) VALUES ('${M.id}', 'forum', 'forum deneme', '{}')`);
// mesajlaşma seviye ile açılır; sayaç denemesi için iki okunmamış mesaj doğrudan eklenir
sql(`INSERT INTO dm_messages (sender_id, recipient_id, body) VALUES ('${F.id}', '${M.id}', 'merhaba'), ('${F.id}', '${M.id}', 'nasılsın')`);
const dmu = (await M.c.call("GET", "/friends/summary")).body.dmUnread;
await q.goto(BASE + "/panel"); await q.waitForTimeout(1800);
const badge = async () => (await q.locator(".tools .bell .badge").innerText().catch(() => "")).trim();
chk("sayaç: üst çubukta koçluk + forum bildirimleri + mesajlar tek toplam", dmu === 2 && (await badge()) === "6", { dmu, b: await badge() });
await q.locator(".tools .bell button").first().click(); await q.waitForTimeout(800);
chk("sayaç: bildirim penceresinde okunmamış mesaj satırı", /okunmamış mesaj/.test(await q.locator(".bell-pop").innerText()), null);
if (SHOT) await q.screenshot({ path: `${SHOT}/v28-bell.png`, clip: { x: 860, y: 0, width: 500, height: 720 } });
sql(`INSERT INTO notifications (user_id, type, text) SELECT '${M.id}', 'ticket', 'toplu ' || g FROM generate_series(1, 6) g`);
await q.reload(); await q.waitForTimeout(1800);
chk("sayaç: 9'dan fazlası 9+", (await badge()) === "9+", await badge());

// ---- (9) kişisel bilgiler
await q.goto(BASE + "/panel/profil"); await q.waitForTimeout(1600);
const heads = await q.$$eval(".psec .psh b", (l) => l.map((x) => x.textContent));
chk("profil: bölüm sırası", JSON.stringify(heads.slice(0, 9)) === JSON.stringify(["Genel Bilgiler", "Hedefiniz", "Çalışma Saatleri", "Antrenman ve Beslenme Düzeni", "Günlük Ortalama Adım", "Vücut Ölçüleri", "Vücut Formu", "Sağlık ve Sakatlık Durumu", "Kan Tahlili"]), heads);
chk("profil: cinsiyette Belirtmek istemiyorum", await q.locator('.choice [data-v="unspecified"]').isVisible(), null);
chk("profil: yaş yerine doğum tarihi seçimi (gün / ay / yıl)", (await q.locator('select[aria-label="Gün"]').count()) >= 1 && (await q.locator('select[aria-label="Yıl"]').count()) >= 1 && (await q.locator('input[aria-label="Yaş"]').count()) === 0, null);
r = await M.c.call("PUT", "/profile", { gender: "unspecified", birthDate: "1994-05-17", healthConsent: true });
chk("profil: Belirtmek istemiyorum ve doğum tarihi kaydedilir", r.status === 200 && sql(`SELECT gender || ' ' || birth_date FROM member_profiles WHERE user_id='${M.id}'`) === "unspecified 1994-05-17", r);
r = await M.c.call("PUT", "/profile", { gender: "diger" }); chk("profil: tanımsız cinsiyet reddedilir", r.status === 400, r.status);

// ---- (11) çalışma saatleri
const wsec = q.locator(".psec").filter({ hasText: "Çalışma Saatleri" });
await wsec.locator('.ch[data-v="shift"]').click(); await q.waitForTimeout(500);
chk("çalışma saatleri: vardiyalıda gün listesi kendiliğinden açılmaz", await q.locator(".wd-pan").evaluate((d) => !d.classList.contains("open")), null);
await wsec.locator(".wd-btn").click(); await q.waitForTimeout(400);
chk("çalışma saatleri: gün listesi üye açınca açılır", await q.locator(".wd-pan").evaluate((d) => d.classList.contains("open")), null);
await shot(q, "profil-uye", ".pbody > div:last-child");
await cx.close();

// EN: gün adları ve 12 saat
({ cx, q } = await ctx("en"));
await q.goto(BASE + "/panel/profil"); await q.waitForTimeout(1600);
const enTxt = await q.locator(".psec").filter({ hasText: /Working Hours/ }).first().innerText().catch(() => "");
chk("EN: çalışma saatleri başlığı ve AM/PM", /Working Hours/.test(enTxt) && /(AM|PM)/.test(enTxt), enTxt.slice(0, 400));
await q.goto(BASE + "/panel/siparisler"); await q.waitForTimeout(1500);
chk("EN: sipariş satırında Ordered / Paid", /Ordered:/.test(await q.locator(".ordrow").first().innerText()), await q.locator(".ordrow").first().innerText());
chk("sayfa hatası yok", q.errs.length === 0, q.errs);
await cx.close();

// ---- (10) gelişim günlüğü: eksi değer ve cm/inç
({ cx, q } = await ctx());
await q.goto(BASE + "/panel/gelisim"); await q.waitForTimeout(1600);
await q.locator(".jr-more summary").first().click().catch(() => {}); await q.waitForTimeout(200);
const waist = q.locator(".jr-mgrid input").first();
await waist.click(); await q.keyboard.type("-80"); await q.waitForTimeout(100);
chk("günlük: eksi işareti yazılamaz", !(await waist.inputValue()).includes("-") && (await waist.getAttribute("min")) === "0", await waist.inputValue());
await waist.fill("80"); await q.locator(".jr-useg button").filter({ hasText: /inç/ }).click(); await q.waitForTimeout(200);
const inch = Number((await waist.inputValue()).replace(",", "."));
chk("günlük: cm → inç dönüşür", Math.abs(inch - 31.5) < 0.11, inch);
await q.locator(".jr-useg button").filter({ hasText: /^cm$/ }).click(); await q.waitForTimeout(200);
await q.locator(".jr-useg button").filter({ hasText: /inç/ }).click(); await q.waitForTimeout(100);
await q.locator(".jr-useg button").filter({ hasText: /^cm$/ }).click(); await q.waitForTimeout(100);
chk("günlük: inç → cm geri döner", Math.abs(Number((await waist.inputValue()).replace(",", ".")) - 80) < 0.3, await waist.inputValue());
const ic = await q.locator(".jr-sh-ic").boundingBox(), sv = await q.locator(".jr-sh-ic svg").boundingBox();
chk("günlük: paylaşım kilidi kutunun ortasında", ic && sv && Math.abs((ic.x + ic.width / 2) - (sv.x + sv.width / 2)) < 1.5 && Math.abs((ic.y + ic.height / 2) - (sv.y + sv.height / 2)) < 1.5, { ic, sv });
chk("sayfa hatası yok (günlük)", q.errs.length === 0, q.errs);
await cx.close();
await b.close();
finish();

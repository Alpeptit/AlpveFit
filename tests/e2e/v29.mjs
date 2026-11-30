// v29 (yönetim): tek üye listesi ve sayfalama (12), üye ayrıntısı (hesap/güvenlik, koçluk, forum), koçluk hizmeti verme
// (ücretsiz / misafir / harici ödeme + süre; geri alma, süre dolunca kapanma, paketli üyenin erişimi korunur),
// iki adımlı doğrulamayı sıfırlama (yönetici kodu + gerekçe), siparişte 24 saat ve destekte 8 saat sayacı ve aciliyet sıralaması.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v29.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
import { totpCode } from "../../src/utils/totp.js";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Hub Yonetici", "hba"), M = await signup("Hub Uye Bir", "hbm"), P = await signup("Hub Paketli Uye", "hbp"), C = await signup("Hub Uzman", "hbc");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
sql(`UPDATE users SET role='coach', plan_kinds='{nutrition}' WHERE id='${C.id}'`); await enableTotp(C);
const NM = ["Ali", "Can", "Ece", "Ela", "Naz", "Su", "Ada", "Arda", "Efe", "Kaan", "Mert", "Nil", "Ozan"];
const RUN = "hb" + Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 5);
const extra = []; for (let i = 0; i < 13; i++) extra.push(await signup("Sayfa Uye " + NM[i], RUN + "x" + i));

// ---- liste ve sayfalama
let r = await A.c.call("GET", "/admin/members?paged=1&q=" + RUN);
chk("sayfalı liste: sayfa başına 12", r.status === 200 && r.body.rows.length === 12 && r.body.total === 13 && r.body.pages === 2 && r.body.per === 12, [r.body.rows && r.body.rows.length, r.body.total]);
r = await A.c.call("GET", "/admin/members?paged=1&page=2&q=" + RUN); chk("2. sayfada kalan 1 üye", r.body.rows.length === 1 && r.body.page === 2, r.body.page);
r = await A.c.call("GET", "/admin/members?paged=1&page=99&q=" + RUN); chk("taşan sayfa son sayfaya iner", r.body.page === 2, r.body.page);
r = await A.c.call("GET", "/admin/members"); chk("eski biçim (dizi) korunur", Array.isArray(r.body), typeof r.body);
r = await C.c.call("GET", "/admin/members?paged=1"); chk("uzman üye listesine erişemez", [403, 404].includes(r.status), r.status);

// ---- üye ayrıntısı
r = await A.c.call("GET", `/admin/members/${M.id}/overview`);
chk("ayrıntı: hesap, güvenlik, koçluk, forum", r.status === 200 && r.body.member.username === M.username && r.body.security && "totpEnabled" in r.body.security && Array.isArray(r.body.security.logins) && r.body.coaching && r.body.forum, Object.keys(r.body || {}));
sql(`INSERT INTO login_history (user_id, ip_address, user_agent) VALUES ('${M.id}', '203.0.113.77', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Safari/604.1')`);
r = await A.c.call("GET", `/admin/members/${M.id}/overview`);
chk("ayrıntı: son girişler maskeli IP ve cihazla", r.body.security.logins.length >= 1 && r.body.security.logins[0].ip === "203.0.*.*" && r.body.security.logins[0].device === "Safari · iOS", r.body.security.logins[0]);
chk("ayrıntı: gizli alan yok (şifre, TOTP sırrı, yedek kodlar)", !/password_hash|totp_secret|backup_codes"/.test(JSON.stringify(r.body)), null);
chk("ayrıntı görüntüleme denetim kaydına yazılır", sql(`SELECT count(*) FROM audit_log WHERE action='member_overview_view' AND target_id='${M.id}'`) !== "0", null);
r = await C.c.call("GET", `/admin/members/${M.id}/overview`); chk("uzman üye ayrıntısını göremez", [403, 404].includes(r.status), r.status);
r = await A.c.call("GET", `/admin/members/not-a-uuid/overview`); chk("geçersiz kimlik 404", r.status === 404, r.status);

// ---- koçluk hizmeti ver
r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition"], weeks: 4 }); chk("CSRF'siz değil: hizmet verilir (201)", r.status === 201 && r.body.source === "free", r);
const g1 = r.body.id;
chk("hizmetle erişim açılır ve yönetici uzman atanır", sql(`SELECT count(*) FROM member_access WHERE member_id='${M.id}' AND kind='nutrition'`) === "1" && sql(`SELECT count(*) FROM coach_clients WHERE member_id='${M.id}' AND coach_id='${A.id}'`) === "1", null);
const days = Number(sql(`SELECT round(extract(epoch FROM ends_at - now()) / 86400) FROM coaching_grants WHERE id='${g1}'`));
chk("süre 4 hafta (28 gün)", days === 28, days);
chk("üyeye bildirim gider", sql(`SELECT count(*) FROM notifications WHERE user_id='${M.id}' AND type='coaching'`) === "1", null);
r = await M.c.call("GET", "/plans/overview"); chk("üye panelinde hizmet bitişi görünür", r.body.service && r.body.service.endsAt && r.body.kinds.some((k) => k.kind === "nutrition"), r.body);
for (const [b, why] of [[{ source: "x", kinds: ["nutrition"], weeks: 4 }, "geçersiz tür"], [{ source: "guest", kinds: [], weeks: 4 }, "bölümsüz"], [{ source: "guest", kinds: ["nutrition"] }, "süresiz"],
  [{ source: "guest", kinds: ["nutrition"], weeks: 0 }, "0 hafta"], [{ source: "guest", kinds: ["nutrition"], weeks: 105 }, "105 hafta"], [{ source: "guest", kinds: ["nutrition"], endsOn: "2020-01-01" }, "geçmiş tarih"]]) {
  r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, b); chk("hizmet reddedilir: " + why, r.status === 400, r.status);
}
r = await A.c.call("POST", `/admin/members/${C.id}/coaching`, { source: "guest", kinds: ["nutrition"], weeks: 2 }); chk("uzman hesabına hizmet verilmez", r.status === 409, r.status);
r = await C.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "guest", kinds: ["training"], weeks: 2 }); chk("uzman hizmet veremez", [403, 404].includes(r.status), r.status);
const d2 = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "external", kinds: ["training", "nutrition"], endsOn: d2, paymentRef: "HAVALE-42", note: "Elden ödeme" });
const g2 = r.body.id; chk("harici ödeme + bitiş tarihi", r.status === 201 && sql(`SELECT payment_ref FROM coaching_grants WHERE id='${g2}'`) === "HAVALE-42", r);
// geri alma: training yalnız g2'de → kalkar; nutrition g1 ile sürer
r = await A.c.call("DELETE", `/admin/members/${M.id}/coaching/${g2}`);
chk("geri alma: yalnız dayanağı kalmayan bölüm kalkar", r.status === 200 && r.body.dropped.join() === "training" && sql(`SELECT string_agg(kind, ',' ORDER BY kind) FROM member_access WHERE member_id='${M.id}'`) === "nutrition", r.body);
r = await A.c.call("DELETE", `/admin/members/${M.id}/coaching/${g2}`); chk("ikinci geri alma 404", r.status === 404, r.status);
// süre dolması
sql(`UPDATE coaching_grants SET starts_at = now() - interval '30 days', ends_at = now() - interval '1 minute' WHERE id='${g1}'`);
let n = (await (await fetch(BASE + "/__coaching-expire")).json()).n;
chk("süresi dolan hizmet kapanır, planlar görünmeye devam eder (v33)", n >= 1 && sql(`SELECT ended_at IS NOT NULL FROM coaching_grants WHERE id='${g1}'`) === "t" && sql(`SELECT count(*) FROM member_access WHERE member_id='${M.id}'`) === "1", n);
n = (await (await fetch(BASE + "/__coaching-expire")).json()).n; chk("ikinci çalıştırmada tekrar işlenmez", n === 0, n);
// paketli üye: hizmet kapanınca erişim korunur
sql(`INSERT INTO orders (user_id, order_number, buyer_name, buyer_email, package_key, weeks, pharmacology, list_price, subtotal, currency, status, paid_at, plans_due_at, consent_at)
  VALUES ('${P.id}', 'AVF-HB${Date.now() % 100000}', 'x', '${P.email}', 'starter', 12, false, 100, 100, 'TRY', 'paid', now() - interval '2 days', now() - interval '1 day', now())`);
sql(`INSERT INTO member_access (member_id, kind) VALUES ('${P.id}', 'nutrition')`);
r = await A.c.call("POST", `/admin/members/${P.id}/coaching`, { source: "guest", kinds: ["nutrition", "training"], weeks: 1 }); const g3 = r.body.id;
r = await A.c.call("DELETE", `/admin/members/${P.id}/coaching/${g3}`);
chk("etkin paketi olan üyenin erişimi geri almada korunur", r.body.dropped.length === 0 && sql(`SELECT count(*) FROM member_access WHERE member_id='${P.id}'`) === "2", r.body);
chk("hizmet işlemleri denetim kaydında", sql(`SELECT count(*) FROM audit_log WHERE action IN ('coaching_grant','coaching_grant_revoke','coaching_grant_expired') AND target_id IN ('${M.id}','${P.id}')`) >= "5", null);

// ---- 2 adımlı doğrulamayı sıfırla
await enableTotp(M);
r = await A.c.call("POST", `/admin/members/${M.id}/reset-2fa`, { reason: "Telefonunu kaybetti, kimlik doğrulandı" }); chk("2FA sıfırlama kodsuz reddedilir", r.status === 400 && r.body.code === "totp_required", r.body);
r = await A.c.call("POST", `/admin/members/${M.id}/reset-2fa`, { reason: "kısa", token: totpCode(A.secret, Date.now() + 60000) }); chk("2FA sıfırlama gerekçesiz reddedilir", r.status === 400, r.body);
r = await A.c.call("POST", `/admin/members/${C.id}/reset-2fa`, { reason: "Uzman hesabı denemesi yapılıyor", token: totpCode(A.secret, Date.now() + 60000) }); chk("uzman hesabının 2FA'sı sıfırlanamaz", r.status === 409, r.body);
const tv0 = sql(`SELECT token_version FROM users WHERE id='${M.id}'`);
r = await A.c.call("POST", `/admin/members/${M.id}/reset-2fa`, { reason: "Telefonunu kaybetti, kimlik doğrulandı", token: totpCode(A.secret, Date.now() + 30000) });
chk("2FA sıfırlanır, oturumlar kapanır, üyeye bildirim", r.status === 200 && sql(`SELECT totp_enabled FROM users WHERE id='${M.id}'`) === "f" && sql(`SELECT token_version FROM users WHERE id='${M.id}'`) !== tv0
  && sql(`SELECT count(*) FROM notifications WHERE user_id='${M.id}' AND type='security' AND text LIKE 'İki adımlı%'`) === "1", r.body);

// ---- v30: elle verilmiş erişim, hizmet bitince korunur (yalnız hizmetle açılan bölüm kalkar)
const W = extra[1];
r = await A.c.call("PUT", `/admin/members/${W.id}/access`, { kinds: ["training"] }); chk("elle erişim verilir", r.status === 200, r.status);
r = await A.c.call("POST", `/admin/members/${W.id}/coaching`, { source: "guest", kinds: ["training", "nutrition"], weeks: 2 }); const g4 = r.body.id;
chk("hizmet yalnız yeni açtığı bölümü işaretler", sql(`SELECT string_agg(kind || ':' || via_grant, ',' ORDER BY kind) FROM member_access WHERE member_id='${W.id}'`) === "nutrition:true,training:false", null);
sql(`UPDATE coaching_grants SET starts_at = now() - interval '20 days', ends_at = now() - interval '1 minute' WHERE id='${g4}'`);
await fetch(BASE + "/__coaching-expire");
chk("hizmet bitince erişim kalır (v33: planlar görünür)", sql(`SELECT string_agg(kind, ',' ORDER BY kind) FROM member_access WHERE member_id='${W.id}'`) === "nutrition,training", null);
r = await W.c.call("GET", "/checkins"); chk("dönemi biten üye: kontrol formu salt okunur", r.status === 200 && r.body.ended === true && r.body.editable === false, r.body);
r = await W.c.call("PUT", "/checkins/current", { sleepHours: 7, adherenceNutrition: 3, adherenceTraining: 3, energy: 3, hunger: 3, stress: 3 });
chk("dönemi biten üye form gönderemez", r.status === 403 && r.body.code === "coaching_ended", r.body);
r = await W.c.call("GET", "/plans/overview"); chk("genel bakış: dönem bitti bilgisi", r.body.coaching && r.body.coaching.active === false && !!r.body.coaching.endsAt && r.body.kinds.length === 2, r.body.coaching);
// ---- v30: geri alınamaz işlemlerde yöneticinin hatalı kodu kilit merdivenine yazılır
const A2 = await signup("Hub Ikinci Yonetici", "hba2"); sql(`UPDATE users SET role='admin' WHERE id='${A2.id}'`); await enableTotp(A2);
const V = extra[2]; await enableTotp(V);
r = await A2.c.call("POST", `/admin/members/${V.id}/reset-2fa`, { reason: "Telefonunu kaybetti, kimlik doğrulandı", token: "000000" });
chk("hatalı yönetici kodu reddedilir ve sayılır", r.status === 400 && r.body.code === "wrong_code" && sql(`SELECT fail_count FROM rate_limit_state WHERE identifier='verify:${A2.id}' AND action='verification_code'`) === "1", r.body);
r = await A2.c.call("POST", `/admin/members/${V.id}/reset-2fa`, { reason: "Telefonunu kaybetti, kimlik doğrulandı", token: totpCode(A2.secret, Date.now() + 30000) });
chk("doğru kodla işlem yapılır ve sayaç sıfırlanır", r.status === 200 && sql(`SELECT count(*) FROM rate_limit_state WHERE identifier='verify:${A2.id}'`) === "0", r.body);

// ---- siparişlerde aciliyet ve destekte 8 saat
const on = Date.now() % 100000;
const ord = (num, due) => sql(`INSERT INTO orders (user_id, order_number, buyer_name, buyer_email, package_key, weeks, pharmacology, list_price, subtotal, currency, status, paid_at, plans_due_at, consent_at)
  VALUES ('${P.id}', '${num}', 'x', '${P.email}', 'starter', 4, false, 100, 100, 'TRY', 'paid', now() - interval '20 hours', ${due}, now()) RETURNING id`).split("\n")[0];
ord("AVF-U1" + on, "now() + interval '10 hours'"); ord("AVF-U2" + on, "now() + interval '1 hour'"); ord("AVF-U3" + on, "now() - interval '2 hours'");
r = await A.c.call("GET", "/admin/orders?q=AVF-U");
const seq = r.body.filter((o) => o.order_number.endsWith(String(on))).map((o) => o.order_number.slice(0, 6));
chk("siparişler: süresi geçen, sonra en az kalan önce", seq.join() === "AVF-U3,AVF-U2,AVF-U1", seq);
r = await extra[0].c.call("POST", "/tickets", { title: "Birinci destek talebi deneme", subject: "Teknik Sorunlar", message: "Merhaba, bir sorunum var." });
const t1 = r.body.id || (r.body.ticket && r.body.ticket.id);
r = await P.c.call("POST", "/tickets", { title: "İkinci destek talebi deneme", subject: "Teknik Sorunlar", message: "Merhaba, başka bir sorun." });
const t2 = r.body.id || (r.body.ticket && r.body.ticket.id);
sql(`UPDATE tickets SET created_at = now() - interval '7 hours' WHERE id='${t2}'`); sql(`UPDATE ticket_messages SET created_at = now() - interval '7 hours' WHERE ticket_id='${t2}'`);
r = await A.c.call("GET", "/admin/tickets?q=destek%20talebi%20deneme");
const tk = r.body.filter((t) => t.id === t1 || t.id === t2);
chk("destek: 8 saatlik yanıt süresi ve en az kalan üstte", tk.length === 2 && tk[0].id === t2 && Math.abs(Date.parse(tk[1].reply_due_at) - Date.now() - 8 * 36e5) < 120e3, tk.map((t) => [t.ticket_number, t.reply_due_at]));
await A.c.call("POST", `/admin/tickets/${t1}/reply`, { message: "Yanıtımız burada." });
r = await A.c.call("GET", "/admin/tickets?q=destek%20talebi%20deneme"); chk("yanıtlanan talepte sayaç durur", r.body.find((t) => t.id === t1).reply_due_at === null, null);
sql(`UPDATE ticket_messages SET created_at = now() - interval '1 minute' WHERE ticket_id='${t1}'`);
await extra[0].c.call("POST", `/tickets/${t1}/messages`, { message: "Teşekkürler, bir sorum daha var." });
r = await A.c.call("GET", "/admin/tickets?q=destek%20talebi%20deneme"); const due1 = r.body.find((t) => t.id === t1).reply_due_at;
chk("üye yeniden yazınca sayaç yeni mesajdan başlar", due1 && Math.abs(Date.parse(due1) - Date.now() - 8 * 36e5) < 120e3, due1);

// ---- arayüz
const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); return q;
}
const confirmYes = async (q) => { await q.waitForTimeout(250); const y = q.locator(".cdlg button.btn:not(.ghost), [role=dialog] button.btn:not(.ghost)").last(); if (await y.count()) await y.click(); await q.waitForTimeout(900); };
const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1600);
chk("menüde sipariş ve destek sayaçları", /Siparişler\s*\d/.test((await q.locator(".menu").innerText()).replace(/\n/g, " ")), await q.locator(".menu").innerText());
await q.locator('.fbar input[type="search"]').first().fill(RUN); await q.waitForTimeout(1000);
chk("arayüz: 12 satır ve sayfa düğmeleri", (await q.locator("tbody tr").count()) === 12 && (await q.locator(".mpager .pg-b").count()) >= 3, await q.locator("tbody tr").count());
await q.locator('.mpager .pg-b:has-text("2")').click(); await q.waitForTimeout(900);
chk("arayüz: 2. sayfa", (await q.locator("tbody tr").count()) === 1 && /sayfa 2 \/ 2/.test(await q.locator(".row.between .hint").first().innerText()), null);
if (SHOT) await q.screenshot({ path: SHOT + "/v29-uyeler.png", fullPage: true });
await q.locator('.fbar input[type="search"]').first().fill(M.username); await q.waitForTimeout(1000);
await q.locator(`tbody tr:has-text("${M.username}")`).first().click(); await q.waitForTimeout(1500);
chk("satıra tıklayınca ayrıntı açılır (Hesap ve güvenlik)", await q.locator(".hub-h").isVisible() && /Google Authenticator/.test(await q.locator(".hub-sec").innerText()), null);
if (SHOT) await q.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v29-hub-hesap.png" });
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1500);
await q.locator('.gsrc button:has-text("Misafir")').click();
await q.locator('select[aria-label="Süre"]').first().selectOption("8"); await q.waitForTimeout(150);
chk("koçluk: bitiş tarihi anında hesaplanır", /Hizmetin bitişi/.test(await q.locator(".gend").innerText()), await q.locator(".gend").innerText());
await q.locator('button:has-text("Koçluk hizmeti ver")').click(); await confirmYes(q); await q.waitForTimeout(800);
chk("arayüzden misafir koçluğu verilir (8 hafta)", sql(`SELECT source || ' ' || round(extract(epoch FROM ends_at - now()) / 86400) FROM coaching_grants WHERE member_id='${M.id}' AND revoked_at IS NULL AND ended_at IS NULL`) === "guest 56", null);
chk("koçluk: verilen hizmetler listesinde 'Etkin'", /Etkin/.test(await q.locator(".glist").first().innerText()), null);
chk("koçluk: kişisel bilgi ve planlar aynı sayfada", (await q.locator(".pl-form, h3:has-text('Planlar')").count()) >= 1, null);
if (SHOT) await q.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v29-hub-kocluk.png" });
await q.locator('.hub-tabs .ftab:has-text("Forum")').click(); await q.waitForTimeout(1200);
chk("forum sekmesi açılır", /Forum yönetimi/.test(await q.locator(".hub-b").innerText()), null);
// siparişler: canlı sayaç
await q.locator('.menu a:has-text("Siparişler")').click(); await q.waitForTimeout(1500);
const t0 = await q.locator(".acc .cd .cd-t").first().innerText(); await q.waitForTimeout(1300); const t1b = await q.locator(".acc .cd .cd-t").first().innerText();
chk("sipariş sayacı her saniye işler (ss:dd:ss)", /^(\d+ gün )?\d{2}:\d{2}:\d{2}$/.test(t0) && t0 !== t1b, [t0, t1b]);
chk("gecikmiş sipariş kırmızı ve en üstte", (await q.locator(".acc").first().locator(".cd").first().getAttribute("class")).includes("late"), null);
if (SHOT) await q.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v29-siparisler.png" });
await q.locator('.menu a:has-text("Destek Talepleri")').click(); await q.waitForTimeout(1500);
chk("destek listesinde 8 saat sayacı", (await q.locator("tbody .cd").count()) >= 1, null);
if (SHOT) await q.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v29-destek.png" });
const mq = await ctxOf(A, { ...devices["iPhone 13"] });
await mq.goto(BASE + "/uzman"); await mq.waitForTimeout(1500);
await mq.locator('.fbar input[type="search"]').first().fill(M.username); await mq.waitForTimeout(1000);
await mq.locator(`tbody tr:has-text("${M.username}") button:has-text("Ayrıntı")`).click(); await mq.waitForTimeout(1500);
for (const t of ["Hesap", "Koçluk", "Forum"]) { await mq.locator(`.hub-tabs .ftab:has-text("${t}")`).click(); await mq.waitForTimeout(1100); const ov = await mq.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk(`[mobil] ayrıntı ${t}: yatay taşma yok`, ov <= 1, ov); }
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

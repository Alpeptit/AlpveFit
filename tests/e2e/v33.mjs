// v33: dönem bitince planlar görünür (koçluk hizmeti durur), plan değişiklik notu, öğün / supplement saat hatırlatmaları.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v33.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Not Yonetici", "nta"), M = await signup("Not Uye", "ntm"), E = await signup("Biten Uye", "nte"), N = await signup("Planssiz Uye", "ntn");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
let r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "supplement"], weeks: 8 });
r = await A.c.call("POST", `/admin/members/${E.id}/coaching`, { source: "guest", kinds: ["nutrition"], weeks: 1 }); const gE = r.body.id;

// ---- dönem bitince planlar görünür
const meals = [{ title: "Sabah Kahvaltısı", items: [{ food: "egg_whole_m", qty: 3 }] }, { title: "2. Öğün", items: [{ food: "chicken_breast", qty: 200 }] }, { title: "Son Öğün", items: [{ food: "chicken_breast", qty: 150 }] }];
r = await A.c.call("POST", "/admin/plans", { memberId: E.id, kind: "nutrition", title: "Biten plan", startsOn: day(0), endsOn: day(7), data: { meals } });
await A.c.call("POST", `/admin/plans/${r.body.id || r.body.plan.id}/publish`, {});
sql(`UPDATE coaching_grants SET starts_at = now() - interval '8 days', ends_at = now() - interval '1 minute' WHERE id='${gE}'`);
await fetch(BASE + "/__coaching-expire");
r = await E.c.call("GET", "/plans?kind=nutrition"); chk("süre dolunca plan görünmeye devam eder", r.status === 200 && r.body.length === 1, r.body.length);
chk("süre dolunca üyeye açıklayıcı bildirim", sql(`SELECT count(*) FROM notifications WHERE user_id='${E.id}' AND type='coaching' AND text LIKE '%görmeye devam%'`) === "1", null);
r = await E.c.call("GET", "/plans/overview"); chk("genel bakış: dönem bitti", r.body.coaching.active === false, r.body.coaching);
r = await E.c.call("PUT", "/checkins/current", { sleepHours: 7, adherenceNutrition: 3, adherenceTraining: 3, energy: 3, hunger: 3, stress: 3 });
chk("dönemi biten üye kontrol formu gönderemez", r.status === 403 && r.body.code === "coaching_ended", r.body);
x = await (await fetch(BASE + "/__member-reminders")).json();
chk("dönemi biten üyeye haftalık kontrol hatırlatması gitmez", sql(`SELECT count(*) FROM notifications WHERE user_id='${E.id}' AND type='checkin_due'`) === "0", null);
var x;

// ---- plan değişiklik notu
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "Beslenme", startsOn: day(0), endsOn: day(28), data: { meals } });
const np = r.body.id || r.body.plan.id; await A.c.call("POST", `/admin/plans/${np}/publish`, {});
r = await A.c.call("PATCH", `/admin/plans/${np}`, { changeNote: "x".repeat(501) }); chk("uzun değişiklik notu reddedilir", r.status === 400, r.body);
r = await A.c.call("PATCH", `/admin/plans/${np}`, { changeNote: "Kahvaltıya bir yumurta ekledim." });
chk("yalnız not ile güncellenir", r.status === 200 && sql(`SELECT change_note FROM plans WHERE id='${np}'`) === "Kahvaltıya bir yumurta ekledim.", r.body);
chk("bildirimde not yer alır", sql(`SELECT data->>'note' FROM notifications WHERE user_id='${M.id}' AND type='plan_updated' ORDER BY created_at DESC LIMIT 1`) === "Kahvaltıya bir yumurta ekledim.", null);
r = await M.c.call("GET", "/plans?kind=nutrition"); chk("üye planında not ve tarihi", r.body[0].change_note === "Kahvaltıya bir yumurta ekledim." && !!r.body[0].change_note_at, r.body[0]);

// ---- saat hatırlatmaları (API)
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "supplement", title: "Supp", startsOn: day(0), endsOn: day(28),
  data: { items: [{ group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, when: ["morning"] }, { group: "mineral", name: "Magnezyum (Sitrat / Bisglisinat)", amount: 400, unit: "mg", times: 1, when: ["night"] }] } });
const sp = r.body.id || (r.body.plan && r.body.plan.id); chk("supplement planı kaydedilir", !!sp, r.body);
await A.c.call("POST", `/admin/plans/${sp}/publish`, {});
r = await N.c.call("GET", "/plan-reminders"); chk("planı olmayan üye hatırlatma açamaz", r.status === 403, r.body);
r = await M.c.call("GET", "/plan-reminders"); chk("başlangıçta kapalı ve boş", r.status === 200 && r.body.enabled === false && r.body.times.length === 0 && r.body.devices === 0, r.body);
r = await M.c.call("PUT", "/plan-reminders", { enabled: true, times: [{ slot: "meal:0", label: "Sabah Kahvaltısı", time: "25:00" }] }); chk("hatalı saat reddedilir", r.status === 400, r.body);

// ---- tarayıcı: hatırlatma sayfası, değişiklik notu
const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
const u = await ctxOf(M);
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1500);
chk("üye: planın üstünde değişiklik notu", /Bu güncellemede ne değişti\?/.test(await u.locator(".pl-chg").first().innerText()) && /bir yumurta/.test(await u.locator(".pl-chg").first().innerText()), null);
await u.goto(BASE + "/panel/hatirlatmalar"); await u.waitForTimeout(1600);
chk("hatırlatma sayfası: menüde ve 3 öğün + 2 supplement zamanı", (await u.locator('a[href="/panel/hatirlatmalar"]').count()) >= 1 && (await u.locator(".rm-row").count()) === 5, await u.locator(".rm-row").count());
chk("hatırlatma sayfası: cihaz bildirimi uyarısı", (await u.locator(".note").first().count()) === 1, null);
await u.locator(".rm-row").nth(0).locator(".rm-on").check(); await u.locator(".rm-row").nth(0).locator(".rm-t").fill("08:30");
await u.locator('.rm-row:has-text("Sabah supplementleri") .rm-on').check();
await u.locator("#rm-master").check({ force: true });
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v33-hatirlatma.png" });
await u.locator('.rm-card button:has-text("Kaydet")').click(); await u.waitForTimeout(900);
const saved = JSON.parse(sql(`SELECT json_build_object('e', enabled, 't', times)::text FROM plan_reminders WHERE member_id='${M.id}'`) || "null");
chk("hatırlatmalar kaydedilir (saat sıralı)", saved && saved.e === true && saved.t.length === 2 && saved.t[0].time === "08:00" && saved.t[1].time === "08:30" && saved.t[0].slot === "supp:morning", saved);

// ---- gönderim işi
const at = (hm) => new Date(new Date().toISOString().slice(0, 10) + "T" + hm + ":00+03:00").toISOString();
r = await (await fetch(BASE + "/__plan-reminders?at=" + encodeURIComponent(at("08:31")))).json();
chk("cihaz bildirimi açık değilse gönderilmez", r.n === 0, r);
sql(`INSERT INTO push_subscriptions (user_id, endpoint) VALUES ('${M.id}', 'https://fcm.googleapis.com/fcm/send/v33-${Date.now()}')`);
r = await (await fetch(BASE + "/__plan-reminders?at=" + encodeURIComponent(at("08:31")))).json();
chk("saat gelince gönderilir (son 4 dakika penceresi)", r.n === 1 && sql(`SELECT count(*) FROM plan_reminder_sends WHERE member_id='${M.id}' AND slot='meal:0'`) === "1", r);
r = await (await fetch(BASE + "/__plan-reminders?at=" + encodeURIComponent(at("08:32")))).json();
chk("aynı gün aynı saat ikinci kez gitmez", r.n === 0, r);
r = await M.c.call("GET", "/push/latest"); chk("bildirim içeriği: öğün zamanı", r.body.title === "Öğün zamanı" && /Sabah Kahvaltısı/.test(r.body.body) && r.body.url === "/panel/beslenme", r.body);
chk("hatırlatma bildirim listesine yazılmaz", sql(`SELECT count(*) FROM notifications WHERE user_id='${M.id}' AND text LIKE '%saat geldi%'`) === "0", null);
await M.c.call("PUT", "/plan-reminders", { enabled: false, times: saved.t });
sql(`DELETE FROM plan_reminder_sends WHERE member_id='${M.id}'`);
r = await (await fetch(BASE + "/__plan-reminders?at=" + encodeURIComponent(at("08:01")))).json();
chk("kapatılınca gönderilmez", r.n === 0, r);

// ---- yönetici: yayındaki planda değişiklik notu alanı
const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);
await q.locator('input[type="search"]').first().fill(uname); await q.waitForTimeout(900);
await q.locator(`tr:has-text("${uname}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1800);
await q.locator('.acc:has-text("Beslenme") > button').first().click(); await q.waitForTimeout(400);
await q.locator('.acc:has-text("Beslenme") button:has-text("Düzenle")').first().click(); await q.waitForTimeout(1500);
chk("düzenleyici: yayındaki planda değişiklik notu alanı", (await q.locator('.pl-form textarea[id^="chg"]').count()) === 1, null);

const mq = await ctxOf(M, { ...devices["iPhone 13"] });
await mq.goto(BASE + "/panel/hatirlatmalar"); await mq.waitForTimeout(1500);
chk("[mobil] hatırlatma sayfası: yatay taşma yok", (await mq.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, null);
if (SHOT) await mq.screenshot({ path: SHOT + "/v33-mobil.png", fullPage: true });
const ue = await ctxOf(E);
await ue.goto(BASE + "/panel"); await ue.waitForTimeout(1600);
chk("dönemi biten üye: panelde bilgi notu", /Koçluk döneminiz sona erdi/.test(await ue.locator("body").innerText()), null);
await ue.goto(BASE + "/panel/haftalik-kontrol"); await ue.waitForTimeout(1300);
chk("dönemi biten üye: kontrol sayfasında form yok, açıklama var", (await ue.locator(".ck-f").count()) === 0 && /Koçluk döneminiz sona erdi/.test(await ue.locator(".ck-cur").innerText()), null);
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

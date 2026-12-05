// v32: haftalık kontrol hatırlatması (haftada bir), yenileme hatırlatması (7 ve 2 gün kala; üye + yönetici + e-posta),
// antrenman kaydı (API, üye paneli: Kaydet penceresi ve gelişim sayfası; yönetici: üye ayrıntısında kayıt ve kontroller).
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v32.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Kayit Yonetici", "wla"), M = await signup("Kayit Uye", "wlm"), K = await signup("Formlu Uye", "wlk"), N = await signup("Erisimsiz Uye", "wln");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
let r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "training"], weeks: 8 }); const gM = r.body.id;
r = await A.c.call("POST", `/admin/members/${K.id}/coaching`, { source: "guest", kinds: ["nutrition"], weeks: 8 }); const gK = r.body.id;
await K.c.call("PUT", "/checkins/current", { sleepHours: 7, adherenceNutrition: 4, adherenceTraining: 4, energy: 4, hunger: 2, stress: 2 });

// ---- haftalık kontrol hatırlatması
let x = await (await fetch(BASE + "/__member-reminders")).json();
const cnt = (u, t) => sql(`SELECT count(*) FROM notifications WHERE user_id='${u.id}' AND type='${t}'`);
chk("hatırlatma: formu doldurmamış koçluk üyesine gider", cnt(M, "checkin_due") === "1", x);
chk("hatırlatma: formu dolduran ve koçluğu olmayan üyeye gitmez", cnt(K, "checkin_due") === "0" && cnt(N, "checkin_due") === "0", null);
await fetch(BASE + "/__member-reminders");
chk("hatırlatma: aynı hafta ikinci kez gitmez", cnt(M, "checkin_due") === "1", null);

// ---- yenileme hatırlatması
sql(`UPDATE coaching_grants SET ends_at = now() + interval '5 days' WHERE id='${gK}'`);
x = await (await fetch(BASE + "/__member-reminders")).json();
chk("yenileme: 7 gün kala üyeye bildirim", cnt(K, "renewal") === "1" && JSON.parse(sql(`SELECT data::text FROM notifications WHERE user_id='${K.id}' AND type='renewal'`)).stage === "7d", x);
chk("yenileme: yöneticiye bildirim", sql(`SELECT count(*) FROM notifications WHERE user_id='${A.id}' AND type='renewal_admin' AND data->>'memberId'='${K.id}'`) === "1", null);
const mail = await (await fetch(BASE + "/__mails?to=" + encodeURIComponent(K.email))).json();
chk("yenileme: üyeye e-posta", mail && /Koçluk döneminiz \d gün içinde sona eriyor/.test(mail.text || ""), mail && String(mail.text).slice(0, 120));
await fetch(BASE + "/__member-reminders");
chk("yenileme: aynı aşama tekrar gitmez", cnt(K, "renewal") === "1", null);
sql(`UPDATE coaching_grants SET ends_at = now() + interval '30 hours' WHERE id='${gK}'`);
await fetch(BASE + "/__member-reminders");
chk("yenileme: 2 gün kala ikinci hatırlatma", cnt(K, "renewal") === "2", null);
chk("yenileme: dönemi uzun olan üyeye gitmez", cnt(M, "renewal") === "0", null);

// ---- antrenman kaydı (API)
const ex = [{ group: "chest", name: "Bench Press", sets: 3, reps: "8-10" }, { group: "back", name: "Barbell Row", sets: 3, reps: "10" }, { group: "cardio", name: "Eliptik", minutes: 20 }];
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "training", title: "Üst vücut", startsOn: day(0), endsOn: day(30), data: { days: [{ title: "Pazartesi", groups: ["chest", "back", "cardio"], exercises: ex }] } });
const tp = r.body.id || (r.body.plan && r.body.plan.id); chk("antrenman planı kaydedilir", !!tp, r.body);
r = await A.c.call("POST", `/admin/plans/${tp}/publish`, {}); chk("plan yayınlanır", r.status === 200, r.body);
r = await N.c.call("GET", "/workouts"); chk("antrenmanı olmayan üye kayıt açamaz", r.status === 403 && r.body.code === "no_access", r.body);
r = await M.c.call("PUT", "/workouts", { date: day(2), exercise: "Bench Press", sets: [{ weightKg: 60, reps: 10 }] }); chk("ileri tarih reddedilir", r.status === 400, r.body);
r = await M.c.call("PUT", "/workouts", { date: day(-31), exercise: "Bench Press", sets: [{ weightKg: 60, reps: 10 }] }); chk("30 günden eski tarih reddedilir", r.status === 400, r.body);
r = await M.c.call("PUT", "/workouts", { date: day(-7), exercise: "Bench Press", sets: [{ weightKg: 60, reps: 10 }, { weightKg: 60, reps: 9 }, { weightKg: 57.5, reps: 10 }] });
chk("kayıt: 1TM ve hacim hesaplanır", r.status === 200 && r.body.e1rm_kg === 80 && r.body.best_kg === 60 && r.body.volume_kg === 1715, r.body);
r = await M.c.call("PUT", "/workouts", { date: day(-7), exercise: "Bench Press", sets: [{ weightKg: 60, reps: 10 }, { weightKg: 62.5, reps: 8 }] });
chk("aynı gün güncellenir (tek satır)", r.status === 200 && sql(`SELECT count(*) FROM workout_logs WHERE member_id='${M.id}' AND exercise='Bench Press'`) === "1" && r.body.sets.length === 2, r.body);
r = await M.c.call("PUT", "/workouts", { date: day(-3), exercise: "Barbell Row", sets: [{ weightKg: 50, reps: 10 }] });
r = await M.c.call("PUT", "/workouts", { date: day(-3), exercise: "Barbell Row", sets: [] }); chk("boş setle gönderilen kayıt silinir", r.body.deleted === true && sql(`SELECT count(*) FROM workout_logs WHERE member_id='${M.id}' AND exercise='Barbell Row'`) === "0", r.body);
r = await M.c.call("PUT", "/workouts", { date: day(-1), exercise: "Bench Press", sets: [{ weightKg: 65, reps: 8 }] });
r = await N.c.call("GET", `/admin/clients/${M.id}/workouts`); chk("başka üye koç ucunu göremez", [401, 403, 404].includes(r.status), r.status);
r = await A.c.call("GET", `/admin/clients/${M.id}/workouts`); chk("koç üyenin kaydını görür", r.status === 200 && r.body.length === 2, r.body.length);

// ---- tarayıcı
const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
const u = await ctxOf(M);
await u.goto(BASE + "/panel/antrenman"); await u.waitForTimeout(1600);
chk("üye: kuvvet hareketlerinde Kaydet, kardiyoda yok", (await u.locator(".pl-view .wl-btn").count()) === 2, await u.locator(".pl-view .wl-btn").count());
await u.locator('.pl-view li:has-text("Bench Press") .wl-btn').first().click(); await u.waitForTimeout(700);
const dlg = u.locator(".wl-dlg");
chk("pencere: geçen seferin setleri ve tahmini 1TM", /Geçen sefer/.test(await dlg.innerText()) && /65×8/.test(await dlg.innerText()), (await dlg.innerText()).slice(0, 200));
chk("pencere: set sayısı plandan, ağırlık geçen seferden", (await dlg.locator(".wl-row").count()) === 3 && (await dlg.locator(".wl-row input").first().inputValue()) === "65", null);
await dlg.locator(".wl-row").nth(0).locator("input").nth(0).fill("67.5");
await dlg.locator(".wl-row").nth(2).locator("button").click(); await u.waitForTimeout(100);
chk("pencere: set kaldırılır", (await dlg.locator(".wl-row").count()) === 2, null);
if (SHOT) await dlg.screenshot({ path: SHOT + "/v32-kaydet.png" });
await dlg.locator('button:has-text("Kaydet")').last().click(); await u.waitForTimeout(1000);
chk("kayıt bugün için yazılır", sql(`SELECT sets::text FROM workout_logs WHERE member_id='${M.id}' AND exercise='Bench Press' AND log_date=(now() AT TIME ZONE 'Europe/Istanbul')::date`).includes('"w": 67.5'), null);
chk("pencere kapanır", (await u.locator(".wl-dlg").count()) === 0, null);
await u.goto(BASE + "/panel/antrenman-kaydi"); await u.waitForTimeout(1500);
chk("gelişim sayfası: menü, hareket listesi ve grafik", (await u.locator('a[href="/panel/antrenman-kaydi"]').count()) >= 1 && (await u.locator(".wl-it").count()) === 1 && (await u.locator(".wl-det svg.wl-chart path.wl-l").count()) === 1 && (await u.locator(".wl-t tbody tr").count()) === 3, null);
chk("gelişim sayfası: 1TM artışı yeşil", /\+\d/.test(await u.locator(".wl-it em.up").innerText()), null);
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v32-gelisim.png" });
await u.goto(BASE + "/panel/bildirimler"); await u.waitForTimeout(1200);
chk("bildirim: haftalık kontrol hatırlatması kontrol sayfasına götürür", (await u.locator('a[href="/panel/haftalik-kontrol"], [data-href="/panel/haftalik-kontrol"]').count()) >= 1 || /Haftalık kontrol formunuzu doldurma zamanı/.test(await u.locator("body").innerText()), null);

const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);
await q.locator('input[type="search"]').first().fill(uname); await q.waitForTimeout(900);
await q.locator(`tr:has-text("${uname}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1800);
const prog = q.locator(".hub-prog");
chk("yönetici: üye ayrıntısında antrenman kaydı ve grafik", /Bench Press/.test(await prog.innerText()) && (await prog.locator("svg.wl-chart").count()) === 1, (await prog.innerText()).slice(0, 200));
chk("yönetici: üye ayrıntısında haftalık kontroller bölümü", /Haftalık kontroller/.test(await prog.innerText()), null);
if (SHOT) await prog.screenshot({ path: SHOT + "/v32-yonetici.png" });

const mq = await ctxOf(M, { ...devices["iPhone 13"] });
await mq.goto(BASE + "/panel/antrenman-kaydi"); await mq.waitForTimeout(1500);
chk("[mobil] gelişim sayfası: yatay taşma yok", (await mq.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, null);
await mq.goto(BASE + "/panel/antrenman"); await mq.waitForTimeout(1500);
await mq.locator('.pl-view li:has-text("Bench Press") .wl-btn').first().click(); await mq.waitForTimeout(700);
chk("[mobil] kayıt penceresi ekrana sığar", (await mq.evaluate(() => { const d = document.querySelector(".wl-dlg"); return d && d.getBoundingClientRect().width <= innerWidth; })) === true, null);
await mq.keyboard.press("Escape"); await mq.waitForTimeout(300);
chk("[mobil] Esc ile kapanır", (await mq.locator(".wl-dlg").count()) === 0, null);
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

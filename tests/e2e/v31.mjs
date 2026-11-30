// v31: günlük enerji tahmini ve plandaki günlük hedef, haftalık alışveriş listesi, haftalık kontrol formu (üye) ve 24 saatlik inceleme kuyruğu (yönetici).
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v31.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium, devices } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Hedef Yonetici", "tga"), M = await signup("Hedef Uye", "tgm"), N = await signup("Kocluksuz Uye", "tgn");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);

// ---- enerji tahmini (yalnız koç görür)
let r = await M.c.call("PUT", "/profile", { heightCm: 180, weightKg: 80, birthDate: "1995-06-01", gender: "male", stepsRange: "6000-8000", trainingDays: 4, goal: "Yağ Yakımı", mealsPerDay: 3, healthConsent: true });
chk("üye profili kaydedilir", r.status === 200, r.body);
r = await A.c.call("POST", `/admin/members/${M.id}/coaching`, { source: "free", kinds: ["nutrition", "training"], weeks: 4 });
chk("koçluk hizmeti verilir", r.status === 201 || r.status === 200, r.body);
r = await A.c.call("GET", `/admin/clients/${M.id}/profile`);
chk("koç: profilde günlük enerji tahmini (Mifflin–St Jeor)", r.status === 200 && r.body.energy && r.body.energy.bmr > 1700 && r.body.energy.bmr < 1850 && r.body.energy.kcal < r.body.energy.tdee && r.body.energy.missing.length === 0, r.body && r.body.energy);
const E = r.body.energy;
r = await M.c.call("GET", "/profile"); chk("üye kendi profilinde tahmini görmez", r.status === 200 && !("energy" in (r.body || {})), Object.keys(r.body || {}));

// ---- plandaki günlük hedef
const meals = [{ items: [{ food: "chicken_breast", qty: 250 }, { food: "egg_whole_m", qty: 3 }] }, { items: [{ food: "chicken_breast", qty: 200, basis: "cooked" }] }, { items: [{ food: "egg_whole_m", qty: 2 }] }];
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "Hedefli plan", startsOn: day(1), endsOn: day(28), data: { meals, target: { kcal: 3000, p: 100, c: 100, f: 50 } } });
chk("sunucu: makrolarla uyuşmayan hedef reddedilir", r.status === 400 && /uyuşmuyor/.test(r.body.error), r.body);
r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "nutrition", title: "Hedefli plan", startsOn: day(1), endsOn: day(28), data: { meals, target: { kcal: E.kcal, p: E.p, c: E.c, f: E.f } } });
chk("hedefli plan kaydedilir", r.status === 201 || r.status === 200, r.body);
const pid = r.body.id || (r.body.plan && r.body.plan.id);
chk("hedef plan verisinde saklanır", JSON.parse(sql(`SELECT data->>'target' FROM plans WHERE id='${pid}'`) || "null")?.kcal === E.kcal, null);
r = await A.c.call("POST", `/admin/plans/${pid}/publish`, {}); chk("plan yayınlanır", r.status === 200, r.body);

// ---- haftalık kontrol formu (API)
r = await N.c.call("GET", "/checkins"); chk("koçluğu olmayan üye formu açamaz", r.status === 403 && r.body.code === "no_access", r.body);
r = await M.c.call("GET", "/checkins"); chk("üye: bu haftanın formu boş", r.status === 200 && r.body.current === null && r.body.editable === true && /^\d{4}-\d{2}-\d{2}$/.test(r.body.weekStart), r.body);
const wk = r.body.weekStart;
chk("hafta Pazartesi başlar", new Date(wk + "T12:00:00Z").getUTCDay() === 1, wk);
r = await M.c.call("PUT", "/checkins/current", { weightKg: 79.4, sleepHours: 7, adherenceNutrition: 4, adherenceTraining: 9, energy: 3, hunger: 2, stress: 2 });
chk("geçersiz puan reddedilir", r.status === 400, r.body);
r = await M.c.call("PUT", "/checkins/current", { weightKg: 79.4, sleepHours: 7, adherenceNutrition: 4, adherenceTraining: 5, energy: 3, hunger: 2, stress: 2, note: "Pazar günü öğün kaçırdım." });
chk("form gönderilir (201)", r.status === 201 && r.body.weight_kg === 79.4 && r.body.adherence_training === 5, r.body);
r = await M.c.call("PUT", "/checkins/current", { weightKg: 79.2, sleepHours: 7.5, adherenceNutrition: 4, adherenceTraining: 5, energy: 4, hunger: 2, stress: 2, note: "Pazar günü öğün kaçırdım." });
chk("koç yanıtlamadan önce güncellenir (200)", r.status === 200 && r.body.weight_kg === 79.2 && r.body.sleep_hours === 7.5, r.body);
sql(`INSERT INTO checkins (member_id, week_start, weight_kg, adherence_nutrition, adherence_training, sleep_hours, energy, hunger, stress, reviewed_at, coach_reply)
  VALUES ('${M.id}', '${wk}'::date - 7, 80.1, 3, 4, 6.5, 3, 3, 3, now() - interval '6 days', 'Geçen hafta iyi gidiyor.')`);
r = await A.c.call("GET", "/admin/checkins/summary"); chk("yönetici: bekleyen form sayısı", r.status === 200 && r.body.open >= 1, r.body);
r = await A.c.call("GET", "/admin/checkins?status=open"); const mine = r.body.rows.find((x) => x.member_id === M.id);
chk("kuyruk: 24 saatlik süre ve önceki haftaya göre kilo", mine && Math.abs(Date.parse(mine.due_at) - Date.parse(mine.created_at) - 24 * 36e5) < 1000 && mine.prev_weight_kg === 80.1, mine);
r = await M.c.call("GET", "/admin/checkins"); chk("üye yönetici kuyruğunu göremez", [401, 403, 404].includes(r.status), r.status);

// ---- tarayıcı: yönetici kuyruğu ve yanıt, üye paneli
const b = await chromium.launch(); const errs = [];
async function ctxOf(p, o) {
  const c = await b.newContext(o || { viewport: { width: 1360, height: 900 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { try { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); } catch (e) {} });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); q.on("dialog", (d) => d.accept()); return q;
}
const u = await ctxOf(M);
await u.goto(BASE + "/panel/beslenme"); await u.waitForTimeout(1600);
chk("üye: günlük toplamın yanında hedefe göre fark", (await u.locator(".pl-view .pl-tgd .tg-c").count()) === 4 && /Hedefe göre/.test(await u.locator(".pl-view .pl-tgd").first().innerText()), null);
chk("üye: haftalık alışveriş listesi (kapalı gelir)", (await u.locator('.pl-view .pl-fold.shut:has-text("Haftalık alışveriş listesi")').count()) === 1, null);
await u.locator('.pl-view .pl-fold:has-text("Haftalık alışveriş listesi") .pl-fh').click(); await u.waitForTimeout(200);
const shop = await u.locator('.pl-view .pl-fold:has-text("Haftalık alışveriş listesi")').innerText();
// tavuk: 250 g çiğ + 200 g haşlanmış (çiğ karşılığı 200/0,74 ≈ 270 g) = ≈ 520 g/gün × 7 ≈ 3,64 kg ; yumurta 5/gün × 7 = 35 adet
chk("alışveriş listesi: haşlanmış çiğe çevrilir, 7 günle çarpılır", /Tavuk Göğüs/.test(shop) && /3,6\d kg/.test(shop) && /35 adet/.test(shop), shop.slice(0, 300));
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v31-uye-beslenme.png" });

await u.goto(BASE + "/panel/haftalik-kontrol"); await u.waitForTimeout(1400);
chk("üye: menüde Haftalık Kontrol ve gönderilmiş form", (await u.locator('a[href="/panel/haftalik-kontrol"]').count()) >= 1 && /Gönderildi/.test(await u.locator(".ck-cur .ck-st").innerText()), null);
chk("üye: form önceki yanıtlarla dolu", (await u.locator("#ck-w").inputValue()) === "79.2" && (await u.locator('.ck-q[data-q="energy"] button.on').innerText()) === "4", null);
chk("üye: önceki hafta koç yanıtıyla listelenir", (await u.locator(".ck-hist .ck-old").count()) === 1, null);
if (SHOT) await u.locator(".pbody > div:last-child").screenshot({ path: SHOT + "/v31-uye-kontrol.png" });

const q = await ctxOf(A);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1500);
chk("yönetici: menüde Haftalık Kontroller ve sayaç rozeti", /Haftalık Kontroller/.test(await q.locator("nav.menu").innerText()) && (await q.locator('nav.menu a:has-text("Haftalık Kontroller") .badge').count()) === 1, null);
await q.locator('nav.menu a:has-text("Haftalık Kontroller")').click(); await q.waitForTimeout(1300);
const item = q.locator('.acc:has-text("Hedef Uye")').first();
chk("kuyruk: başlıkta sayaç", (await item.locator("button .cd").count()) === 1, null);
await item.locator("button").first().click(); await q.waitForTimeout(500);
chk("kuyruk: kilo farkı ve not görünür", /−0,9 kg|-0,9 kg/.test(await item.innerText()) && /öğün kaçırdım/.test(await item.innerText()), (await item.innerText()).slice(0, 300));
await item.locator("textarea").fill("Harika gidiyorsun; pazar günü için öğünü önceden hazırla.");
await item.locator('button:has-text("Yanıtla ve incelendi say")').click(); await q.waitForTimeout(1300);
chk("yanıt kaydedilir, form kilitlenir", sql(`SELECT reviewed_at IS NOT NULL AND coach_reply LIKE 'Harika%' FROM checkins WHERE member_id='${M.id}' AND week_start='${wk}'`) === "t", null);
chk("üyeye bildirim gider", sql(`SELECT count(*) FROM notifications WHERE user_id='${M.id}' AND type='checkin'`) === "1", null);
chk("yanıt denetim kaydına yazılır", sql(`SELECT count(*) FROM audit_log WHERE action='checkin_review' AND target_id='${M.id}'`) === "1", null);
r = await A.c.call("POST", `/admin/checkins/${mine.id}/review`, { reply: "tekrar" }); chk("aynı form iki kez yanıtlanamaz", r.status === 409, r.body);
r = await M.c.call("PUT", "/checkins/current", { weightKg: 70, sleepHours: 7, adherenceNutrition: 1, adherenceTraining: 1, energy: 1, hunger: 1, stress: 1 });
chk("incelenen form değiştirilemez (409)", r.status === 409 && r.body.code === "reviewed", r.body);

// ---- yönetici: beslenme düzenleyicisinde hedef kartı
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
const uname = sql(`SELECT username FROM users WHERE id='${M.id}'`);
await q.locator('input[type="search"]').first().fill(uname); await q.waitForTimeout(900);
await q.locator(`tr:has-text("${uname}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1500);
await q.locator('button:has-text("Yeni plan")').first().click(); await q.waitForTimeout(700);
await q.locator(".pl-form select").first().selectOption("nutrition"); await q.waitForTimeout(1200);
const card = q.locator(".pl-tgt");
chk("düzenleyici: tahmini ihtiyaç kartı", (await card.count()) === 1 && /Bazal 1\.775 kcal/.test(await card.innerText()), (await card.innerText()).slice(0, 200));
chk("düzenleyici: hedef kapalıyken alanlar pasif", await card.locator(".tg-in input").first().isDisabled(), null);
await card.locator('button:has-text("Tahmini değerleri kullan")').click(); await q.waitForTimeout(200);
chk("düzenleyici: tahmin hedefe yazılır, toplamda fark çıkar", (await card.locator(".tg-on").isChecked()) && (await card.locator(".tg-in input").first().inputValue()) === String(E.kcal) && (await q.locator(".pl-form .pl-total .pl-tgd .tg-c").count()) === 4, null);
await card.locator(".tg-in input").nth(1).fill("400"); await q.waitForTimeout(150);
chk("düzenleyici: makrolar kaloriyle uyuşmazsa uyarı", await card.locator("small.bad").count() === 1, null);
if (SHOT) await card.screenshot({ path: SHOT + "/v31-hedef.png" });

const mq = await ctxOf(M, { ...devices["iPhone 13"] });
await mq.goto(BASE + "/panel/haftalik-kontrol"); await mq.waitForTimeout(1500);
chk("[mobil] kontrol: yatay taşma yok ve koç yanıtı görünür", (await mq.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1 && /Harika gidiyorsun/.test(await mq.locator(".ck-cur").innerText()), null);
if (SHOT) await mq.screenshot({ path: SHOT + "/v31-mobil-kontrol.png", fullPage: true });
chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

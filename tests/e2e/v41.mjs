// v41: Bugün ekranı, canlı antrenman modu, sade menü (Bugün / Planlarım / Gelişimim / Hesabım), Gelişimim özeti,
// koç için "Dikkat gereken üyeler" ve üye zaman çizelgesi.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v41.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");

const A = await signup("Bugun Yonetici", "bua"), C = await signup("Bugun Uzman", "buc"), M = await signup("Bugun Uye", "bum"), Q = await signup("Sessiz Bugun", "buq"), X = await signup("Baska Uye", "bux");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
sql(`UPDATE users SET role='coach', plan_kinds='{training}' WHERE id='${C.id}'`); await enableTotp(C);
for (const u of [M, Q, X]) for (const k of ["nutrition", "training", "supplement"]) sql(`INSERT INTO member_access (member_id, kind, granted_at) VALUES ('${u.id}', '${k}', now() - interval '40 days') ON CONFLICT DO NOTHING`);
sql(`INSERT INTO coach_clients (coach_id, member_id, delivery) VALUES ('${C.id}', '${M.id}', 'online'), ('${C.id}', '${Q.id}', 'online')`);
// tarihler İstanbul gününe göre (sunucu "bugün"ü İstanbul saatiyle hesaplar; UTC ile gece 21.00–24.00 arası bir gün kayardı)
const trToday = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
const day = (k) => new Date(Date.parse(trToday + "T12:00:00Z") + k * 864e5).toISOString().slice(0, 10);
const W = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const todayW = W[(new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }) + "T12:00:00Z").getUTCDay() + 6) % 7];
const otherW = todayW === "Pazartesi" ? "Salı" : "Pazartesi";
const P = (U, kind, data, endsOn) => A.c.call("POST", "/admin/plans", { memberId: U.id, kind, title: kind, startsOn: day(0), endsOn: endsOn || day(56), data });
const pub = async (r) => r.body.id ? (await A.c.call("POST", `/admin/plans/${r.body.id}/publish`, {})).status : r.status;
const meals = [{ items: [{ food: "oats", qty: 60 }] }, { items: [{ food: "rice_basmati", qty: 80 }, { food: "chicken_breast", qty: 200 }] }];
const ex = (name, o) => Object.assign({ group: "chest", name, sets: 3, reps: "8" }, o || {});
const TR = (U, end) => P(U, "training", { days: [{ title: todayW, groups: ["chest"], exercises: [ex("Bench Press", { sets: 2 }), ex("Dumbbell Fly", { ss: "A", sets: 2 }), ex("Dumbbell Press", { ss: "A", sets: 2 })] },
  { title: otherW, groups: ["legs"], exercises: [ex("Back Squat", { group: "legs" }), ex("Leg Press", { group: "legs" }), ex("Leg Extension", { group: "legs" })] }] }, end);
chk("beslenme planı yayınlanır", (await pub(await P(M, "nutrition", { target: { kcal: 1900, p: 170, c: 180, f: 55 }, days: W.map((t) => ({ title: t, meals, note: "" })) }))) === 200);
chk("antrenman planı yayınlanır", (await pub(await TR(M))) === 200);
chk("supplement planı yayınlanır", (await pub(await P(M, "supplement", { items: [{ group: "creatine", name: "Kreatin Monohidrat", amount: 5, unit: "g", times: 1, state: "any", when: ["morning"], days: [], note: "" }] }))) === 200);
chk("sessiz üyenin planı 3 gün içinde biter", (await pub(await TR(Q, day(3)))) === 200);
await M.c.call("PUT", "/workouts", { date: day(-7), exercise: "Bench Press", sets: [{ weightKg: 60, reps: 8 }, { weightKg: 60, reps: 8 }] });
await M.c.call("PUT", "/workouts", { date: day(-14), exercise: "Bench Press", sets: [{ weightKg: 57.5, reps: 8 }] });
await Q.c.call("PUT", "/workouts", { date: day(-20), exercise: "Back Squat", sets: [{ weightKg: 60, reps: 5 }] });
sql(`INSERT INTO checkins (member_id, week_start, weight_kg, adherence_nutrition, adherence_training, sleep_hours, energy, hunger, stress, created_at, reviewed_at)
     VALUES ('${M.id}', date_trunc('week', now() AT TIME ZONE 'Europe/Istanbul')::date - 7, 80.4, 4, 5, 7, 4, 3, 2, now() - interval '5 days', now() - interval '4 days')`);
for (const [d, w, waist] of [[-21, 81.6, 88], [-10, 80.9, null], [-2, 80.2, 86]]) await M.c.call("PUT", "/journal/entries", { date: day(d), weight: w, waist: waist === null ? undefined : waist });

// ---- API: dikkat gereken üyeler
let r = await C.c.call("GET", "/admin/attention");
const qa = (r.body || []).find((x) => x.id === Q.id), ma = (r.body || []).find((x) => x.id === M.id);
chk("uzman: dikkat listesi açılır", r.status === 200 && Array.isArray(r.body), r.body);
chk("sessiz üye listede: 20 gündür kayıt yok, plan 3 gün içinde bitiyor", qa && qa.flags.find((f) => f.c === "wl_days").n === 20 && qa.flags.find((f) => f.c === "plan_soon").n === 3, qa);
chk("uzman haftalık kontrol durumunu görmez (formlar yalnız yöneticide)", qa && !qa.flags.some((f) => f.k === "checkin"), qa);
chk("düzenli üye listede yok", !ma, ma);
chk("uzman başka koçun / atanmamış üyesini görmez", !r.body.some((x) => x.id === X.id), null);
chk("liste metin değil kod döner (dil arayüzde seçilir)", qa && qa.flags.every((f) => f.c && !f.text), qa);
r = await A.c.call("GET", "/admin/attention");
chk("yönetici tüm üyeleri görür (atanmamış üye dahil)", r.status === 200 && r.body.some((x) => x.id === X.id), null);
chk("yönetici: hiç kontrol göndermeyen üye işaretlenir", r.body.find((x) => x.id === Q.id).flags.some((f) => f.c === "ck_never"), null);
r = await M.c.call("GET", "/admin/attention");
chk("üye dikkat listesine erişemez", r.status === 403 || r.status === 404, r.status);

// ---- API: zaman çizelgesi
r = await A.c.call("GET", `/admin/clients/${M.id}/timeline`);
chk("yönetici zaman çizelgesi: kontrol, yanıt, rekor ve plan olayları", r.status === 200 && ["checkin", "reply", "pr", "plan", "training"].every((k) => r.body.some((e) => e.k === k)), r.body);
r = await C.c.call("GET", `/admin/clients/${M.id}/timeline`);
chk("uzman zaman çizelgesi: rekor ve plan var, haftalık kontrol yok", r.status === 200 && ["pr", "plan", "training"].every((k) => r.body.some((e) => e.k === k)) && !r.body.some((e) => e.k === "checkin" || e.k === "reply"), r.body);
chk("paylaşılmamış günlük: ölçü olayı yok", !r.body.some((e) => e.k === "body"), null);
const pr = r.body.find((e) => e.k === "pr");
chk("rekor: tahmini 1TM 76 kg (önceki 72,8)", pr && pr.d.m === "e1rm" && pr.d.v === 76 && Math.abs(pr.d.prev - 72.83) < 0.01, pr);
chk("olaylar yeniden eskiye sıralı", r.body.every((e, i, a) => !i || a[i - 1].at >= e.at), null);
sql(`UPDATE users SET journal_share_coach = true, journal_shared_at = now() WHERE id='${M.id}'`);
r = await C.c.call("GET", `/admin/clients/${M.id}/timeline`);
const bodies = r.body.filter((e) => e.k === "body");
chk("paylaşınca kilo/bel olayları ve değişim gelir", bodies.length === 3 && bodies[0].d.w === 80.2 && bodies[0].d.diff === -0.7 && bodies[0].d.waist === 86, bodies);
chk("uzman atanmamış üyenin zaman çizelgesini göremez (404)", (await C.c.call("GET", `/admin/clients/${X.id}/timeline`)).status === 404);
chk("geçersiz kimlik 404", (await C.c.call("GET", "/admin/clients/abc/timeline")).status === 404);
chk("görüntüleme denetim kaydına yazılır", Number(sql(`SELECT count(*) FROM audit_log WHERE action='member_timeline_view' AND target_id='${M.id}'`)) >= 2, null);

// ---- arayüz
const b = await chromium.launch();
async function page(U, vw) {
  const c = await b.newContext({ viewport: { width: vw || 1360, height: 950 }, hasTouch: !!vw });
  await c.addCookies(Object.entries(U.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { if (!localStorage.getItem("avf_lang")) localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); });
  const p = await c.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message)); return p;
}
const u = await page(M);
await u.goto(BASE + "/panel"); await u.waitForSelector(".td", { timeout: 15000 }); await u.waitForTimeout(600);
chk("Bugün: başlık ve kartlar (beslenme, antrenman, supplement, haftalık kontrol)", (await u.locator(".td h2").innerText()) === "Bugün" && (await u.locator(".td-card").count()) >= 4, null);
const tdText = await u.locator(".td").innerText();
chk("Bugün: günün antrenmanı ve hareketleri listelenir", tdText.includes(todayW) && tdText.includes("Bench Press") && tdText.includes("Dumbbell Fly"), tdText.slice(0, 400));
chk("Bugün: supplement satırı", tdText.includes("Kreatin Monohidrat"), null);
const cb = u.locator('.td input[type="checkbox"]').first();
await cb.check(); await u.reload(); await u.waitForSelector(".td"); await u.waitForTimeout(500);
chk("supplement 'alındı' işareti yenilemeden sonra korunur", await u.locator('.td input[type="checkbox"]').first().isChecked(), null);

// menü
const menuHrefs = await u.locator("nav a[href^='/panel']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
chk("menü: Bugün / Planlarım / Gelişimim / Hesabım", ["/panel", "/panel/planlarim", "/panel/gelisimim", "/panel/hesabim"].every((x) => menuHrefs.includes(x)), menuHrefs);
chk("menü: alt bağlantılar korunur (asistan, antrenman kaydı, siparişler)", ["/panel/asistan", "/panel/antrenman-kaydi", "/panel/siparisler"].every((x) => menuHrefs.includes(x)), menuHrefs);

// canlı mod
await u.locator(".td-go").click(); await u.waitForSelector(".lw .lw-set", { timeout: 8000 });
chk("canlı mod açılır: ilk hareket Bench Press", (await u.locator(".lw").innerText()).includes("Bench Press"), null);
await u.locator(".lw-set").first().locator("input").first().fill("62.5");
await u.locator(".lw-set").first().locator("input").nth(1).fill("8");
await u.locator(".lw-ok").first().click(); await u.waitForTimeout(400);
chk("set tamamlanınca dinlenme sayacı başlar", await u.locator(".lw-rest").isVisible(), null);
await u.locator('button:has-text("Dinlenmeyi bitir")').click(); await u.waitForTimeout(200);
await u.locator(".lw-set").nth(1).locator("input").first().fill("62.5");
await u.locator(".lw-set").nth(1).locator("input").nth(1).fill("7");
await u.locator(".lw-ok").nth(1).click(); await u.waitForTimeout(300);
const rb = u.locator('button:has-text("Dinlenmeyi bitir")'); if (await rb.count()) await rb.click();
await u.locator(".lw-next").click(); await u.waitForTimeout(1200);
r = await M.c.call("GET", "/workouts");
const today = r.body.rows.find((x) => x.exercise === "Bench Press" && x.log_date === r.body.today);
chk("canlı mod setleri Antrenman Kaydı'na yazar (62,5×8, 62,5×7)", today && today.sets.length === 2 && today.sets[0].w === 62.5 && today.sets[1].r === 7, today);
chk("süper set notu ikinci harekette görünür", (await u.locator(".lw").innerText()).includes("Süper set"), null);
await u.locator(".lw-set").first().locator("input").first().fill("14");
await u.locator(".lw-ok").first().click(); await u.waitForTimeout(300);
chk("süper sette set sonrası dinlenme yok", !(await u.locator(".lw-rest").isVisible()), null);
await u.locator('.lw-top button[aria-label="Antrenmandan çık"]').click(); await u.waitForTimeout(400);
chk("kaydedilmemiş set varken çıkarken onay sorulur", (await u.locator(".cdlg").count()) === 1, null);
await u.locator(".cdlg button", { hasText: "Kaydet ve çık" }).click(); await u.waitForTimeout(1200);
chk("çıkınca Bugün'de 'Kaldığın yerden devam et' görünür", (await u.locator(".td-go").innerText()).includes("Kaldığın yerden devam et"), await u.locator(".td-go").innerText());
chk("Bugün: tamamlanan hareket işaretlenir", (await u.locator(".td").innerText()).includes("62,5×8"), null);

// Gelişimim, Hesabım
await u.goto(BASE + "/panel/gelisimim"); await u.waitForSelector(".gr-card", { timeout: 15000 }); await u.waitForTimeout(400);
const gt = await u.locator("main").innerText();
chk("Gelişimim: kilo, rekor ve haftalık kontrol kartları", (await u.locator(".gr-card").count()) === 3 && gt.includes("Kilo ve ölçüler") && gt.includes("Kişisel rekorlar") && gt.includes("Haftalık kontroller"), null);
chk("Gelişimim: son kilo 80,2 kg, başlangıçtan beri −1,4 kg", gt.includes("80,2 kg") && gt.includes("−1,4 kg"), gt.slice(0, 600));
chk("Gelişimim: bugünkü Bench Press rekoru listelenir", (await u.locator(".gr-prs li").first().innerText()).includes("Bench Press"), null);
chk("Gelişimim: kilo grafiği çizilir", (await u.locator(".gr-w svg.wl-chart").count()) === 1, null);
await u.goto(BASE + "/panel/hesabim"); await u.waitForSelector(".hub-card");
chk("Hesabım: 5 bağlantı kartı", (await u.locator(".hub-card").count()) === 5, null);
await u.goto(BASE + "/panel/planlarim"); await u.waitForTimeout(1500);
chk("Planlarım: Bugün özeti olmadan planlar", (await u.locator(".td").count()) === 0 && (await u.locator("main").innerText()).includes("Antrenman"), null);
chk("üye sayfalarında hata yok", u.errs.length === 0, u.errs);

// mobil
const mu = await page(M, 390);
await mu.goto(BASE + "/panel"); await mu.waitForSelector(".td"); await mu.waitForTimeout(600);
chk("mobil: Bugün yatay taşma yok", await mu.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), null);
await mu.goto(BASE + "/panel/gelisimim"); await mu.waitForSelector(".gr-card"); await mu.waitForTimeout(400);
chk("mobil: Gelişimim yatay taşma yok", await mu.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), null);
chk("mobil: grafik dar ekran ölçüsüyle çizilir", (await mu.locator(".gr-w svg.wl-chart").getAttribute("viewBox")) === "0 0 360 230", null);

// koç arayüzü
const cp = await page(C);
await cp.goto(BASE + "/uzman"); await cp.waitForSelector(".att", { state: "visible", timeout: 15000 });
const at = await cp.locator(".att").innerText();
chk("uzman: 'Dikkat gereken üyeler' paneli ve açıklamalar", at.includes("Sessiz Bugun") && at.includes("20 gündür antrenman kaydı yok") && at.includes("Planların süresi 3 gün içinde doluyor") && !at.includes("Hiç haftalık kontrol") && !at.includes("Bugun Uye"), at);
await cp.goto(BASE + "/uzman"); await cp.waitForSelector(".att", { state: "visible" });
await cp.locator("button", { hasText: "Bugun Uye" }).first().click(); await cp.waitForTimeout(1200);
await cp.locator(".acc button", { hasText: "Zaman çizelgesi" }).click(); await cp.waitForSelector(".tl-i", { timeout: 8000 });
chk("uzman: üye sayfasında zaman çizelgesi açılır", (await cp.locator(".tl-i").count()) >= 6 && (await cp.locator(".tl").first().innerText()).includes("Kişisel rekor: Bench Press"), null);
await cp.locator(".ftab", { hasText: "Ölçü" }).click(); await cp.waitForTimeout(200);
chk("zaman çizelgesi: tür filtresi (yalnız ölçüler)", (await cp.locator(".tl-i").count()) === 3 && (await cp.locator(".tl-i.k-body").count()) === 3, null);
const ap = await page(A);
await ap.goto(BASE + "/uzman"); await ap.waitForSelector(".att", { state: "visible", timeout: 15000 });
await ap.locator(".att-i", { hasText: "Sessiz Bugun" }).click(); await ap.waitForSelector(".tl-i, .hub-b .state", { timeout: 8000 });
chk("yönetici: dikkat listesinden üyeye tıklayınca Zaman çizelgesi sekmesi açılır", (await ap.locator(".hub-tabs .ftab.on").innerText()).includes("Zaman çizelgesi"), null);
await ap.evaluate(() => localStorage.setItem("avf_lang", "en")); await ap.reload(); await ap.waitForSelector(".att", { state: "visible", timeout: 15000 });
const ate = await ap.locator(".att").innerText();
chk("İngilizce: dikkat açıklamaları çevrilir", ate.includes("Members needing attention") && ate.includes("Has never sent a weekly check-in"), ate.slice(0, 300));
chk("koç sayfalarında hata yok", cp.errs.length === 0 && ap.errs.length === 0, cp.errs.concat(ap.errs));
await b.close();
finish();

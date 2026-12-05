// v40: antrenman kaydı — doğru hesaplar (1 tekrar = ağırlık, 12+ tekrar / vücut ağırlığı → 1TM yok, 0,25 kg adımlar korunur), RPE,
// "Ağırlık Takibi" kayıtlarının taşınması (migrate-v35), etkileşimli gelişim paneli (ölçü / aralık / rekor / imleç), koç görünümü.
//   PWPATH=$(npm root -g) node --import ./tools/authsim/register.mjs tests/e2e/v40.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { signup, enableTotp, sql, chk, finish, BASE } from "./lib.mjs";
const require = createRequire(process.env.PWPATH ? process.env.PWPATH + "/" : import.meta.url);
const { chromium } = require(process.env.PWPATH ? process.env.PWPATH + "/playwright" : "playwright");
const SHOT = process.env.SHOT || "";

const A = await signup("Kayit Yonetici", "kya"), M = await signup("Kayit Uye", "kym");
sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
sql(`INSERT INTO member_access (member_id, kind) VALUES ('${M.id}', 'training') ON CONFLICT DO NOTHING`);
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const ex = (name, o) => Object.assign({ group: "chest", name, sets: 3, reps: "8-10" }, o || {});
let r = await A.c.call("POST", "/admin/plans", { memberId: M.id, kind: "training", title: "Program", startsOn: day(0), endsOn: day(56), data: { days: [{ title: "Pazartesi", groups: ["chest"], exercises: [ex("Bench Press"), ex("Dumbbell Fly"), ex("Dumbbell Press")] }] } });
chk("antrenman programı yayımlanır", r.status === 201, r.body);

// ---- API: hesaplar
const put = (d, exn, sets, o) => M.c.call("PUT", "/workouts", Object.assign({ date: day(d), exercise: exn, sets }, o || {}));
r = await put(-1, "Bench Press", [{ weightKg: 100, reps: 1 }]);
chk("1 tekrarlık set: tahmini 1TM = kaldırılan ağırlık (103,3 değil)", r.status === 200 && r.body.e1rm_kg === 100, r.body);
r = await put(-2, "Leg Extension", [{ weightKg: 50, reps: 15 }]);
chk("12'den fazla tekrar: 1TM hesaplanmaz (null, 0 değil)", r.status === 200 && r.body.e1rm_kg === null && r.body.best_kg === 50, r.body);
r = await put(-3, "Barfiks", [{ weightKg: 0, reps: 8 }], { rpe: 8 });
chk("vücut ağırlığı: 1TM yok, RPE kaydedilir", r.status === 200 && r.body.e1rm_kg === null && r.body.rpe === 8, r.body);
r = await put(-4, "Dumbbell Press", [{ weightKg: 22.25, reps: 10 }]);
chk("0,25 kg adım yuvarlanmaz (22,25)", r.status === 200 && r.body.best_kg === 22.25 && r.body.e1rm_kg === 29.67, r.body);
r = await put(-4, "Dumbbell Press", [{ weightKg: 22.25, reps: 10 }], { rpe: 11 });
chk("RPE 1–10 dışı reddedilir", r.status === 400, r.body);
r = await M.c.call("GET", "/workouts");
chk("kayıt listesiyle birlikte programdaki hareketler döner", r.status === 200 && r.body.exercises.some((e) => e.name === "Bench Press"), r.body.exercises);

// ---- migrate-v35: eski "Ağırlık Takibi" kaydı taşınır (aynı gün aynı hareket varsa dokunulmaz) — taşıma sorgusu yeniden çalıştırılarak denenir
const W = await signup("Eski Kayit", "kyw");
sql(`INSERT INTO weight_logs (member_id, exercise, muscle, logged_on, weight_kg, reps, sets, rpe, note) VALUES
  ('${W.id}', 'Squat', 'legs', '${day(-10)}', 100, 5, 3, 8, 'iyi'), ('${W.id}', 'Squat', 'legs', '${day(-10)}', 90, 8, 1, 7, ''),
  ('${W.id}', 'Squat', 'legs', '${day(-3)}', 105, 5, 3, NULL, '')`);
sql(`INSERT INTO workout_logs (member_id, log_date, exercise, sets, best_kg, e1rm_kg, volume_kg) VALUES ('${W.id}', '${day(-3)}', 'Squat', '[{"w":110,"r":3}]', 110, 0, 330)`);
const mig = readFileSync(new URL("../../src/db/migrate-v35.sql", import.meta.url), "utf8").split("\n").filter((l) => !/^ALTER TABLE/.test(l)).join("\n");
sql(mig.replace(/'/g, "'"));
const wl = JSON.parse(sql(`SELECT json_agg(json_build_object('d', to_char(log_date,'YYYY-MM-DD'), 's', sets, 'b', best_kg::float, 'e', e1rm_kg::float, 'r', rpe, 'n', note) ORDER BY log_date) FROM workout_logs WHERE member_id='${W.id}'`));
chk("taşıma: aynı günün iki kaydı tek oturumda 4 set (3 × 100×5 + 90×8), RPE en yüksek, not korunur", wl.length === 2 && wl[0].s.length === 4 && wl[0].s.filter((x) => x.w === 100 && x.r === 5).length === 3 && wl[0].s.filter((x) => x.w === 90 && x.r === 8).length === 1 && /^(100,100,100,90|90,100,100,100)$/.test(wl[0].s.map((x) => x.w).join()) && wl[0].r === 8 && wl[0].n === "iyi" && wl[0].b === 100 && wl[0].e === 116.67, wl[0]);
chk("taşıma: o gün antrenman kaydı olan güne dokunulmaz; özet yeni kurala göre (3 tekrar → 1TM 121)", wl[1].s.length === 1 && wl[1].s[0].w === 110 && wl[1].e === 121, wl[1]);

// ---- arayüz
for (const [d, w, rr] of [[-28, 60, 10], [-21, 62.5, 10], [-14, 65, 8], [-7, 67.5, 8]]) await put(d, "Bench Press", [{ weightKg: w, reps: rr }, { weightKg: w, reps: rr }]);
for (const [d, rr] of [[-24, 6], [-17, 7], [-10, 8]]) await put(d, "Barfiks", [{ weightKg: 0, reps: rr }]);
const b = await chromium.launch(); const errs = [];
async function ctxOf(p) {
  const c = await b.newContext({ viewport: { width: 1360, height: 950 } });
  await c.addCookies(Object.entries(p.c.jar).map(([k, v]) => ({ name: k, value: v, url: BASE })));
  await c.addInitScript(() => { localStorage.setItem("avf_lang", "tr"); localStorage.setItem("avf_cookie", JSON.stringify({ c: "ess", v: 2, t: 1 })); });
  const q = await c.newPage(); q.on("pageerror", (e) => errs.push(e.message)); return q;
}
const u = await ctxOf(M);
await u.goto(BASE + "/panel/agirlik-takibi"); await u.waitForTimeout(1800);
chk("eski 'Ağırlık Takibi' adresi Antrenman Kaydı'na yönlenir, menüde ayrı bölüm yok", /\/panel\/antrenman-kaydi$/.test(u.url()) && (await u.locator('a[href="/panel/agirlik-takibi"]').count()) === 0, u.url());
await u.locator('.wl-it:has-text("Bench Press")').click(); await u.waitForTimeout(500);
const segs = await u.locator(".wl-filters .wl-seg").first().locator("button").allInnerTexts();
chk("ağırlıklı harekette ölçüler: Tahmini 1TM / En ağır set / Hacim / Toplam tekrar", segs.join("|") === "Tahmini 1TM|En ağır set|Hacim (tonaj)|Toplam tekrar", segs);
const stat = await u.locator(".wl-stats").innerText();
chk("özet: son oturum 100 kg, kişisel rekor 100 kg", /SON OTURUM\n100 kg/i.test(stat) && /KİŞİSEL REKOR\n100 kg/i.test(stat), stat);
chk("grafikte rekor işareti ve etiketi", (await u.locator(".wl-chart .wl-dot.pr").count()) >= 1 && /Rekor 100 kg/.test(await u.locator(".wl-chart .wl-prl").textContent()), null);
const box = await u.locator(".wl-chart").boundingBox();
await u.mouse.move(box.x + box.width - 20, box.y + box.height / 2); await u.waitForTimeout(200);
const tip = await u.locator(".wl-tip").innerText();
chk("imleç: en yakın oturumun değeri, tarihi ve setleri açıklamada", (await u.locator(".wl-tip").isVisible()) && /100 kg/.test(tip) && /100×1/.test(tip), tip);
await u.locator(".wl-chart").focus(); await u.keyboard.press("Home"); await u.waitForTimeout(150);
chk("klavye: Home ilk oturuma gider", /60×10/.test(await u.locator(".wl-tip").innerText()), await u.locator(".wl-tip").innerText());
if (SHOT) { await u.locator(".wl-det").screenshot({ path: SHOT + "/v40-bench.png" }); }
await u.locator('.wl-seg button:has-text("En ağır set")').click(); await u.waitForTimeout(300);
chk("ölçü değişince tablo sütunu ve değerler değişir", /En ağır set/.test(await u.locator(".wl-t thead").innerText()) && /67,5 kg/.test(await u.locator(".wl-t tbody").innerText()), null);
await u.locator('.wl-seg button:has-text("4 hafta")').click(); await u.waitForTimeout(300);
chk("4 hafta aralığı: 28 günden eski oturum dışarıda", !(await u.locator(".wl-t tbody").innerText()).includes(new Date(Date.now() - 28 * 864e5).toISOString().slice(8, 10) + "." + new Date(Date.now() - 28 * 864e5).toISOString().slice(5, 7)), null);
await u.locator('.wl-it:has-text("Barfiks")').click(); await u.waitForTimeout(400);
const bw = await u.locator(".wl-det").innerText();
chk("vücut ağırlığı: tekrarla izlenir, setler 'VA' ile, 0 kg / 1TM gösterilmez", /En iyi set \(tekrar\)/.test(bw) && /VA×8/.test(bw) && !/0 kg/.test(bw) && !/1TM/.test(bw), bw.slice(0, 300));
// kayıt ekle: hareket seçimi → kayıt penceresi (RPE ile)
await u.locator('.wl-top button:has-text("Kayıt ekle")').click(); await u.waitForTimeout(400);
await u.locator(".cdlg select").selectOption("Dumbbell Fly"); await u.locator('.cdlg button:has-text("Devam")').click(); await u.waitForTimeout(900);
chk("kayıt penceresi: dambıl ipucu ve RPE seçimi", /tek dambılın ağırlığını/.test(await u.locator(".wl-dlg").innerText()) && (await u.locator(".wl-dlg .wl-rpe button").count()) === 5, null);
const ins = u.locator('.wl-dlg .wl-row input');
for (let i = 0; i < await ins.count(); i += 2) { await ins.nth(i).fill("14"); await ins.nth(i + 1).fill("12"); }
await u.locator('.wl-dlg .wl-rpe button:has-text("9")').click();
await u.locator('.wl-dlg button:has-text("Kaydet")').click(); await u.waitForTimeout(1800);
chk("kayıt eklenir ve sayfa yenilenir (Dumbbell Fly listede, RPE 9)", (await u.locator('.wl-it:has-text("Dumbbell Fly")').count()) === 1 && sql(`SELECT rpe FROM workout_logs WHERE member_id='${M.id}' AND exercise='Dumbbell Fly'`) === "9", null);

// koç görünümü
const q = await ctxOf(A);
const un = sql(`SELECT username FROM users WHERE id='${M.id}'`);
await q.goto(BASE + "/uzman"); await q.waitForTimeout(1300);
const s = q.locator('input[type="search"]').first(); if (await s.count()) { await s.fill(un); await q.waitForTimeout(900); }
await q.locator(`tr:has-text("${un}") button:has-text("Ayrıntı")`).first().click(); await q.waitForTimeout(1300);
await q.locator('.hub-tabs .ftab:has-text("Koçluk")').click(); await q.waitForTimeout(1800);
chk("koç: aynı gelişim paneli salt okunur (kayıt düğmesi yok), eski 'Ağırlık takibi' bölümü yok", (await q.locator(".hub-prog .wl-det").count()) === 1 && (await q.locator('.hub-prog button:has-text("kayıt ekle")').count()) === 0 && !/Ağırlık takibi/.test(await q.locator("body").innerText()), null);
if (SHOT) await q.locator(".hub-prog .wl-wrap").screenshot({ path: SHOT + "/v40-koc.png" });

chk("sayfa hatası yok", errs.length === 0, errs.slice(0, 3));
await b.close();
finish();

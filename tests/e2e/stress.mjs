// Yük ve eşzamanlılık: çok kullanıcı aynı anda okur ve yazar; sunucu 5xx vermemeli, aynı kayda gelen eşzamanlı yazımlar
// tek ve tutarlı sonuç bırakmalı, sayaçlar şaşmamalı, oturumlar birbirine karışmamalı.
//   PWPATH yok; yalnız API.  node --import ./tools/authsim/register.mjs tests/e2e/stress.mjs   (devserver açıkken)
process.env.SIM_DB ||= "avfsim";
import { signup, enableTotp, sql, chk, finish } from "./lib.mjs";

const N = Number(process.env.STRESS_USERS || 24);
const A = await signup("Yuk Yonetici", "sya"); sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const U = [];
const L = "abcdefghijklmnopqrstuvwxyz";
for (let i = 0; i < N; i++) U.push(await signup("Yuk Uye " + L[i % 26].toUpperCase() + L[Math.floor(i / 26)], "sy" + i + "x"));
for (const u of U) for (const k of ["nutrition", "training", "supplement"]) sql(`INSERT INTO member_access (member_id, kind, granted_at) VALUES ('${u.id}', '${k}', now() - interval '20 days') ON CONFLICT DO NOTHING`);
for (const u of [...U, A]) await u.c.call("PUT", "/forum/me", { acceptRules: true, healthConsent: true });
// tarihler İstanbul gününe göre (sunucu "bugün"ü İstanbul saatiyle hesaplar; UTC ile gece 21.00–24.00 arası bir gün kayardı)
const trToday = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
const day = (k) => new Date(Date.parse(trToday + "T12:00:00Z") + k * 864e5).toISOString().slice(0, 10);
const stats = { total: 0, s5: 0, s429: 0, other: {} };
const track = async (p) => { const r = await p; stats.total++; if (r.status >= 500) stats.s5++; else if (r.status === 429) stats.s429++; else if (r.status >= 400) stats.other[r.status] = (stats.other[r.status] || 0) + 1; return r; };

// 1) eşzamanlı okuma: her üye 8 farklı sayfanın verisini aynı anda ister
const READS = ["/auth/me", "/plans", "/workouts", "/journal", "/checkins", "/notifications", "/board/home", "/forum/me"];
let t0 = Date.now();
const reads = await Promise.all(U.flatMap((u) => READS.map((p) => track(u.c.call("GET", p)))));
const readMs = Date.now() - t0;
chk(`eşzamanlı okuma: ${reads.length} istek, 5xx yok (${readMs} ms)`, stats.s5 === 0, stats);
const meOk = await Promise.all(U.map((u) => u.c.call("GET", "/auth/me")));
chk("oturumlar karışmaz: her üye kendi hesabını görür", meOk.every((r, i) => r.body && r.body.id === U[i].id), meOk.map((r) => r.status));

// 2) aynı kayda eşzamanlı yazım: aynı gün + hareket için 15 farklı set listesi aynı anda → tek satır, son yazılanlardan biri
const W0 = U[0];
const puts = await Promise.all(Array.from({ length: 15 }, (_, i) => track(W0.c.call("PUT", "/workouts", { date: day(-1), exercise: "Bench Press", sets: [{ weightKg: 50 + i, reps: 8 }] }))));
const rows = Number(sql(`SELECT count(*) FROM workout_logs WHERE member_id='${W0.id}' AND exercise='Bench Press' AND log_date='${day(-1)}'`));
chk("eşzamanlı antrenman kaydı: 5xx yok, tek satır kalır", puts.every((r) => r.status < 500) && rows === 1, { rows, st: puts.map((r) => r.status) });
const kept = Number(sql(`SELECT best_kg FROM workout_logs WHERE member_id='${W0.id}' AND exercise='Bench Press' AND log_date='${day(-1)}'`));
chk("kalan satır gönderilenlerden biri ve hesapları tutarlı", kept >= 50 && kept <= 64 && Number(sql(`SELECT volume_kg FROM workout_logs WHERE member_id='${W0.id}' AND exercise='Bench Press' AND log_date='${day(-1)}'`)) === kept * 8, kept);

// 3) günlük: aynı tarihe eşzamanlı 12 kilo kaydı → tek kayıt
const J0 = U[1];
const jp = await Promise.all(Array.from({ length: 12 }, (_, i) => track(J0.c.call("PUT", "/journal/entries", { date: day(-2), weight: 80 + i / 10 }))));
chk("eşzamanlı günlük kaydı: tek kayıt", jp.every((r) => r.status < 500) && Number(sql(`SELECT count(*) FROM body_logs WHERE user_id='${J0.id}' AND logged_on='${day(-2)}'`)) === 1, jp.map((r) => r.status));

// 4) haftalık kontrol: aynı hafta için eşzamanlı 10 kayıt → tek form
const C0 = U[2];
const cp = await Promise.all(Array.from({ length: 10 }, (_, i) => track(C0.c.call("PUT", "/checkins/current", { weightKg: 80 + i / 10, adherenceNutrition: 4, adherenceTraining: 4, sleepHours: 7, energy: 4, hunger: 3, stress: 2, note: "" }))));
chk("eşzamanlı haftalık kontrol: tek form", cp.every((r) => r.status < 500) && Number(sql(`SELECT count(*) FROM checkins WHERE member_id='${C0.id}'`)) === 1, cp.map((r) => r.status));

// 5) forum: tek konuya 20 üye aynı anda yanıt yazar; sayaçlar tutarlı
const topic = await U[3].c.call("POST", "/board/topics", { category: "serbest-kursu", title: "Eşzamanlı yanıt denemesi konusu", body: "Herkes aynı anda yazsın." });
chk("konu açılır", topic.status === 201, topic.body);
const tid = topic.body.id, writers = U.slice(4, 24);
const posts = await Promise.all(writers.map((u, i) => track(u.c.call("POST", `/board/t/${tid}/posts`, { body: "Eşzamanlı yanıt numarası " + i + " — antrenman güzel geçti." }))));
const okPosts = posts.filter((r) => r.status === 201 || r.status === 200).length;
const dbPosts = Number(sql(`SELECT count(*) FROM forum_posts WHERE topic_id='${tid}' AND hidden_at IS NULL`));
chk(`forum: ${writers.length} eşzamanlı yanıt, 5xx yok`, posts.every((r) => r.status < 500), posts.map((r) => r.status));
chk("forum: kaydedilen yanıt sayısı = başarılı istek + açılış mesajı", dbPosts === okPosts + 1, { okPosts, dbPosts });
const tv = await U[3].c.call("GET", "/board/t/" + tid);
chk("forum: konu yanıt sayacı veritabanındaki mesaj sayısıyla aynı (yarış yok)", Number(sql(`SELECT reply_count FROM forum_topics WHERE id='${tid}'`)) === dbPosts - 1, { rc: sql(`SELECT reply_count FROM forum_topics WHERE id='${tid}'`), dbPosts });
chk("forum: konu sayfası açılır", tv.status === 200, tv.status);
// aynı mesaja 20 üye aynı anda beğeni, ardından aynı anda geri alma
const pid = tv.body.posts[0].id;
await Promise.all(writers.map((u) => track(u.c.call("POST", `/board/posts/${pid}/react`, { value: 1 }))));
let likes = Number(sql(`SELECT count(*) FROM forum_reactions WHERE post_id='${pid}' AND value = 1`));
chk("eşzamanlı beğeni: her üye bir kez sayılır", likes === writers.length, likes);
await Promise.all(writers.map((u) => track(u.c.call("POST", `/board/posts/${pid}/react`, { value: 1 }))));
likes = Number(sql(`SELECT count(*) FROM forum_reactions WHERE post_id='${pid}' AND value = 1`));
chk("beğeni sayacı tepki tablosuyla tutarlı", Number(sql(`SELECT like_count FROM forum_posts WHERE id='${pid}'`)) === likes, { lc: sql(`SELECT like_count FROM forum_posts WHERE id='${pid}'`), likes });
chk("aynı beğeni ikinci kez: geri alınır ya da tek kalır (çift sayılmaz)", likes === 0 || likes === writers.length, likes);

// 6) yönetici panelinin ağır uçları eşzamanlı
const adm = await Promise.all(["/admin/clients?page=1", "/admin/attention", "/admin/due-plans", "/admin/checkins", `/admin/clients/${U[0].id}/timeline`, "/admin/orders", "/admin/tickets"].map((p) => track(A.c.call("GET", p))));
chk("yönetici uçları eşzamanlı: 5xx yok", adm.every((r) => r.status < 500), adm.map((r) => r.status));

// 7) kötü niyetli ve bozuk girdiler toplu: 5xx değil 4xx
const bad = await Promise.all([
  W0.c.call("PUT", "/workouts", { date: "2026-13-45", exercise: "Bench Press", sets: [{ weightKg: 50, reps: 8 }] }),
  W0.c.call("PUT", "/workouts", { date: day(0), exercise: "x".repeat(500), sets: [] }),
  W0.c.call("PUT", "/workouts", { date: day(0), exercise: "Bench Press", sets: [{ weightKg: -5, reps: 8 }] }),
  W0.c.call("PUT", "/workouts", { date: day(0), exercise: "Bench Press", sets: Array.from({ length: 200 }, () => ({ weightKg: 50, reps: 8 })) }),
  J0.c.call("PUT", "/journal/entries", { date: day(0), weight: "'; DROP TABLE users; --" }),
  J0.c.call("PUT", "/journal/entries", { date: day(0), weight: 1e9 }),
  C0.c.call("PUT", "/checkins/current", { weightKg: 80, adherenceNutrition: 99 }),
  U[5].c.call("POST", "/board/topics", { category: "yok-boyle", title: "a", body: "" }),
  U[5].c.call("POST", `/board/t/${tid}/posts`, { body: "<script>alert(1)</script>".repeat(2000) }),
  A.c.call("GET", "/admin/clients/not-a-uuid/timeline"),
  A.c.call("GET", "/admin/clients/00000000-0000-0000-0000-000000000000/timeline"),
  A.c.call("POST", "/admin/plans", { memberId: U[6].id, kind: "training", title: "t", startsOn: "2026-02-30", endsOn: "2026-03-31", data: { days: [] } }),
  U[6].c.call("PUT", "/workouts", { date: "2026-02-30", exercise: "Bench Press", sets: [{ weightKg: 50, reps: 8 }] }),
].map(track));
chk("bozuk / kötü niyetli girdiler 4xx ile reddedilir (5xx yok)", bad.every((r) => r.status >= 400 && r.status < 500), bad.map((r) => r.status));
const of = await track(A.c.call("GET", "/admin/orders?from=2026-02-30&to=2026-13-45"));
chk("takvimde olmayan filtre tarihleri yok sayılır (500 değil)", of.status === 200, of.status);
chk("tablo hâlâ yerinde", Number(sql(`SELECT count(*) FROM users`)) > N, null);

console.log(`istatistik: ${stats.total} istek · 5xx ${stats.s5} · 429 ${stats.s429} · diğer 4xx ${JSON.stringify(stats.other)} · okuma ${readMs} ms`);
chk("toplamda 5xx yok", stats.s5 === 0, stats);
finish();

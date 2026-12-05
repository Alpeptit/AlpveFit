// API bulanık testi: sunucudaki TÜM uçlar (kaynak koddan okunur) misafir, üye ve yönetici olarak bozuk / kötü niyetli
// kimlikler ve gövdelerle çağrılır. Hiçbiri 5xx vermemeli, yavaşlamamalı (her yanıt < 5 sn) ve yönetici uçları
// misafire / üyeye veri sızdırmamalı (2xx yok). Oturumu kapatan ya da hesabı silen uçlar listeden çıkarılır.
//   node --import ./tools/authsim/register.mjs tests/e2e/fuzz.mjs   (devserver açıkken; test serisinin SONUNDA çalıştırın:
//   /api/auth uçlarının IP başına sınırı 15 dakika boyunca dolu kalır)
process.env.SIM_DB ||= "avfsim";
import { readFileSync, readdirSync } from "node:fs";
import { signup, enableTotp, sql, chk, finish, Client } from "./lib.mjs";

const MOUNT = { authRouter: "/auth", adminRouter: "/admin" };
const routes = [];
for (const f of readdirSync("src/routes")) {
  const src = readFileSync("src/routes/" + f, "utf8");
  for (const m of src.matchAll(/(\w+Router)\.(get|post|put|patch|delete)\(\s*"([^"]+)"/g)) routes.push({ method: m[2].toUpperCase(), path: (MOUNT[m[1]] || "") + m[3], file: f });
}
const SKIP = /logout|confirm-delete|request-delete|\/auth\/(login|register|forgot|reset|verify|resend)|__|^\/live$/;   // /live: sürekli açık olay akışı (SSE)
// doğrulama kodu isteyen uçlar en sona: art arda yanlış kod hesabı kilitler (kaba kuvvet koruması) ve sonraki uçlar
// kilitli oturumla denenmiş olurdu
const CODEY = /confirm|verify|2fa|totp|activate|disable|recovery|toggle/;
const list = routes.filter((r) => !SKIP.test(r.path)).sort((a, b) => CODEY.test(a.path) - CODEY.test(b.path));
chk(`kaynaktan ${routes.length} uç okundu (${list.length} tanesi denenir)`, list.length > 150, routes.length);

const A = await signup("Fuzz Yonetici", "fza"); sql(`UPDATE users SET role='admin' WHERE id='${A.id}'`); await enableTotp(A);
const M = await signup("Fuzz Uye", "fzm");
for (const k of ["nutrition", "training", "supplement"]) sql(`INSERT INTO member_access (member_id, kind, granted_at) VALUES ('${M.id}', '${k}', now() - interval '10 days') ON CONFLICT DO NOTHING`);
for (const u of [M, A]) await u.c.call("PUT", "/forum/me", { acceptRules: true, healthConsent: true });
const G = new Client();

const IDS = ["not-a-uuid", "00000000-0000-0000-0000-000000000000", "-1", "1e309", "%27%20OR%201%3D1--", "..%2F..%2Fetc%2Fpasswd", "x".repeat(600), "%00", "null"];
const BODIES = [{}, null, [], { a: { b: { c: { d: [1, 2, { e: "x".repeat(5000) }] } } } }, { id: "' OR 1=1 --", value: "<img src=x onerror=alert(1)>", date: "2026-02-30", weightKg: "NaN", title: ["dizi"], body: { nesne: 1 }, kind: "__proto__", __proto__: { admin: true }, constructor: { prototype: { x: 1 } } },
  { date: "9999-99-99", sets: "çok", items: 5, page: -9, limit: 1e12, q: "%".repeat(300), memberId: "abc", code: 123456789012 }];
const fill = (p, id) => p.replace(/:(\w+)/g, () => id);
const stats = { n: 0, s5: [], slow: [], leak: [] };
async function hit(who, name, r, id, body) {
  const t = Date.now();
  let res; try { res = await Promise.race([who.call(r.method, fill(r.path, id), body), new Promise((_, no) => setTimeout(() => no(new Error("15 sn içinde yanıt yok")), 15000))]); } catch (e) { res = { status: 599, body: { error: e.message } }; }
  const ms = Date.now() - t; stats.n++;
  if (res.status >= 500) stats.s5.push(`${name} ${r.method} ${fill(r.path, id).slice(0, 80)} → ${res.status} ${JSON.stringify(res.body).slice(0, 120)}`);
  if (ms > 5000) stats.slow.push(`${name} ${r.method} ${r.path} ${ms} ms`);
  if (r.path.startsWith("/admin") && name !== "admin" && res.status < 300) stats.leak.push(`${name} ${r.method} ${r.path} → ${res.status}`);
}
// sınırları doldurup sonraki isteklere 429 döndürmesin diye her uç her rol için sınırlı sayıda denenir
for (const r of list) {
  const ids = r.path.includes(":") ? IDS : [null];
  const bodies = r.method === "GET" || r.method === "DELETE" ? [null] : BODIES;
  for (const [name, who] of [["guest", G], ["member", M.c], ["admin", A.c]]) {
    if (name === "guest" && r.path.startsWith("/admin")) { await hit(who, name, r, "x", null); continue; }
    const pairs = [];
    for (const id of ids) for (const b of bodies) pairs.push([id, b]);
    // çok kombinasyonlu uçlarda örneklem: her kimlik ve her gövde en az bir kez
    const pick = pairs.length > 12 ? pairs.filter((_, i) => i % Math.ceil(pairs.length / 12) === 0).concat(ids.map((id) => [id, bodies[bodies.length - 1]])) : pairs;
    await Promise.all(pick.map(([id, b]) => hit(who, name, r, id, b)));
  }
}
console.log(`istatistik: ${stats.n} istek · kilit öncesi son uç: ${list.filter((r) => !CODEY.test(r.path)).length}/${list.length}`);
if (process.env.FUZZ_OUT) (await import("node:fs")).writeFileSync(process.env.FUZZ_OUT, JSON.stringify(stats, null, 1));
chk(`${stats.n} bozuk istekte 5xx yok`, stats.s5.length === 0, stats.s5.slice(0, 12));
chk("hiçbir yanıt 5 saniyeyi aşmaz", stats.slow.length === 0, stats.slow.slice(0, 8));
chk("yönetici uçları misafire / üyeye 2xx dönmez", stats.leak.length === 0, stats.leak.slice(0, 8));
// art arda yanlış doğrulama kodları hesabı kilitler (kaba kuvvet koruması) — beklenen davranış
chk("yanlış kod denemeleri hesabı kilitler (kaba kuvvet koruması çalışır)", sql(`SELECT locked_reason FROM users WHERE id='${M.id}'`) === "verification_failures", sql(`SELECT locked_reason FROM users WHERE id='${M.id}'`));
chk("rol yükseltilemez: üye hâlâ 'user'", sql(`SELECT role FROM users WHERE id='${M.id}'`) === "user", null);
const F = await signup("Fuzz Sonra", "fzs"), fm = await F.c.call("GET", "/auth/me");
chk("prototip kirletme yok: yeni hesap sıradan üye", fm.status === 200 && fm.body.role === "user" && !("admin" in fm.body) && ({}).admin === undefined, fm.body && fm.body.role);
chk("veritabanı ayakta ve tablolar yerinde", Number(sql("SELECT count(*) FROM users")) > 2 && Number(sql("SELECT count(*) FROM forum_categories")) > 0, null);
finish();

// v41: "Dikkat gereken üyeler" kuralları (saf fonksiyon; veritabanı gerekmez).
import test from "node:test";
import assert from "node:assert/strict";
import { attentionFlags } from "../src/utils/attention.js";

const base = { today: "2026-12-05", week: "2026-11-30", since: "2026-10-01", training: true, last_ck: "2026-11-23", last_wl: "2026-12-04", wl_recent: 4, wl_prev: 4, plan_end: "2027-01-31", ends_on: "2027-02-01" };
const codes = (o) => attentionFlags(Object.assign({}, base, o)).map((f) => f.c + (f.n !== undefined ? ":" + f.n : ""));

test("düzenli üye için uyarı yok", () => {
  assert.deepEqual(codes({}), []);
});

test("haftalık kontrol: hiç yok / 2 hafta / 3+ hafta (acil); ilk hafta içindeki yeni üyeye uyarı yok", () => {
  assert.deepEqual(codes({ last_ck: null }), ["ck_never"]);
  assert.deepEqual(codes({ last_ck: "2026-11-16" }), ["ck_weeks:2"]);
  assert.equal(attentionFlags(Object.assign({}, base, { last_ck: "2026-11-09" }))[0].sev, 3);
  assert.deepEqual(codes({ last_ck: null, since: "2026-12-01" }), []);
});

test("antrenman kaydı: 10+ gün yok, yarıya düştü; antrenman erişimi yoksa bakılmaz", () => {
  assert.deepEqual(codes({ last_wl: "2026-11-20" }), ["wl_days:15"]);
  assert.deepEqual(codes({ wl_recent: 2, wl_prev: 6 }), ["wl_drop:2"]);
  assert.deepEqual(codes({ wl_recent: 2, wl_prev: 2 }), []);              // az ama düşüş değil
  assert.deepEqual(codes({ training: false, last_wl: "2026-10-01" }), []);
});

test("plan süresi: geçti (acil), bugün, 7 gün içinde; koçluk dönemi 7 gün içinde biter", () => {
  const f = attentionFlags(Object.assign({}, base, { plan_end: "2026-12-01" }));
  assert.equal(f[0].c, "plan_over"); assert.equal(f[0].n, 4); assert.equal(f[0].sev, 3);
  assert.deepEqual(codes({ plan_end: "2026-12-05" }), ["plan_soon:0"]);
  assert.deepEqual(codes({ plan_end: "2026-12-12" }), ["plan_soon:7"]);
  assert.deepEqual(codes({ plan_end: "2026-12-13" }), []);
  assert.deepEqual(codes({ ends_on: "2026-12-08" }), ["period_soon:3"]);
});

// v33: öğün / supplement saat hatırlatmaları — doğrulama ve Türkiye saatine göre gönderim penceresi.
import test from "node:test";
import assert from "node:assert/strict";
import { remindersIn, reminderWindow } from "../src/utils/reminderRules.js";

test("hatırlatma listesi: geçerli saatler sıralanır, bağlantı türe göre", () => {
  const v = remindersIn([{ slot: "supp:morning", label: "Sabah supplementleri", time: "08:15" }, { slot: "meal:0", label: "Sabah Kahvaltısı", time: "08:00" }]);
  assert.deepEqual(v.times.map((t) => t.time), ["08:00", "08:15"]);
  assert.equal(v.times[0].url, "/panel/beslenme");
  assert.equal(v.times[1].url, "/panel/supplement");
});
test("hatırlatma listesi: hatalı saat, tür, tekrar ve üst sınır", () => {
  assert.match(remindersIn([{ slot: "meal:0", time: "24:00" }]).error, /SS:DD/);
  assert.match(remindersIn([{ slot: "supp:gece", time: "22:00" }]).error, /tür/);
  assert.match(remindersIn([{ slot: "meal:1", time: "10:00" }, { slot: "meal:1", time: "11:00" }]).error, /iki hatırlatma/);
  assert.match(remindersIn(Array.from({ length: 13 }, (_, i) => ({ slot: "meal:" + (i % 8), time: "10:00" }))).error, /En fazla 12/);
  assert.match(remindersIn("x").error, /geçersiz/);
});
test("gönderim penceresi Türkiye saatiyle, gece yarısını geçmez", () => {
  assert.deepEqual(reminderWindow(new Date("2026-12-01T05:30:00Z")), { day: "2026-12-01", from: "08:26", to: "08:30" });
  assert.deepEqual(reminderWindow(new Date("2026-11-30T21:02:00Z")), { day: "2026-12-01", from: "00:00", to: "00:02" });
});

// v32: antrenman kaydı doğrulaması ve tahmini 1 tekrar maksimumu; hatırlatma penceresi.
import test from "node:test";
import assert from "node:assert/strict";
import { workoutIn, exerciseIn } from "../src/utils/workout.js";
import { inCheckinWindow } from "../src/utils/checkinRules.js";

test("setler: en ağır set, Epley 1TM (12 tekrara kadar) ve hacim", () => {
  const w = workoutIn([{ weightKg: 60, reps: 10 }, { weightKg: 62.5, reps: 8 }, { weightKg: 70, reps: 15 }]);
  assert.equal(w.best, 70);
  assert.equal(w.e1rm, 80);                 // 60 × (1 + 10/30) = 80; 15 tekrarlık set sayılmaz
  assert.equal(w.volume, 60 * 10 + 62.5 * 8 + 70 * 15);
  assert.equal(workoutIn([{ weightKg: 61.3, reps: 5 }]).sets[0].w, 61.25);   // 0,25 kg adım
});
test("setler: sınırlar ve hatalar", () => {
  assert.match(workoutIn([]).error, /En az bir set/);
  assert.match(workoutIn(Array(11).fill({ weightKg: 10, reps: 5 })).error, /En fazla 10/);
  assert.match(workoutIn([{ weightKg: -5, reps: 5 }]).error, /ağırlık/);
  assert.match(workoutIn([{ weightKg: 50, reps: 2.5 }]).error, /tekrar/);
  assert.equal(workoutIn([{ weightKg: 0, reps: 12 }]).best, 0);   // vücut ağırlığı
  assert.equal(exerciseIn("  Bench   Press "), "Bench Press");
  assert.equal(exerciseIn(""), null);
});
test("haftalık kontrol hatırlatması Pazartesi 09:00 – Salı gün sonu (Türkiye) arasında", () => {
  assert.equal(inCheckinWindow(new Date("2026-11-30T05:59:00Z")), false);   // Pzt 08:59 TR
  assert.equal(inCheckinWindow(new Date("2026-11-30T06:00:00Z")), true);    // Pzt 09:00 TR
  assert.equal(inCheckinWindow(new Date("2026-12-01T20:59:00Z")), true);    // Salı 23:59 TR
  assert.equal(inCheckinWindow(new Date("2026-12-01T21:00:00Z")), false);   // Çarşamba 00:00 TR
});

// v32: antrenman kaydı — doğrulama ve set özeti.
// v40: tahmini 1 tekrar maksimumu — 1 tekrarlık sette ağırlığın kendisi; 2–12 tekrarda Epley (ağırlık × (1 + tekrar / 30));
// 12'den fazla tekrarlı setler ve vücut ağırlığı (0 kg) hesaba girmez; hiç uygun set yoksa null (0 değil). Değerler 2 ondalık.
export const SETS_LOG_MAX = 10;
export const LOG_BACK_DAYS = 30;

const r2 = (n) => Math.round(n * 100) / 100;
export function e1rmOf(w, r) { return w > 0 && r >= 1 && r <= 12 ? (r === 1 ? w : w * (1 + r / 30)) : null; }
/** sets: [{ weightKg, reps }] → { sets:[{w,r}] , best, e1rm, volume } | { error } */
export function workoutIn(raw) {
  if (!Array.isArray(raw) || raw.length < 1) return { error: "En az bir set girin." };
  if (raw.length > SETS_LOG_MAX) return { error: `En fazla ${SETS_LOG_MAX} set kaydedilebilir.` };
  const sets = [];
  for (const [i, s] of raw.entries()) {
    const w = Number(s && s.weightKg), r = Number(s && s.reps);
    if (!Number.isFinite(w) || w < 0 || w > 500) return { error: `${i + 1}. set: ağırlık 0–500 kg arasında olmalıdır.` };
    if (!Number.isInteger(r) || r < 1 || r > 100) return { error: `${i + 1}. set: tekrar 1–100 arasında tam sayı olmalıdır.` };
    sets.push({ w: Math.round(w * 4) / 4, r });
  }
  const best = Math.max(...sets.map((s) => s.w));
  const es = sets.map((s) => e1rmOf(s.w, s.r)).filter((v) => v !== null);
  const volume = sets.reduce((a, s) => a + s.w * s.r, 0);
  return { sets, best: r2(best), e1rm: es.length ? r2(Math.max(...es)) : null, volume: r2(volume) };
}
export function exerciseIn(v) {
  const t = typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim() : "";
  return t.length >= 1 && t.length <= 80 ? t : null;
}

export const LOG_COLS = `id, to_char(log_date, 'YYYY-MM-DD') AS log_date, exercise, sets, best_kg::float AS best_kg, e1rm_kg::float AS e1rm_kg, volume_kg::float AS volume_kg, rpe, note, updated_at`;
/** RPE (zorlanma) 1–10, isteğe bağlı */
export function rpeIn(v) { if (v === undefined || v === null || v === "") return { rpe: null }; const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 10 ? { rpe: n } : { error: "Zorlanma düzeyi (RPE) 1–10 arasında olmalıdır." }; }

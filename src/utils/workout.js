// v32: antrenman kaydı — doğrulama ve set özeti. Tahmini 1 tekrar maksimumu: Epley (ağırlık × (1 + tekrar / 30)), 12 tekrara kadar.
export const SETS_LOG_MAX = 10;
export const LOG_BACK_DAYS = 30;

const r1 = (n) => Math.round(n * 10) / 10;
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
  const e1rm = Math.max(...sets.map((s) => (s.r <= 12 ? s.w * (1 + s.r / 30) : 0)));
  const volume = sets.reduce((a, s) => a + s.w * s.r, 0);
  return { sets, best: r1(best), e1rm: r1(e1rm), volume: r1(volume) };
}
export function exerciseIn(v) {
  const t = typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim() : "";
  return t.length >= 1 && t.length <= 80 ? t : null;
}

export const LOG_COLS = `id, to_char(log_date, 'YYYY-MM-DD') AS log_date, exercise, sets, best_kg::float AS best_kg, e1rm_kg::float AS e1rm_kg, volume_kg::float AS volume_kg, note, updated_at`;

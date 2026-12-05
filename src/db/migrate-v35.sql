-- v40 (uygulama sürümü) / şema v35: antrenman kaydı tek kaynak — doğru hesaplar ve "Ağırlık Takibi" kayıtlarının birleştirilmesi.
--  1) Ağırlıklar 0,25 kg adımlıdır (ör. 22,25 kg); numeric(5,1) bunu 22,3'e yuvarlıyordu → 2 ondalık.
--  2) Tahmini 1TM: 1 tekrarlık sette ağırlığın kendisi; 2–12 tekrarda Epley; 12'den fazla tekrar veya vücut ağırlığı (0 kg) → hesaplanmaz (NULL, 0 değil).
--  3) Seans zorlanma düzeyi (RPE 1–10, isteğe bağlı).
--  4) Eski "Ağırlık Takibi" (weight_logs) kayıtları antrenman kaydına kopyalanır; aynı gün aynı hareket için antrenman kaydı varsa ona dokunulmaz.
--     weight_logs tablosu SİLİNMEZ (eski kayıtlar olduğu gibi kalır).
ALTER TABLE workout_logs ALTER COLUMN best_kg TYPE numeric(6,2), ALTER COLUMN volume_kg TYPE numeric(10,2);
ALTER TABLE workout_logs ALTER COLUMN e1rm_kg DROP NOT NULL, ALTER COLUMN e1rm_kg DROP DEFAULT, ALTER COLUMN e1rm_kg TYPE numeric(6,2);
ALTER TABLE workout_logs ADD COLUMN IF NOT EXISTS rpe smallint CHECK (rpe IS NULL OR rpe BETWEEN 1 AND 10);

INSERT INTO workout_logs (member_id, log_date, exercise, sets, note, rpe, created_at, updated_at)
SELECT g.member_id, g.logged_on, g.exercise, g.sets, g.note, g.rpe, g.created_at, g.created_at
  FROM (
    SELECT w.member_id, w.logged_on, w.exercise,
           (SELECT jsonb_agg(x.s ORDER BY x.ord) FROM (
              SELECT jsonb_build_object('w', round(w2.weight_kg * 4) / 4, 'r', w2.reps) AS s, row_number() OVER (ORDER BY w2.created_at, w2.id, n) AS ord
                FROM weight_logs w2, generate_series(1, w2.sets) n
               WHERE w2.member_id = w.member_id AND w2.exercise = w.exercise AND w2.logged_on = w.logged_on) x WHERE x.ord <= 10) AS sets,
           nullif(left(string_agg(nullif(w.note, ''), ' · ' ORDER BY w.created_at), 300), '') AS note,
           max(w.rpe) AS rpe, min(w.created_at) AS created_at
      FROM weight_logs w
     GROUP BY w.member_id, w.logged_on, w.exercise
  ) g
ON CONFLICT (member_id, exercise, log_date) DO NOTHING;

-- tüm kayıtların özetleri yeni kurallarla yeniden hesaplanır (kaynak: sets)
UPDATE workout_logs l SET
  best_kg = c.best, volume_kg = c.vol,
  e1rm_kg = CASE WHEN c.best > 0 THEN c.e1rm END
FROM (
  SELECT id,
         (SELECT max((s->>'w')::numeric) FROM jsonb_array_elements(sets) s) AS best,
         (SELECT round(sum((s->>'w')::numeric * (s->>'r')::int), 2) FROM jsonb_array_elements(sets) s) AS vol,
         (SELECT round(max(CASE WHEN (s->>'r')::int = 1 THEN (s->>'w')::numeric
                                WHEN (s->>'r')::int <= 12 THEN (s->>'w')::numeric * (1 + (s->>'r')::numeric / 30) END), 2)
            FROM jsonb_array_elements(sets) s WHERE (s->>'w')::numeric > 0) AS e1rm
    FROM workout_logs
) c
WHERE l.id = c.id;

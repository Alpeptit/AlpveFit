-- v31: haftalık kontrol formu. Koçluk üyesi her hafta (Pazartesi başlangıçlı, Türkiye saati) bir form doldurur:
-- kilo, plana uyum, uyku, enerji, açlık, stres ve not. Koç 24 saat içinde inceleyip yanıt verir; yanıt verilen form kilitlenir.
CREATE TABLE IF NOT EXISTS checkins (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start          date NOT NULL,
  weight_kg           numeric(5,1) CHECK (weight_kg IS NULL OR weight_kg BETWEEN 30 AND 300),
  adherence_nutrition smallint NOT NULL CHECK (adherence_nutrition BETWEEN 1 AND 5),
  adherence_training  smallint NOT NULL CHECK (adherence_training BETWEEN 1 AND 5),
  sleep_hours         numeric(3,1) NOT NULL CHECK (sleep_hours BETWEEN 0 AND 16),
  energy              smallint NOT NULL CHECK (energy BETWEEN 1 AND 5),
  hunger              smallint NOT NULL CHECK (hunger BETWEEN 1 AND 5),
  stress              smallint NOT NULL CHECK (stress BETWEEN 1 AND 5),
  note                text CHECK (note IS NULL OR length(note) <= 1000),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  reviewed_at         timestamptz,
  reviewed_by         uuid REFERENCES users(id) ON DELETE SET NULL,
  coach_reply         text CHECK (coach_reply IS NULL OR length(coach_reply) <= 2000),
  CONSTRAINT checkins_week UNIQUE (member_id, week_start)
);
CREATE INDEX IF NOT EXISTS idx_checkins_open ON checkins (created_at) WHERE reviewed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_checkins_member ON checkins (member_id, week_start DESC);

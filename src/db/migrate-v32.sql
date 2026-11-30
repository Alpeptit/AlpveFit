-- v32: üye hatırlatmaları ve antrenman kaydı.
-- Haftalık kontrol hatırlatması: üye başına haftada bir (Pazartesi). Kayıt atomik "gönderildi" işaretidir.
CREATE TABLE IF NOT EXISTS checkin_reminders (
  member_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  sent_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, week_start)
);
-- Yenileme hatırlatması: koçluk döneminin bitişine 7 ve 2 gün kala, her bitiş zamanı için bir kez.
CREATE TABLE IF NOT EXISTS renewal_reminders (
  member_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ends_at   timestamptz NOT NULL,
  stage     text NOT NULL CHECK (stage IN ('7d', '2d')),
  sent_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, ends_at, stage)
);
-- Antrenman kaydı: üyenin bir günde bir harekette yaptığı setler (ağırlık × tekrar). Hareket başına günde tek satır.
CREATE TABLE IF NOT EXISTS workout_logs (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date   date NOT NULL,
  exercise   text NOT NULL CHECK (length(exercise) BETWEEN 1 AND 80),
  sets       jsonb NOT NULL CHECK (jsonb_typeof(sets) = 'array' AND jsonb_array_length(sets) BETWEEN 1 AND 10),
  best_kg    numeric(5,1) NOT NULL DEFAULT 0,
  e1rm_kg    numeric(5,1) NOT NULL DEFAULT 0,
  volume_kg  numeric(8,1) NOT NULL DEFAULT 0,
  note       text CHECK (note IS NULL OR length(note) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workout_logs_day UNIQUE (member_id, exercise, log_date)
);
CREATE INDEX IF NOT EXISTS idx_workout_logs_member ON workout_logs (member_id, log_date DESC);

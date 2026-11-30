-- v33: plan değişiklik notu ("bu hafta ne değişti"). Koç yayındaki planı güncellerken kısa bir not yazar; üye planın üstünde
-- tarihle birlikte görür (21 gün). Öğün / supplement saat hatırlatmaları: üyenin seçtiği saatler ve gönderim kaydı.
ALTER TABLE plans ADD COLUMN IF NOT EXISTS change_note text CHECK (change_note IS NULL OR length(change_note) <= 500);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS change_note_at timestamptz;

CREATE TABLE IF NOT EXISTS plan_reminders (
  member_id  uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled    boolean NOT NULL DEFAULT false,
  times      jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(times) = 'array' AND jsonb_array_length(times) <= 12),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Gönderim kaydı: aynı gün aynı saat için bir kez (çoklu sunucuda tekrar gitmez); 3 günden eskisi temizlenir.
CREATE TABLE IF NOT EXISTS plan_reminder_sends (
  member_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day       date NOT NULL,
  slot      text NOT NULL,
  label     text NOT NULL DEFAULT '',
  url       text NOT NULL DEFAULT '/panel',
  sent_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, day, slot)
);
CREATE INDEX IF NOT EXISTS idx_plan_reminder_sends_recent ON plan_reminder_sends (member_id, sent_at DESC);

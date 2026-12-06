-- v37: Koçluk asistanının tablo, sütun, dizin ve kısıt adları "assistant_" önekine taşındı (v25 dosyası artık doğrudan yeni
-- adlarla kurar). Bu dosya, v25'i eski adlarla uygulamış veritabanlarındaki nesneleri yeniden adlandırır; yeni kurulumda
-- yeniden adlandırılacak bir şey bulmaz ve hiçbir şey yapmaz. Eski iki harfli önek kaynakta yazılmaz, çalışma anında kurulur.
-- Veri, satır ve izinler değişmez; yalnız adlar değişir.
DO $$
DECLARE
  o text := chr(97) || chr(105);   -- eski önek
  r record;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = o || '_consent_at') THEN
    EXECUTE format('ALTER TABLE users RENAME COLUMN %I TO assistant_consent_at', o || '_consent_at');
  END IF;

  IF to_regclass(o || '_messages') IS NOT NULL AND to_regclass('assistant_messages') IS NULL THEN
    EXECUTE format('ALTER TABLE %I RENAME TO assistant_messages', o || '_messages');
  END IF;

  -- tablonun kısıtları (birincil anahtar dizini dahil) ve dizinleri: eski önekle başlayan adlar yeni öneke
  FOR r IN SELECT conname FROM pg_constraint
            WHERE conrelid = to_regclass('assistant_messages') AND conname LIKE o || '\_%' LOOP
    EXECUTE format('ALTER TABLE assistant_messages RENAME CONSTRAINT %I TO %I', r.conname, 'assistant' || substr(r.conname, 3));
  END LOOP;
  FOR r IN SELECT indexname FROM pg_indexes
            WHERE schemaname = current_schema() AND tablename = 'assistant_messages'
              AND (indexname LIKE o || '\_%' OR indexname LIKE 'idx\_' || o || '\_%') LOOP
    EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, replace(r.indexname, o || '_messages', 'assistant_messages'));
  END LOOP;
END $$;

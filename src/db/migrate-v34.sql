-- v37 (uygulama sürümü) / şema v34: kişisel bilgilerde "Şu anda oruç tutuyor musunuz?"
-- Evet ise uzman beslenme planına en fazla 2 öğün (Sahur ve İftar) yazabilir.
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS fasting BOOLEAN NOT NULL DEFAULT false;

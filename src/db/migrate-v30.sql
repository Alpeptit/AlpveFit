-- v30: Yöneticinin verdiği koçluk hizmetiyle (coaching_grants) açılan plan bölümleri işaretlenir.
-- Hizmet geri alınınca ya da süresi dolunca YALNIZ bu hizmetle açılan erişim kalkar; elle verilmiş veya paketle açılmış erişim korunur.
ALTER TABLE member_access ADD COLUMN IF NOT EXISTS via_grant boolean NOT NULL DEFAULT false;

-- Mevcut etkin hizmetlerle aynı anda (aynı yönetici, birkaç saniye içinde) açılmış erişim satırları hizmete bağlıdır.
UPDATE member_access a SET via_grant = true
  FROM coaching_grants g
 WHERE g.member_id = a.member_id AND a.kind = ANY(g.kinds) AND g.revoked_at IS NULL AND g.ended_at IS NULL
   AND a.granted_by IS NOT DISTINCT FROM g.granted_by AND abs(extract(epoch FROM a.granted_at - g.created_at)) < 5;

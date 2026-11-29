-- v29: yöneticinin verdiği koçluk hizmeti (satın alma olmadan): ücretsiz, misafir ya da başka yoldan ödenmiş.
-- Süre yöneticinin beyanıdır (bitiş zamanı); süre dolunca ya da geri alınınca bu kayda bağlı plan erişimi kaldırılır
-- (başka geçerli dayanak — etkin paket ya da başka etkin hizmet — yoksa).
CREATE TABLE IF NOT EXISTS coaching_grants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source      text NOT NULL CHECK (source IN ('free', 'guest', 'external')),
  kinds       text[] NOT NULL,
  starts_at   timestamptz NOT NULL DEFAULT now(),
  ends_at     timestamptz NOT NULL,
  note        text,
  payment_ref text,
  granted_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at  timestamptz,
  revoked_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  ended_at    timestamptz,
  CONSTRAINT coaching_grants_period CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS idx_coaching_grants_member ON coaching_grants (member_id, ends_at DESC);
CREATE INDEX IF NOT EXISTS idx_coaching_grants_open ON coaching_grants (ends_at) WHERE revoked_at IS NULL AND ended_at IS NULL;

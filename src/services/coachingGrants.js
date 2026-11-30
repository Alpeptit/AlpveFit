// Yöneticinin verdiği koçluk hizmeti (ücretsiz / misafir / harici ödeme): verme, geri alma ve süre dolunca kapanma.
// Erişim kaldırılırken başka geçerli dayanak varsa (paket süresi sürmekte olan ödenmiş sipariş ya da aynı türü kapsayan başka
// etkin hizmet) o tür KORUNUR. Süre dolması çoklu sunucuda tek kez işlenir (FOR UPDATE SKIP LOCKED).
import { pool } from "../db/pool.js";
import { logAudit } from "../utils/auditLog.js";
import { emit } from "../utils/live.js";

export const GRANT_SOURCES = { free: "Ücretsiz", guest: "Misafir", external: "Harici ödeme" };

/** Bu üyede, verilen hizmet dışında hâlâ geçerli dayanağı olan türler. */
async function keptKinds(db, memberId, exceptGrantId) {
  const pkg = await db.query(
    `SELECT 1 FROM orders WHERE user_id = $1 AND status = 'paid' AND paid_at + make_interval(weeks => weeks) > now() LIMIT 1`, [memberId]);
  if (pkg.rows.length) return null;   // etkin paket: hiçbir tür kaldırılmaz
  const { rows } = await db.query(
    `SELECT DISTINCT unnest(kinds) AS k FROM coaching_grants
      WHERE member_id = $1 AND id <> $2 AND revoked_at IS NULL AND ended_at IS NULL AND starts_at <= now() AND ends_at > now()`, [memberId, exceptGrantId]);
  return new Set(rows.map((r) => r.k));
}
/** Hizmete bağlı erişimi (dayanağı kalmayan türleri) kaldırır; kaldırılan türleri döndürür.
 *  Yalnız hizmetle açılmış satırlar (via_grant) silinir; elle verilen ya da paketle açılan erişime dokunulmaz. */
export async function dropGrantAccess(db, grant) {
  const keep = await keptKinds(db, grant.member_id, grant.id);
  if (keep === null) return [];
  const drop = grant.kinds.filter((k) => !keep.has(k));
  if (!drop.length) return [];
  const { rows } = await db.query(`DELETE FROM member_access WHERE member_id = $1 AND kind = ANY($2::text[]) AND via_grant RETURNING kind`, [grant.member_id, drop]);
  return rows.map((r) => r.kind);
}

/** Süresi dolan hizmetleri kapatır; kapatılan sayısını döndürür. */
export async function expireGrants() {
  const client = await pool.connect();
  let n = 0;
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `UPDATE coaching_grants g SET ended_at = now()
         FROM (SELECT id FROM coaching_grants WHERE revoked_at IS NULL AND ended_at IS NULL AND ends_at <= now() ORDER BY ends_at LIMIT 100 FOR UPDATE SKIP LOCKED) due
        WHERE g.id = due.id RETURNING g.id, g.member_id, g.kinds, g.source`);
    for (const g of rows) {
      // v33 kararı: süre dolunca planlar görünmeye devam eder (erişim kaldırılmaz); koçluk hizmeti (haftalık kontrol, koç yanıtları) durur.
      await client.query(`INSERT INTO notifications (user_id, type, text) VALUES ($1, 'coaching', $2)`,
        [g.member_id, "Koçluk hizmetinizin süresi doldu. Planlarınızı panelinizde görmeye devam edebilirsiniz; haftalık kontrol ve koç yanıtları dönem yenilenince yeniden açılır."]);
      await logAudit(null, "coaching_grant_expired", "user", g.member_id, { grantId: g.id, accessKept: true }, null);
      n++;
    }
    await client.query("COMMIT");
    for (const g of rows) emit(g.member_id, "notif", { kind: "coaching" });
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally { client.release(); }
  return n;
}

let timer = null;
export function startCoachingGrantJob() {
  if (timer) return;
  const tick = () => expireGrants().catch((e) => console.error("[coaching-grants]", e.message));
  timer = setInterval(tick, 5 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 40 * 1000).unref?.();
}

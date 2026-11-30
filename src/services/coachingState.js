// v33: koçluk dönemi durumu. Karar: dönem (ödenmiş paket ya da yöneticinin verdiği hizmet) bitince üye planlarını GÖRMEYE DEVAM EDER;
// koçluk hizmeti (haftalık kontrol formu, hatırlatmalar, koç yanıtları) durur. Yönetici hizmeti elle GERİ ALIRSA erişim kalkar (ayrı yol).
// Dönem bitişi = paketlerin (paid_at + hafta) ve geri alınmamış hizmetlerin (ends_at) en geç olanı. Hiç dönem kaydı yoksa
// (ör. yöneticinin elle açtığı erişim) dönem "açık" sayılır.
import { pool } from "../db/pool.js";

/** Üye başına son dönem bitişi (alt sorgu; member_id, ends_at). Geri alınan hizmetler sayılmaz, süresi dolanlar sayılır. */
export const PERIOD_END_SQL = `
  SELECT m.member_id, max(m.ends_at) AS ends_at FROM (
    SELECT o.user_id AS member_id, o.paid_at + make_interval(weeks => o.weeks) AS ends_at FROM orders o WHERE o.status = 'paid' AND o.paid_at IS NOT NULL
    UNION ALL
    SELECT g.member_id, g.ends_at FROM coaching_grants g WHERE g.revoked_at IS NULL
  ) m GROUP BY m.member_id`;

/** Bir üyenin koçluk durumu: { hasAccess, active, endsAt } — active: erişimi var ve dönemi bitmemiş (ya da dönem kaydı yok). */
export async function coachingState(uid, db = pool) {
  const { rows } = await db.query(
    `SELECT EXISTS (SELECT 1 FROM member_access WHERE member_id = $1) AS has_access,
            (SELECT p.ends_at FROM (${PERIOD_END_SQL}) p WHERE p.member_id = $1) AS ends_at`, [uid]);
  const r = rows[0] || {};
  const endsAt = r.ends_at || null;
  return { hasAccess: !!r.has_access, endsAt, active: !!r.has_access && (!endsAt || new Date(endsAt).getTime() > Date.now()) };
}

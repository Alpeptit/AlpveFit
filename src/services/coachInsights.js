// v41: koç için içgörüler — "Dikkat gereken üyeler" ve üye zaman çizelgesi.
// Yalnız koçluk dönemi süren üyeler (erişimi var, dönemi bitmemiş). Uzman yalnız kendine atanmış üyeleri görür; yönetici tümünü.
// Kilo / bel kayıtları (Gelişim Günlüğü) yalnız üye koçuyla paylaşmayı açtıysa zaman çizelgesine girer.
// Haftalık kontrol formları (v31'den beri) yalnız yöneticiye açıktır: uzman ne form içeriğini ne de gönderim durumunu görür.
import { pool } from "../db/pool.js";
import { PERIOD_END_SQL } from "./coachingState.js";
import { attentionFlags } from "../utils/attention.js";

const TODAY = `(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const WEEK = `date_trunc('week', now() AT TIME ZONE 'Europe/Istanbul')::date`;
export async function attentionList(role, coachId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.full_name, u.user_code,
            to_char((SELECT min(granted_at) FROM member_access a WHERE a.member_id = u.id) AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS since,
            to_char(p.ends_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS ends_on,
            EXISTS (SELECT 1 FROM member_access a WHERE a.member_id = u.id AND a.kind = 'training') AS training,
            (SELECT to_char(max(week_start), 'YYYY-MM-DD') FROM checkins k WHERE k.member_id = u.id) AS last_ck,
            (SELECT count(DISTINCT log_date)::int FROM workout_logs w WHERE w.member_id = u.id AND w.log_date > ${TODAY} - 14) AS wl_recent,
            (SELECT count(DISTINCT log_date)::int FROM workout_logs w WHERE w.member_id = u.id AND w.log_date > ${TODAY} - 28 AND w.log_date <= ${TODAY} - 14) AS wl_prev,
            (SELECT to_char(max(log_date), 'YYYY-MM-DD') FROM workout_logs w WHERE w.member_id = u.id) AS last_wl,
            (SELECT to_char(max(ends_on), 'YYYY-MM-DD') FROM plans pl WHERE pl.member_id = u.id AND pl.status = 'published') AS plan_end,
            to_char(${TODAY}, 'YYYY-MM-DD') AS today, to_char(${WEEK}, 'YYYY-MM-DD') AS week
       FROM users u LEFT JOIN (${PERIOD_END_SQL}) p ON p.member_id = u.id
      WHERE u.role = 'user' AND EXISTS (SELECT 1 FROM member_access a WHERE a.member_id = u.id)
        AND (p.ends_at IS NULL OR p.ends_at > now())
        AND ($1::uuid IS NULL OR EXISTS (SELECT 1 FROM coach_clients c WHERE c.coach_id = $1 AND c.member_id = u.id))
      ORDER BY u.full_name LIMIT 1000`, [role === "admin" ? null : coachId]);
  const admin = role === "admin";
  return rows.map((r) => ({ id: r.id, full_name: r.full_name, user_code: r.user_code, flags: attentionFlags(r).filter((f) => admin || f.k !== "checkin") }))
    .filter((r) => r.flags.length)
    .sort((a, b) => b.flags.reduce((x, f) => x + f.sev, 0) - a.flags.reduce((x, f) => x + f.sev, 0) || a.full_name.localeCompare(b.full_name, "tr"));
}

/** Zaman çizelgesi (son 180 gün, en yeni önce): haftalık kontroller, kilo / bel (paylaşıldıysa), antrenman rekorları ve ilk kayıtlar,
 *  plan yayınları ve değişiklik notları, ödenen paketler. Her olay: { at (YYYY-MM-DD), k, title, text } */
export async function memberTimeline(memberId, { admin = false } = {}) {
  const [ck, body, wl, pl, od] = await Promise.all([
    pool.query(`SELECT to_char(week_start, 'YYYY-MM-DD') AS d, weight_kg::float AS w, adherence_nutrition AS an, adherence_training AS at, energy, sleep_hours::float AS sl,
                       to_char(reviewed_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS rv, to_char(created_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS c
                  FROM checkins WHERE member_id = $1 AND $2::boolean AND week_start >= ${TODAY} - 180 ORDER BY week_start`, [memberId, admin]),
    pool.query(`SELECT to_char(b.logged_on, 'YYYY-MM-DD') AS d, b.weight_kg::float AS w, b.waist_cm::float AS waist
                  FROM body_logs b JOIN users u ON u.id = b.user_id AND u.journal_share_coach
                 WHERE b.user_id = $1 AND b.logged_on >= ${TODAY} - 180 AND (b.weight_kg IS NOT NULL OR b.waist_cm IS NOT NULL) ORDER BY b.logged_on`, [memberId]),
    pool.query(`SELECT to_char(log_date, 'YYYY-MM-DD') AS d, exercise, sets, best_kg::float AS best, e1rm_kg::float AS e1 FROM workout_logs WHERE member_id = $1 ORDER BY log_date, exercise`, [memberId]),
    pool.query(`SELECT kind, title, to_char(published_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS d, change_note, to_char(change_note_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS cd
                  FROM plans WHERE member_id = $1 AND status <> 'draft' AND published_at >= now() - interval '180 days'`, [memberId]),
    pool.query(`SELECT package_key, weeks, to_char(paid_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS d FROM orders WHERE user_id = $1 AND status = 'paid' AND paid_at >= now() - interval '180 days'`, [memberId]),
  ]);
  // Olaylar dilden bağımsız döner ({ at, k, d }); metni arayüz kurar (Türkçe / İngilizce).
  const ev = [];
  for (const c of ck.rows) {
    ev.push({ at: c.c, k: "checkin", d: { w: c.w, an: c.an, at: c.at, en: c.energy, sl: c.sl } });
    if (c.rv) ev.push({ at: c.rv, k: "reply", d: {} });
  }
  let prevW = null;
  for (const b of body.rows) {
    ev.push({ at: b.d, k: "body", d: { w: b.w, diff: b.w != null && prevW != null ? Math.round((b.w - prevW) * 10) / 10 : null, waist: b.waist } });
    if (b.w != null) prevW = b.w;
  }
  const best = {}, firstDay = wl.rows.length ? wl.rows[0].d : null;
  if (firstDay) ev.push({ at: firstDay, k: "training", d: { ex: [...new Set(wl.rows.filter((r) => r.d === firstDay).map((r) => r.exercise))] } });
  for (const r of wl.rows) {
    const bw = !(r.best > 0), reps = r.sets.reduce((a, s) => Math.max(a, s.r), 0), m = bw ? "reps" : r.e1 != null ? "e1rm" : "top", val = bw ? reps : r.e1 != null ? r.e1 : r.best, b = best[r.exercise];
    if (b !== undefined && b[m] !== undefined && val > b[m]) ev.push({ at: r.d, k: "pr", d: { ex: r.exercise, m, v: val, prev: b[m] } });
    const o = best[r.exercise] || (best[r.exercise] = {});
    o[m] = o[m] === undefined ? val : Math.max(o[m], val);
  }
  for (const p of pl.rows) {
    ev.push({ at: p.d, k: "plan", d: { kind: p.kind, act: "pub", title: p.title } });
    if (p.change_note && p.cd && p.cd !== p.d) ev.push({ at: p.cd, k: "plan", d: { kind: p.kind, act: "upd", note: p.change_note } });
  }
  for (const o of od.rows) ev.push({ at: o.d, k: "order", d: { pkg: o.package_key, weeks: o.weeks } });
  const since = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
  return ev.filter((e) => e.at && e.at >= since).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, 300);
}

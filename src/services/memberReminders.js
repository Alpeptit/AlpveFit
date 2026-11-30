// v32: üye hatırlatmaları (her iki iş de atomik: hatırlatma kaydı ON CONFLICT ile bir kez yazılır; çoklu sunucuda tekrar gitmez).
//  1) Haftalık kontrol: Pazartesi 09:00'dan (Türkiye saati) Salı gün sonuna kadar, bu haftanın formunu doldurmamış koçluk üyelerine
//     haftada BİR panel bildirimi (açık sekmesi yoksa telefona itme). E-posta gönderilmez.
//  2) Yenileme: üyenin koçluk dönemi (ödenmiş paket ya da yöneticinin verdiği hizmet; hangisi daha geç biterse) bitmeden
//     7 ve 2 gün önce üyeye bildirim + e-posta, yöneticilere bildirim. Dönem uzarsa (yeni paket, yeni hizmet) yeni bitiş için yeniden hatırlatılır.
import { pool } from "../db/pool.js";
import { emit } from "../utils/live.js";
import { sendMail } from "../utils/mailer.js";
import { renewalMail } from "../utils/emailTemplates.js";
import { inCheckinWindow } from "../utils/checkinRules.js";

const TZ = "Europe/Istanbul";
const MEMBER_OK = `u.role = 'user' AND u.locked_at IS NULL AND u.email_verified_at IS NOT NULL`;

export async function runCheckinReminders(now = new Date(), { force = false } = {}) {
  if (!force && !inCheckinWindow(now)) return 0;
  const { rows } = await pool.query(
    `INSERT INTO checkin_reminders (member_id, week_start)
     SELECT DISTINCT a.member_id, wk.w
       FROM (SELECT date_trunc('week', $1::timestamptz AT TIME ZONE '${TZ}')::date AS w) wk
       JOIN member_access a ON true JOIN users u ON u.id = a.member_id
      WHERE ${MEMBER_OK}
        AND NOT EXISTS (SELECT 1 FROM checkins c WHERE c.member_id = a.member_id AND c.week_start = wk.w)
     ON CONFLICT DO NOTHING RETURNING member_id, to_char(week_start, 'YYYY-MM-DD') AS week_start`, [now]);
  for (const r of rows) {
    await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'checkin_due', $2, $3)`,
      [r.member_id, "Haftalık kontrol formunuzu doldurma zamanı. Koçunuz bu haftaki gelişiminizi bekliyor.", JSON.stringify({ week: r.week_start })]);
    emit(r.member_id, "notif", { kind: "checkin_due" });
  }
  return rows.length;
}

export const RENEW_STAGES = [["7d", 7], ["2d", 2]];

/** Üyelerin koçluk dönemi bitişi (paket ya da hizmet, en geç olanı); yalnız gelecekte bitenler. */
const PERIOD_SQL = `
  SELECT m.member_id, max(m.ends_at) AS ends_at FROM (
    SELECT o.user_id AS member_id, o.paid_at + make_interval(weeks => o.weeks) AS ends_at FROM orders o WHERE o.status = 'paid' AND o.paid_at IS NOT NULL
    UNION ALL
    SELECT g.member_id, g.ends_at FROM coaching_grants g WHERE g.revoked_at IS NULL AND g.ended_at IS NULL
  ) m GROUP BY m.member_id`;

export async function runRenewalReminders(now = new Date()) {
  let sent = 0;
  for (const [stage, days] of RENEW_STAGES) {
    const { rows } = await pool.query(
      `INSERT INTO renewal_reminders (member_id, ends_at, stage)
       SELECT p.member_id, p.ends_at, $2::text FROM (${PERIOD_SQL}) p JOIN users u ON u.id = p.member_id
        WHERE ${MEMBER_OK} AND p.ends_at > $1::timestamptz AND p.ends_at <= $1::timestamptz + make_interval(days => $3::int)
          AND EXISTS (SELECT 1 FROM member_access a WHERE a.member_id = p.member_id)
          -- 2 günlük hatırlatma gidecekse, aynı bitiş için 7 günlük artık gönderilmez (geç açılan sunucu iki bildirim yığmasın)
          AND ($2::text <> '7d' OR p.ends_at > $1::timestamptz + interval '2 days')
       ON CONFLICT DO NOTHING
       RETURNING member_id, ends_at`, [now, stage, days]);
    if (!rows.length) continue;
    const ids = rows.map((r) => r.member_id);
    const { rows: us } = await pool.query(`SELECT id, full_name, user_code, email, preferred_lang FROM users WHERE id = ANY($1::uuid[])`, [ids]);
    const { rows: admins } = await pool.query(`SELECT id FROM users WHERE role = 'admin' AND locked_at IS NULL`);
    const byId = new Map(us.map((u) => [u.id, u]));
    for (const r of rows) {
      const u = byId.get(r.member_id); if (!u) continue;
      const data = JSON.stringify({ stage, endsAt: r.ends_at, days });
      await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'renewal', $2, $3)`,
        [u.id, `Koçluk döneminiz ${days} gün içinde sona eriyor. Kesintisiz devam etmek için paketinizi yenileyebilirsiniz.`, data]);
      emit(u.id, "notif", { kind: "renewal" });
      for (const a of admins) {
        await pool.query(`INSERT INTO notifications (user_id, type, text, data) VALUES ($1, 'renewal_admin', $2, $3)`,
          [a.id, `${u.full_name} (${u.user_code || "—"}) üyesinin koçluk dönemi ${days} gün içinde sona eriyor.`, JSON.stringify({ stage, endsAt: r.ends_at, days, memberId: u.id })]);
        emit(a.id, "notif", { kind: "renewal_admin" });
      }
      if (u.email) await sendMail(u.email, renewalMail(u.preferred_lang, { endsAt: r.ends_at, days })).catch(() => {});
      sent++;
    }
  }
  return sent;
}

let timer = null;
export function startMemberReminderJobs() {
  if (timer) return;
  const tick = () => {
    runCheckinReminders().catch((e) => console.error("[checkin-reminder]", e.message));
    runRenewalReminders().catch((e) => console.error("[renewal-reminder]", e.message));
  };
  timer = setInterval(tick, 30 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 60 * 1000).unref?.();
}

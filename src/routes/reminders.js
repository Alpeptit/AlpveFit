// v33: öğün ve supplement saat hatırlatmaları (üye). Saatleri üye seçer; zamanı gelince telefona / bilgisayara bildirim gider
// (yalnız cihaz bildirimi açıksa). Bildirim listesine yazılmaz (kalabalık yapmasın). Beslenme ya da supplement planı olan üyelere açık.
import express from "express";
import { withAsyncErrors } from "../utils/asyncRoutes.js";
import { pool } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { checkHourlyActionLimit } from "../utils/rateLimit.js";
import { remindersIn } from "../utils/reminderRules.js";

export const remindersRouter = withAsyncErrors(express.Router());

async function allowed(uid) {
  const { rows } = await pool.query(`SELECT 1 FROM member_access WHERE member_id = $1 AND kind IN ('nutrition', 'supplement') LIMIT 1`, [uid]);
  return rows.length > 0;
}
const denied = (res) => res.status(403).json({ error: "Saat hatırlatmaları beslenme ya da supplement planı olan üyelere açıktır.", code: "no_access" });

remindersRouter.get("/plan-reminders", requireAuth, async (req, res) => {
  if (!(await allowed(req.user.sub))) return denied(res);
  const [r, s] = await Promise.all([
    pool.query(`SELECT enabled, times FROM plan_reminders WHERE member_id = $1`, [req.user.sub]),
    pool.query(`SELECT count(*)::int AS n FROM push_subscriptions WHERE user_id = $1`, [req.user.sub]),
  ]);
  res.setHeader("Cache-Control", "no-store");
  res.json({ enabled: !!(r.rows[0] && r.rows[0].enabled), times: r.rows[0] ? r.rows[0].times : [], devices: s.rows[0].n });
});

remindersRouter.put("/plan-reminders", requireAuth, async (req, res) => {
  const uid = req.user.sub;
  if (!(await allowed(uid))) return denied(res);
  if (!(await checkHourlyActionLimit(`plan-rem:${uid}`, "plan_reminders_save", 60))) return res.status(429).json({ error: "Çok sık kaydettiniz. Lütfen biraz sonra tekrar deneyin." });
  const v = remindersIn(req.body && req.body.times);
  if (v.error) return res.status(400).json({ error: v.error });
  const enabled = !!(req.body && req.body.enabled) && v.times.length > 0;
  await pool.query(
    `INSERT INTO plan_reminders (member_id, enabled, times) VALUES ($1, $2, $3)
     ON CONFLICT (member_id) DO UPDATE SET enabled = $2, times = $3, updated_at = now()`, [uid, enabled, JSON.stringify(v.times)]);
  res.json({ enabled, times: v.times });
});

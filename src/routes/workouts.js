// v32: antrenman kaydı (üye). Yalnız antrenman bölümü açık üyeler; bugün ve son 30 gün kaydedilebilir (Türkiye saati), ileri tarih yok.
import express from "express";
import { withAsyncErrors } from "../utils/asyncRoutes.js";
import { pool } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { checkHourlyActionLimit } from "../utils/rateLimit.js";
import { workoutIn, exerciseIn, rpeIn, LOG_BACK_DAYS, LOG_COLS } from "../utils/workout.js";
import { allowedExercises } from "./progress.js";

export const workoutsRouter = withAsyncErrors(express.Router());
import { isIsoDate } from "../utils/date.js";
const DATE_RE = { test: isIsoDate };   // v42: takvimde var olan tarih (yalnız biçim değil)
const TODAY = `(now() AT TIME ZONE 'Europe/Istanbul')::date`;

async function canLog(uid) {
  const { rows } = await pool.query(`SELECT 1 FROM member_access WHERE member_id = $1 AND kind = 'training'`, [uid]);
  return rows.length > 0;
}
const denied = (res) => res.status(403).json({ error: "Antrenman kaydı, antrenman programı olan üyelere açıktır.", code: "no_access" });

workoutsRouter.get("/workouts", requireAuth, async (req, res) => {
  if (!(await canLog(req.user.sub))) return denied(res);
  const ex = req.query.exercise ? exerciseIn(String(req.query.exercise)) : null;
  const { rows } = ex
    ? await pool.query(`SELECT ${LOG_COLS} FROM workout_logs WHERE member_id = $1 AND exercise = $2 ORDER BY log_date DESC LIMIT 120`, [req.user.sub, ex])
    : await pool.query(`SELECT ${LOG_COLS} FROM workout_logs WHERE member_id = $1 AND log_date >= ${TODAY} - 120 ORDER BY log_date DESC, exercise LIMIT 600`, [req.user.sub]);
  const { rows: t } = await pool.query(`SELECT to_char(${TODAY}, 'YYYY-MM-DD') AS d`);
  res.setHeader("Cache-Control", "no-store");
  // v40: koçun antrenman programındaki hareketler ("Kayıt ekle" listesi için)
  const exercises = ex ? [] : await allowedExercises(req.user.sub);
  res.json({ today: t[0].d, backDays: LOG_BACK_DAYS, rows, exercises });
});

workoutsRouter.put("/workouts", requireAuth, async (req, res) => {
  const uid = req.user.sub;
  if (!(await canLog(uid))) return denied(res);
  if (!(await checkHourlyActionLimit(`workout:${uid}`, "workout_save", 200))) return res.status(429).json({ error: "Çok sık kaydettiniz. Lütfen biraz sonra tekrar deneyin." });
  const b = req.body || {};
  const ex = exerciseIn(b.exercise); if (!ex) return res.status(400).json({ error: "Hareket adı geçersiz." });
  const date = String(b.date || "");
  if (!DATE_RE.test(date)) return res.status(400).json({ error: "Tarih geçersiz." });
  const { rows: dc } = await pool.query(`SELECT $1::date <= ${TODAY} AS ok_max, $1::date >= ${TODAY} - $2::int AS ok_min`, [date, LOG_BACK_DAYS]);
  if (!dc[0].ok_max) return res.status(400).json({ error: "İleri bir tarihe kayıt yapılamaz." });
  if (!dc[0].ok_min) return res.status(400).json({ error: `En fazla ${LOG_BACK_DAYS} gün öncesine kayıt yapılabilir.` });
  if (Array.isArray(b.sets) && b.sets.length === 0) {
    await pool.query(`DELETE FROM workout_logs WHERE member_id = $1 AND exercise = $2 AND log_date = $3`, [uid, ex, date]);
    return res.json({ deleted: true });
  }
  const w = workoutIn(b.sets); if (w.error) return res.status(400).json({ error: w.error });
  const rp = rpeIn(b.rpe); if (rp.error) return res.status(400).json({ error: rp.error });
  const note = typeof b.note === "string" ? b.note.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 300) || null : null;
  const { rows } = await pool.query(
    `INSERT INTO workout_logs (member_id, log_date, exercise, sets, best_kg, e1rm_kg, volume_kg, note, rpe) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (member_id, exercise, log_date) DO UPDATE SET sets = $4, best_kg = $5, e1rm_kg = $6, volume_kg = $7, note = $8, rpe = $9, updated_at = now()
     RETURNING ${LOG_COLS}`, [uid, date, ex, JSON.stringify(w.sets), w.best, w.e1rm, w.volume, note, rp.rpe]);
  res.json(rows[0]);
});

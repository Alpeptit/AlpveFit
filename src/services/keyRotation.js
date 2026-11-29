// ENCRYPTION_KEY yenileme: ENCRYPTION_KEY_PREVIOUS tanımlıyken açılışta, eski anahtarla şifrelenmiş Google Authenticator
// anahtarları (totp_secret, totp_pending_secret) güncel anahtarla yeniden şifrelenir. Bitince günlükte
// "ENCRYPTION_KEY_PREVIOUS kaldırılabilir" yazar. Eşzamanlı iki süreç advisory lock ile sıraya girer; işlem tekrarlanabilir.
import { pool } from "../db/pool.js";
import { reencrypt } from "../utils/crypto.js";

const LOCK_KEY = "774410259014";
const COLS = ["totp_secret", "totp_pending_secret"];

export async function reencryptSecrets({ log = console } = {}) {
  const client = await pool.connect();
  const out = { updated: 0, current: 0, failed: 0 };
  try {
    const { rows: l } = await client.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK_KEY]);
    if (!l[0].ok) return { ...out, busy: true };
    try {
      for (const col of COLS) {
        const { rows } = await client.query(`SELECT id, ${col} AS v FROM users WHERE ${col} IS NOT NULL`);
        for (const r of rows) {
          const res = reencrypt(r.v);
          if (res.current) { out.current++; continue; }
          if (res.error) { out.failed++; continue; }
          // yalnız okunduğu andan beri değişmediyse yaz (bu arada kullanıcı yeniden kurduysa dokunma)
          const u = await client.query(`UPDATE users SET ${col} = $2 WHERE id = $1 AND ${col} = $3 RETURNING id`, [r.id, res.value, r.v]);
          out.updated += u.rows.length;
        }
      }
    } finally { await client.query(`SELECT pg_advisory_unlock($1)`, [LOCK_KEY]); }
  } finally { client.release(); }
  log.log(`[key-rotation] Yeniden şifrelenen: ${out.updated}, zaten güncel: ${out.current}, çözülemeyen: ${out.failed}.` +
    (out.failed === 0 ? " ENCRYPTION_KEY_PREVIOUS artık kaldırılabilir." : " Çözülemeyen kayıtlar var; ENCRYPTION_KEY_PREVIOUS'ı KALDIRMAYIN ve değerleri kontrol edin."));
  return out;
}

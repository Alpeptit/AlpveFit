import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

// Anahtarı tam 32 byte'a (AES-256) sabitlemek için hash'liyoruz — .env'ye herhangi bir uzunlukta metin konabilir.
function keyFrom(raw) { return crypto.createHash("sha256").update(raw).digest(); }
function getKey() {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw || raw.length < 32) {
    throw new Error("ENCRYPTION_KEY tanımsız veya çok kısa (en az 32 karakter olmalı).");
  }
  return keyFrom(raw);
}
/** Anahtar yenileme sırasında eski anahtar (ENCRYPTION_KEY_PREVIOUS). Yalnız okuma için kullanılır; yeni veri daima güncel anahtarla yazılır. */
function previousKey() {
  const raw = process.env.ENCRYPTION_KEY_PREVIOUS;
  return raw && raw.length >= 32 && raw !== process.env.ENCRYPTION_KEY ? keyFrom(raw) : null;
}

/** Şifreler — TOTP gizli anahtarı gibi, daha sonra GERİ OKUNMASI gereken veriler için. */
export function encrypt(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // iv + authTag + şifreli veri, tek bir base64 metin olarak saklanır
  return Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

function decryptWith(key, stored) {
  const buf = Buffer.from(stored, "base64");
  const iv = buf.subarray(0, 12);
  const authTag = buf.subarray(12, 28);
  const encrypted = buf.subarray(28);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/** Önce güncel anahtarla çözer; olmazsa (yenileme sürerken) eski anahtarla dener. İkisi de olmazsa hata fırlatır. */
export function decrypt(stored) {
  try { return decryptWith(getKey(), stored); } catch (e) {
    const prev = previousKey();
    if (!prev) throw e;
    return decryptWith(prev, stored);
  }
}

/**
 * Anahtar yenileme: eski anahtarla şifrelenmiş değeri güncel anahtarla yeniden şifreler.
 * Dönüş: { value } (yeniden şifrelendi) | { current: true } (zaten güncel) | { error: true } (hiçbir anahtarla çözülemedi).
 */
export function reencrypt(stored) {
  try { decryptWith(getKey(), stored); return { current: true }; } catch { /* eski anahtar denenecek */ }
  const prev = previousKey();
  if (!prev) return { error: true };
  try { return { value: encrypt(decryptWith(prev, stored)) }; } catch { return { error: true }; }
}

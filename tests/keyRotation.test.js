// ENCRYPTION_KEY yenileme: eski anahtar ENCRYPTION_KEY_PREVIOUS'ta dururken eski kayıtlar okunur, yeniden şifrelenir; yeni yazım güncel anahtarla.
import test from "node:test";
import assert from "node:assert/strict";
import { encrypt, decrypt, reencrypt } from "../src/utils/crypto.js";

const OLD = "eski-anahtar-".padEnd(40, "x"), NEW = "yeni-anahtar-".padEnd(40, "y");
function withKeys(cur, prev, fn) {
  const a = process.env.ENCRYPTION_KEY, b = process.env.ENCRYPTION_KEY_PREVIOUS;
  process.env.ENCRYPTION_KEY = cur; if (prev) process.env.ENCRYPTION_KEY_PREVIOUS = prev; else delete process.env.ENCRYPTION_KEY_PREVIOUS;
  try { return fn(); } finally { process.env.ENCRYPTION_KEY = a; if (b === undefined) delete process.env.ENCRYPTION_KEY_PREVIOUS; else process.env.ENCRYPTION_KEY_PREVIOUS = b; }
}

test("eski anahtarla yazılan değer, yenileme sırasında okunur ve güncel anahtara taşınır", () => {
  const oldCt = withKeys(OLD, null, () => encrypt("JBSWY3DPEHPK3PXP"));
  withKeys(NEW, null, () => assert.throws(() => decrypt(oldCt)));                       // eski anahtar verilmeden okunamaz
  withKeys(NEW, OLD, () => {
    assert.equal(decrypt(oldCt), "JBSWY3DPEHPK3PXP");                                  // yenileme sırasında okunur
    const r = reencrypt(oldCt); assert.ok(r.value);
    assert.equal(reencrypt(r.value).current, true);                                     // ikinci çalıştırmada dokunulmaz
  });
  const moved = withKeys(NEW, OLD, () => reencrypt(oldCt).value);
  withKeys(NEW, null, () => assert.equal(decrypt(moved), "JBSWY3DPEHPK3PXP"));          // eski anahtar kaldırılınca da okunur
});

test("hiçbir anahtarla çözülemeyen değer hata olarak bildirilir", () => {
  const ct = withKeys("baska-bir-anahtar-".padEnd(40, "z"), null, () => encrypt("x"));
  withKeys(NEW, OLD, () => assert.equal(reencrypt(ct).error, true));
});

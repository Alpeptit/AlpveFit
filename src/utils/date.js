// v42: takvimde gerçekten var olan YYYY-AA-GG tarihi mi? (biçim tek başına yetmez: "2026-02-30" ya da "2026-13-45"
// PostgreSQL'de ::date dönüşümünde hata verir ve istek 500 ile düşerdi). Yıl 1900–2100 arasıyla sınırlıdır.
export function isIsoDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === "string" ? s : "");
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

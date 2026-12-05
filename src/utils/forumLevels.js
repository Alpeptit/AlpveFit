// Forum seviyeleri — etkinlik puanına göre otomatik; yönetici elle seviye verebilir (otomatik sistemden bağımsızdır).
// Moderatör ve Admin seviye değildir, yalnız ATAMA ile verilir (forum_role = moderator, users.role = admin).
//
// Puan = konu × 5 + mesaj × 2 + alınan beğeni × 3 − alınan beğenmeme × 2 − haklı bulunan şikâyet × 25
// (alt sınır 0). Şikâyet yalnız inceleme sonunda HAKLI bulunursa düşer; yapılan her şikâyet puanı etkilemez.
export const LEVELS = [
  { n: 1, name: "Yeni Başlayan", min: 0 },
  { n: 2, name: "Barın Çırağı", min: 50 },
  { n: 3, name: "Pump Avcısı", min: 150 },     // kullanıcılar arası mesajlaşma bu seviyede açılır
  { n: 4, name: "Demir Eri", min: 400 },
  { n: 5, name: "Hacim Ustası", min: 900 },
  { n: 6, name: "Sahne Savaşçısı", min: 1800 },
  { n: 7, name: "Demir Efsanesi", min: 3500 },
  { n: 8, name: "Ayna Tanrısı", min: 6000 },
];
export const MESSAGING_LEVEL = 3;

// v34: puan tablosu üyeye de gösterilir (forum ayarları › Seviye: ilerleme çubuğu, sıralama, puan kuralları).
export const POINTS = { topic: 5, post: 2, like: 3, dislike: -2, upheld: -25 };
export const SCORE_SQL = (f = "f") => `greatest(0, coalesce(${f}.topics,0) * ${POINTS.topic} + coalesce(${f}.posts,0) * ${POINTS.post} + coalesce(${f}.likes,0) * ${POINTS.like} + coalesce(${f}.dislikes,0) * (${POINTS.dislike}) + coalesce(${f}.reports_upheld,0) * (${POINTS.upheld}))`;
export function forumScore(p) {
  if (!p) return 0;
  const s = (p.topics || 0) * POINTS.topic + (p.posts || 0) * POINTS.post + (p.likes || 0) * POINTS.like + (p.dislikes || 0) * POINTS.dislike + (p.reports_upheld || 0) * POINTS.upheld;
  return Math.max(0, s);
}
/** Seviye içindeki ilerleme: { score, levelMin, nextMin, pct } — en üst seviyede nextMin null, pct 100. */
export function levelProgress(score, n) {
  const cur = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, n - 1))], nx = LEVELS[cur.n] || null;
  if (!nx) return { score, levelMin: cur.min, nextMin: null, pct: 100 };
  const pct = Math.max(0, Math.min(100, Math.round(((score - cur.min) / (nx.min - cur.min)) * 100)));
  return { score, levelMin: cur.min, nextMin: nx.min, pct };
}
/** Kullanıcının forum unvanı: admin → "AlpveFit" (marka hesabı), moderatör → "Moderatör", aksi hâlde elle verilen ya da puana göre seviye. */
export const HIDE_ONLINE_LEVEL = 3;   // çevrimiçi durumunu gizleme: Pump Avcısı ve üstü
export function forumLevel(p, role) {
  // marka hesapları (yönetici ve resmî hesap): forumda AlpveFit logosu ve marka imzasıyla görünür
  if (p && p.is_official) return { n: 11, name: "AlpveFit Rehber", assigned: true, official: true, brand: true };
  if (role === "admin") return { n: 10, name: "AlpveFit", assigned: true, brand: true };
  if (p && p.forum_role === "moderator") return { n: 9, name: "Moderatör", assigned: true };
  const score = forumScore(p);
  if (p && p.level_override) { const l = LEVELS[p.level_override - 1]; return { n: l.n, name: l.name, manual: true, score }; }
  let cur = LEVELS[0];
  for (const l of LEVELS) if (score >= l.min) cur = l;
  return { n: cur.n, name: cur.name, score };
}

/** Başkalarına gösterilecek seviye bilgisi: yalnız ad ve sıra. Seviyenin elle mi verildiği dışarı verilmez (yalnız denetim kaydında).
 *  v34: üyenin KENDİ puanı ve ilerlemesi yalnız kendisine (forum ayarları) gösterilir. */
export function publicLevel(l) { return { n: l.n, name: l.name, assigned: !!l.assigned, official: !!l.official, brand: !!l.brand }; }

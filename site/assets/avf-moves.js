/* AlpveFit — hareket gösterimi ("İzle"). Her hareket bir hareket kalıbına (squat, hinge, bench, row, curl …) eşlenir;
   kaslı figür iki poz arasında yumuşakça hareket eder, çalışan kaslar renklenir (birincil: koyu, ikincil: açık).
   Çizim tamamen yerel SVG'dir (dış kaynak yok). Hareket azaltma tercihi açıksa figür hareket etmez, iki poz yan yana gösterilir. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h, NS = "http://www.w3.org/2000/svg";
  function T(x) { return AVF.t ? AVF.t(x) : x; }
  var L = { shin: 36, thigh: 40, torso: 50, neck: 13, head: 10.5, ua: 29, fa: 26, hand: 7, foot: 13 };
  var RAD = Math.PI / 180;
  function dir(a, len, p) { return [p[0] + Math.cos(a * RAD) * len, p[1] + Math.sin(a * RAD) * len]; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpAng(a, b, t) { var d = ((b - a + 540) % 360) - 180; return a + d * t; }

  // ------------------------------------------------------------------ kaslar
  var MUSCLE_TR = { chest: "Göğüs", frontDelt: "Ön omuz", sideDelt: "Yan omuz", rearDelt: "Arka omuz", triceps: "Arka kol", biceps: "Ön kol (biceps)", forearms: "Önkol",
    lats: "Kanat (latissimus)", traps: "Trapez", lowerBack: "Bel", abs: "Karın", obliques: "Yan karın", glutes: "Kalça", quads: "Ön bacak (quadriceps)", hamstrings: "Arka bacak", calves: "Baldır", adductors: "İç bacak", heart: "Kalp ve dolaşım" };
  // [segment, konum (0–1), yön (+1 ön, -1 arka, 0 orta), yarıçap x, yarıçap y]
  var MSIDE = { chest: ["torso", 0.22, 1, 11, 5.5], abs: ["torso", 0.66, 1, 12, 5], obliques: ["torso", 0.6, 0, 9, 5], lats: ["torso", 0.38, -1, 13, 6], traps: ["torso", 0.06, -1, 8, 5], lowerBack: ["torso", 0.82, -1, 9, 4.5],
    frontDelt: ["ua", 0.1, 1, 7, 5.5], sideDelt: ["ua", 0.1, 0, 7, 6], rearDelt: ["ua", 0.1, -1, 7, 5.5], biceps: ["ua", 0.52, 1, 10, 4.2], triceps: ["ua", 0.5, -1, 10, 4.6], forearms: ["fa", 0.32, 0, 9, 4],
    glutes: ["thigh", 0.02, -1, 9, 8], quads: ["thigh", 0.47, 1, 15, 5.8], hamstrings: ["thigh", 0.52, -1, 14, 5], adductors: ["thigh", 0.3, 0, 10, 4], calves: ["shin", 0.3, -1, 10, 5] };

  // ------------------------------------------------------------------ pozlar (yan görünüm; figür sağa bakar; açılar ekran yönü: 0 sağ, 90 aşağı, -90 yukarı)
  // root: "ankle" (ayak sabit: s = ayak bileği→diz, th = diz→kalça) ya da "hip" (kalça noktası; l1 = kalça→diz, l2 = diz→ayak bileği)
  // t: kalça→boyun · a1: omuz→dirsek · a2: dirsek→bilek · far: uzak taraf uzuvları (yoksa yakın tarafın kopyası)
  var STAND = { root: "ankle", at: [104, 182], s: -90, th: -90, t: -90, a1: 92, a2: 92, foot: 0 };
  function P(o) { var x = {}, k; for (k in STAND) x[k] = STAND[k]; for (k in o) x[k] = o[k]; return x; }
  var BENCH = { x: 52, y: 128, w: 110, h: 8 };
  var PAT = {
    squat: { a: P({ a1: 160, a2: -55, eq: "barbell" }), b: P({ s: -58, th: -158, t: -58, a1: 175, a2: -40, eq: "barbell" }), m: [["quads", "glutes"], ["hamstrings", "lowerBack", "abs"]], cue: "Göğüs dik, dizler ayak uçlarıyla aynı yönde; kalçayı geriye ve aşağı indir." },
    goblet: { a: P({ a1: 115, a2: -70, eq: "dumbbell" }), b: P({ s: -55, th: -160, t: -66, a1: 120, a2: -60, eq: "dumbbell" }), m: [["quads", "glutes"], ["abs", "hamstrings"]], cue: "Ağırlığı göğsünde tut; gövdeyi dik tutarak çömel." },
    legpress: { a: { root: "hip", hip: [92, 142], t: -150, l1: -62, l2: 8, a1: 90, a2: 0, eq: "sled", bench: { x: 46, y: 146, w: 56, h: 8, tilt: -30 } }, b: { root: "hip", hip: [92, 142], t: -150, l1: -34, l2: -34, a1: 90, a2: 0, eq: "sled", bench: { x: 46, y: 146, w: 56, h: 8, tilt: -30 } }, m: [["quads", "glutes"], ["hamstrings", "calves"]], cue: "Bel minderden kalkmadan it; dizleri tam kilitleme." },
    hinge: { a: P({ eq: "barbell" }), b: P({ s: -78, th: -136, t: -22, a1: 88, a2: 90, eq: "barbell" }), m: [["hamstrings", "glutes", "lowerBack"], ["traps", "forearms", "quads"]], cue: "Sırt düz; hareketi kalçadan başlat, bar bacaklara yakın kalsın." },
    goodmorning: { a: P({ a1: 160, a2: -55, eq: "barbell" }), b: P({ s: -84, th: -112, t: -14, a1: 175, a2: -40, eq: "barbell" }), m: [["hamstrings", "lowerBack"], ["glutes"]], cue: "Dizler hafif bükük, sırt düz; kalçayı geriye it." },
    lunge: { a: P({ at: [126, 182], far: { l1: 108, l2: 112 }, eq: "dumbbell" }), b: P({ at: [126, 182], s: -62, th: -150, far: { l1: 100, l2: 165 }, eq: "dumbbell" }), m: [["quads", "glutes"], ["hamstrings", "adductors", "calves"]], cue: "Ön diz ayak bileği hizasında; arka diz yere yaklaşsın." },
    legext: { a: { root: "hip", hip: [84, 128], t: -96, l1: -4, l2: 96, a1: 95, a2: 20, seat: true, eq: "pad" }, b: { root: "hip", hip: [84, 128], t: -96, l1: -4, l2: -8, a1: 95, a2: 20, seat: true, eq: "pad" }, m: [["quads"], []], cue: "Bacağı kontrollü uzat, tepe noktada bir an sık." },
    legcurl: { a: { root: "hip", hip: [108, 122], t: -2, l1: 180, l2: 178, a1: 80, a2: 10, bench: { x: 40, y: 128, w: 128, h: 8 }, eq: "pad" }, b: { root: "hip", hip: [108, 122], t: -2, l1: 180, l2: -62, a1: 80, a2: 10, bench: { x: 40, y: 128, w: 128, h: 8 }, eq: "pad" }, m: [["hamstrings"], ["calves"]], cue: "Kalçayı minderden kaldırmadan topuğu kalçaya doğru çek." },
    calf: { a: P({ eq: "none" }), b: P({ at: [104, 172], foot: 30, eq: "none" }), m: [["calves"], []], cue: "Parmak ucunda yüksel, tepe noktada bekle, kontrollü in." },
    hipthrust: { a: { root: "ankle", at: [150, 182], s: -96, th: 148, t: 196, a1: 34, a2: 8, bench: { x: 38, y: 132, w: 34, h: 50 }, eq: "barbell" }, b: { root: "ankle", at: [150, 182], s: -96, th: 182, t: 178, a1: 14, a2: -6, bench: { x: 38, y: 132, w: 34, h: 50 }, eq: "barbell" }, m: [["glutes"], ["hamstrings", "quads"]], cue: "Çeneyi göğse yakın tut; kalçayı sıkarak yukarı it." },
    bridge: { a: { root: "ankle", at: [150, 182], s: -60, th: 160, t: 178, a1: 10, a2: 0, eq: "none", floor: true }, b: { root: "ankle", at: [150, 182], s: -60, th: 186, t: 166, a1: 10, a2: 0, eq: "none", floor: true }, m: [["glutes"], ["hamstrings"]], cue: "Topuklardan it, kalçayı sık; beli aşırı kavislendirme." },
    kick: { a: P({ far: { l1: 92, l2: 92 }, eq: "none" }), b: P({ far: { l1: 140, l2: 128 }, eq: "none" }), m: [["glutes"], ["hamstrings"]], cue: "Gövdeyi sabit tut; bacağı kalçayı sıkarak geriye götür." },
    bench: { a: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: 112, a2: -84, bench: BENCH, eq: "barbell" }, b: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: -88, a2: -88, bench: BENCH, eq: "barbell" }, m: [["chest"], ["frontDelt", "triceps"]], cue: "Kürek kemiklerini sıkıştır; barı göğüs hizasına kontrollü indir." },
    incline: { a: { root: "hip", hip: [124, 128], t: 205, l1: 10, l2: 92, a1: 118, a2: -76, bench: { x: 60, y: 132, w: 96, h: 8, tilt: -25 }, eq: "barbell" }, b: { root: "hip", hip: [124, 128], t: 205, l1: 10, l2: 92, a1: -70, a2: -70, bench: { x: 60, y: 132, w: 96, h: 8, tilt: -25 }, eq: "barbell" }, m: [["chest", "frontDelt"], ["triceps"]], cue: "Üst göğsü hedefle; dirsekleri gövdeye 45° açıyla tut." },
    fly: { a: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: 128, a2: 112, bench: BENCH, eq: "dumbbell" }, b: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: -88, a2: -96, bench: BENCH, eq: "dumbbell" }, m: [["chest"], ["frontDelt"]], cue: "Dirsekler hafif bükük; kolları yay çizerek göğüs üstünde birleştir." },
    cablefly: { a: P({ s: -84, th: -88, t: -80, a1: 178, a2: 170, eq: "cable", anchor: [30, 60] }), b: P({ s: -84, th: -88, t: -80, a1: 30, a2: 50, eq: "cable", anchor: [30, 60] }), m: [["chest"], ["frontDelt"]], cue: "Göğsü sıkarak elleri önde birleştir; dirsek açısını sabit tut." },
    pecdeck: { a: { root: "hip", hip: [92, 130], t: -92, l1: 0, l2: 92, a1: 176, a2: -88, seat: true, eq: "none" }, b: { root: "hip", hip: [92, 130], t: -92, l1: 0, l2: 92, a1: 6, a2: -88, seat: true, eq: "none" }, m: [["chest"], ["frontDelt"]], cue: "Kolları önde birleştir, göğsü sık; kontrollü aç." },
    pushup: { a: { root: "ankle", at: [36, 178], s: -9, th: -9, t: -9, ik: [152, 183], bend: -1, foot: -70, eq: "none", floor: true }, b: { root: "ankle", at: [36, 178], s: -24, th: -24, t: -24, ik: [152, 183], bend: -1, foot: -70, eq: "none", floor: true }, m: [["chest", "triceps"], ["frontDelt", "abs"]], cue: "Vücut tek çizgi; göğsü yere yaklaştır ve it." },
    dip: { a: { root: "hip", hip: [100, 120], t: -84, l1: 110, l2: 160, ik: [110, 126], bend: -1, eq: "bars", barY: 126 }, b: { root: "hip", hip: [100, 140], t: -72, l1: 110, l2: 160, ik: [110, 126], bend: -1, eq: "bars", barY: 126 }, m: [["triceps", "chest"], ["frontDelt"]], cue: "Omuzları kulaklardan uzak tut; dirsekler 90°'ye kadar insin." },
    ohp: { a: P({ a1: 108, a2: -76, eq: "barbell" }), b: P({ a1: -86, a2: -86, eq: "barbell" }), m: [["frontDelt", "sideDelt"], ["triceps", "traps"]], cue: "Karın ve kalça sıkı; barı başın üstünde kilitle." },
    pressfront: { a: { root: "hip", hip: [88, 128], t: -96, l1: 0, l2: 92, a1: 112, a2: -30, seat: true, eq: "handle" }, b: { root: "hip", hip: [88, 128], t: -96, l1: 0, l2: 92, a1: 2, a2: 2, seat: true, eq: "handle" }, m: [["chest"], ["frontDelt", "triceps"]], cue: "Kürek kemikleri sabit; kolları ileri it, tam kilitleme." },
    lateral: { view: "front", a: { a1: 84, a2: 86, eq: "dumbbell" }, b: { a1: 4, a2: 8, eq: "dumbbell" }, m: [["sideDelt"], ["traps", "frontDelt"]], cue: "Dirsekler hafif bükük; kolları omuz hizasına kadar yana kaldır." },
    upright: { view: "front", a: { a1: 80, a2: 98, eq: "barbell" }, b: { a1: -12, a2: 120, eq: "barbell" }, m: [["sideDelt", "traps"], ["biceps"]], cue: "Dirsekleri yukarı ve dışa götür; barı vücuda yakın çek." },
    shrug: { view: "front", a: { a1: 88, a2: 90, eq: "dumbbell", sh: 0 }, b: { a1: 88, a2: 90, eq: "dumbbell", sh: -7 }, m: [["traps"], ["forearms"]], cue: "Omuzları kulaklara doğru kaldır, bir an bekle, kontrollü bırak." },
    frontraise: { a: P({ eq: "dumbbell" }), b: P({ a1: -6, a2: -6, eq: "dumbbell" }), m: [["frontDelt"], ["chest"]], cue: "Kolları omuz hizasına kadar öne kaldır; gövdeyi sallama." },
    reardelt: { a: P({ s: -80, th: -130, t: -24, a1: 86, a2: 92, eq: "dumbbell" }), b: P({ s: -80, th: -130, t: -24, a1: 164, a2: 168, eq: "dumbbell" }), m: [["rearDelt"], ["traps"]], cue: "Öne eğil, kolları yana ve geriye aç; kürek kemiklerini sık." },
    facepull: { a: P({ a1: 0, a2: 0, eq: "cable", anchor: [196, 54] }), b: P({ a1: -168, a2: -50, eq: "cable", anchor: [196, 54] }), m: [["rearDelt"], ["traps"]], cue: "İpi yüz hizasına çek, dirsekleri yukarıda ve dışarıda tut." },
    pullup: { a: { root: "hip", hip: [100, 118], t: -90, l1: 100, l2: 150, ik: [104, 10], bend: -1, eq: "pullbar", barY: 10, nofloor: true }, b: { root: "hip", hip: [100, 88], t: -84, l1: 100, l2: 150, ik: [104, 10], bend: -1, eq: "pullbar", barY: 10, nofloor: true }, m: [["lats"], ["biceps", "rearDelt", "forearms"]], cue: "Göğsü bara doğru çek, dirsekleri aşağı ve geriye götür." },
    pulldown: { a: { root: "hip", hip: [92, 130], t: -96, l1: 0, l2: 92, a1: -84, a2: -84, seat: true, eq: "cable", anchor: [106, 4] }, b: { root: "hip", hip: [92, 130], t: -104, l1: 0, l2: 92, a1: 122, a2: -72, seat: true, eq: "cable", anchor: [106, 4] }, m: [["lats"], ["biceps", "rearDelt"]], cue: "Barı üst göğse çek; gövdeyi geriye savurma." },
    straightarm: { a: P({ s: -84, th: -96, t: -70, a1: -50, a2: -50, eq: "cable", anchor: [150, 10] }), b: P({ s: -84, th: -96, t: -70, a1: 96, a2: 96, eq: "cable", anchor: [150, 10] }), m: [["lats"], ["triceps", "abs"]], cue: "Kollar düz; barı kalçaya doğru yay çizerek indir." },
    row: { a: P({ s: -80, th: -132, t: -26, a1: 88, a2: 90, eq: "barbell" }), b: P({ s: -80, th: -132, t: -26, a1: 168, a2: 74, eq: "barbell" }), m: [["lats", "rearDelt"], ["biceps", "traps", "lowerBack"]], cue: "Sırt düz, öne eğik; ağırlığı göbeğe doğru çek." },
    seatedrow: { a: { root: "hip", hip: [70, 150], t: -86, l1: -12, l2: 8, a1: 2, a2: 2, eq: "cable", anchor: [196, 150] }, b: { root: "hip", hip: [70, 150], t: -96, l1: -12, l2: 8, a1: 168, a2: 14, eq: "cable", anchor: [196, 150] }, m: [["lats", "rearDelt"], ["biceps", "traps"]], cue: "Göğüs dik; tutacağı karına çek, kürek kemiklerini sık." },
    hyper: { a: { root: "hip", hip: [108, 104], t: 58, l1: 154, l2: 154, a1: 120, a2: 120, eq: "pad", bench: { x: 70, y: 110, w: 58, h: 8, tilt: 26 }, nofloor: false }, b: { root: "hip", hip: [108, 104], t: -16, l1: 154, l2: 154, a1: 170, a2: 170, eq: "pad", bench: { x: 70, y: 110, w: 58, h: 8, tilt: 26 } }, m: [["lowerBack", "glutes"], ["hamstrings"]], cue: "Gövdeyi kalçadan bükerek in; vücut düz çizgi olana kadar kalk." },
    curl: { a: P({ a1: 94, a2: 92, eq: "dumbbell" }), b: P({ a1: 96, a2: -68, eq: "dumbbell" }), m: [["biceps"], ["forearms"]], cue: "Dirsekleri gövdenin yanında sabit tut; sallanmadan bük." },
    preacher: { a: { root: "hip", hip: [70, 130], t: -84, l1: 0, l2: 92, a1: 52, a2: 46, eq: "barbell", pad: true }, b: { root: "hip", hip: [70, 130], t: -84, l1: 0, l2: 92, a1: 52, a2: -64, eq: "barbell", pad: true }, m: [["biceps"], ["forearms"]], cue: "Üst kol mindere yaslı; ağırlığı tam açmadan kontrollü indir." },
    wrist: { a: { root: "hip", hip: [70, 130], t: -70, l1: 0, l2: 92, a1: 60, a2: 4, hand: 40, eq: "dumbbell" }, b: { root: "hip", hip: [70, 130], t: -70, l1: 0, l2: 92, a1: 60, a2: 4, hand: -40, eq: "dumbbell" }, m: [["forearms"], []], cue: "Önkol sabit; yalnız bilekten hareket et." },
    pushdown: { a: P({ a1: 96, a2: -42, eq: "cable", anchor: [126, 8] }), b: P({ a1: 96, a2: 88, eq: "cable", anchor: [126, 8] }), m: [["triceps"], []], cue: "Dirsekleri gövdeye kilitle; yalnız önkolları aşağı it." },
    overhead: { a: P({ a1: -100, a2: 100, eq: "dumbbell" }), b: P({ a1: -100, a2: -96, eq: "dumbbell" }), m: [["triceps"], []], cue: "Dirsekler başın yanında sabit; ağırlığı yukarı it." },
    skull: { a: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: -102, a2: 168, bench: BENCH, eq: "barbell" }, b: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: -102, a2: -96, bench: BENCH, eq: "barbell" }, m: [["triceps"], []], cue: "Üst kol sabit; barı alnına doğru kontrollü indir, it." },
    kickback: { a: P({ s: -80, th: -130, t: -22, a1: 168, a2: 92, eq: "dumbbell" }), b: P({ s: -80, th: -130, t: -22, a1: 168, a2: 170, eq: "dumbbell" }), m: [["triceps"], ["rearDelt"]], cue: "Üst kol gövdeye paralel; önkolu geriye uzat." },
    crunch: { a: { root: "hip", hip: [124, 172], t: 180, l1: -60, l2: 60, a1: 34, a2: -40, eq: "none", floor: true, armRel: true }, b: { root: "hip", hip: [124, 172], t: 214, l1: -60, l2: 60, a1: 34, a2: -40, eq: "none", floor: true, armRel: true }, m: [["abs"], ["obliques"]], cue: "Beli yerden kaldırmadan omuzları kaldır; karnı sık." },
    legraise: { a: { root: "hip", hip: [100, 114], t: -90, l1: 92, l2: 92, ik: [102, 6], bend: -1, eq: "pullbar", barY: 6, nofloor: true }, b: { root: "hip", hip: [98, 114], t: -96, l1: 4, l2: 6, ik: [102, 6], bend: -1, eq: "pullbar", barY: 6, nofloor: true }, m: [["abs"], ["obliques"]], cue: "Sallanmadan bacakları yukarı kaldır; kontrollü indir." },
    lyingraise: { a: { root: "hip", hip: [110, 172], t: 180, l1: -4, l2: -2, a1: 4, a2: 4, eq: "none", floor: true }, b: { root: "hip", hip: [110, 172], t: 180, l1: -86, l2: -86, a1: 4, a2: 4, eq: "none", floor: true }, m: [["abs"], []], cue: "Bel yere yapışık; bacakları kontrollü kaldır ve indir." },
    plank: { a: { root: "ankle", at: [34, 178], s: -12.4, th: -12.4, t: -12.4, a1: 90, a2: 0, hand: 0, foot: -70, eq: "none", floor: true }, b: { root: "ankle", at: [34, 178], s: -13.2, th: -13.2, t: -13.2, a1: 92, a2: 2, hand: 0, foot: -70, eq: "none", floor: true }, m: [["abs"], ["obliques", "frontDelt", "glutes"]], cue: "Baş, kalça ve topuk tek çizgide; karnı sık, nefesi tutma." },
    rollout: { a: { root: "hip", hip: [96, 140], t: -48, l1: 92, l2: 180, a1: 74, a2: 80, eq: "wheel" }, b: { root: "hip", hip: [112, 152], t: -10, l1: 120, l2: 180, a1: -6, a2: -6, eq: "wheel" }, m: [["abs"], ["lats", "frontDelt"]], cue: "Karın sıkı; beli çökertmeden ileri uzan, geri gel." },
    twist: { a: { root: "hip", hip: [96, 166], t: -122, l1: -32, l2: 32, a1: 30, a2: 20, eq: "dumbbell", floor: true }, b: { root: "hip", hip: [96, 166], t: -116, l1: -32, l2: 32, a1: -12, a2: -20, eq: "dumbbell", floor: true }, m: [["obliques", "abs"], []], cue: "Gövdeyi geriye eğ; kontrollü şekilde iki yana dön." },
    climber: { a: { root: "ankle", at: [36, 178], s: -24, th: -24, t: -24, ik: [152, 183], bend: -1, foot: -70, eq: "none", floor: true, far: { l1: 156, l2: 156 } }, b: { root: "ankle", at: [36, 178], s: -24, th: -24, t: -24, ik: [152, 183], bend: -1, foot: -70, eq: "none", floor: true, far: { l1: 70, l2: 160 } }, m: [["abs"], ["quads", "frontDelt"]], cue: "Kalçayı sabit tut; dizleri sırayla göğse çek." },
    carry: { a: P({ s: -100, th: -84, far: { l1: 70, l2: 96 }, eq: "dumbbell" }), b: P({ s: -80, th: -96, far: { l1: 108, l2: 96 }, eq: "dumbbell" }), m: [["forearms", "traps"], ["abs", "glutes"]], cue: "Dik dur, kısa adımlarla yürü; omuzları düşürme." },
    run: { a: { root: "hip", hip: [100, 106], t: -84, l1: 62, l2: 120, a1: 126, a2: 60, far: { l1: 118, l2: 150, a1: 62, a2: -10 }, eq: "none", floor: true }, b: { root: "hip", hip: [100, 104], t: -84, l1: 118, l2: 150, a1: 62, a2: -10, far: { l1: 62, l2: 120, a1: 126, a2: 60 }, eq: "none", floor: true }, m: [["heart", "quads", "calves"], ["hamstrings", "glutes"]], cue: "Düzenli nefes al; konuşabileceğin tempoda devam et." },
    bike: { a: { root: "hip", hip: [90, 112], t: -70, l1: 30, l2: 110, a1: 30, a2: 40, far: { l1: 60, l2: 70 }, eq: "bike" }, b: { root: "hip", hip: [90, 112], t: -70, l1: 60, l2: 70, a1: 30, a2: 40, far: { l1: 30, l2: 110 }, eq: "bike" }, m: [["heart", "quads"], ["calves", "glutes"]], cue: "Sele yüksekliği dizin hafif bükük kalacağı şekilde olsun." },
    rowing: { a: { root: "hip", hip: [74, 160], t: -60, l1: -50, l2: 50, a1: 4, a2: 4, eq: "cable", anchor: [196, 150] }, b: { root: "hip", hip: [56, 160], t: -110, l1: -8, l2: 6, a1: 168, a2: 14, eq: "cable", anchor: [196, 150] }, m: [["heart", "lats"], ["quads", "biceps"]], cue: "Önce bacak, sonra gövde, en son kol; dönüşte tersi." },
  };

  /** Hareket adı (ve grubu) → kalıp. */
  function patternOf(name, group) {
    var n = String(name || "").toLocaleLowerCase("tr-TR");
    function has(x) { return n.indexOf(x) >= 0; }
    if (group === "cardio") return has("bisiklet") || has("bike") ? "bike" : has("kürek") || has("rowing") ? "rowing" : "run";
    if (has("farmer")) return "carry";
    if (group === "chest") return has("incline") ? (has("fly") ? "fly" : "incline") : has("crossover") || has("cable fly") ? "cablefly" : has("pec deck") ? "pecdeck" : has("fly") ? "fly" : has("dip") ? "dip" : has("push-up") || has("şınav") ? "pushup" : has("pullover") ? "pullover" : has("machine") || has("hammer") || has("svend") ? "pressfront" : "bench";
    if (group === "shoulder") return has("lateral") || has("lu raise") ? "lateral" : has("front raise") ? "frontraise" : has("reverse pec") || has("rear delt") ? "reardelt" : has("face pull") ? "facepull" : has("upright") ? "upright" : has("shrug") ? "shrug" : "ohp";
    if (group === "back") return has("deadlift") || has("rack pull") ? "hinge" : has("good morning") ? "goodmorning" : has("pull-up") || has("chin-up") ? "pullup" : has("pulldown") && has("straight") ? "straightarm" : has("pulldown") ? "pulldown" : has("straight arm") ? "straightarm" : has("pullover") ? "straightarm" : has("hyperextension") ? "hyper" : has("seated") || has("machine") || has("chest supported") ? "seatedrow" : "row";
    if (group === "legs") return has("calf") ? "calf" : has("leg press") ? "legpress" : has("lunge") || has("split") || has("step-up") ? "lunge" : has("goblet") ? "goblet" : has("extension") ? "legext" : has("leg curl") ? "legcurl" : has("romanian") || has("stiff") ? "hinge" : has("hip thrust") ? "hipthrust" : has("bridge") ? "bridge" : has("kickback") || has("abduction") || has("adduction") ? "kick" : "squat";
    if (group === "abs") return has("plank") || has("vacuum") || has("pallof") ? "plank" : has("hanging") || has("captain") ? "legraise" : has("lying leg") || has("dead bug") ? "lyingraise" : has("wheel") ? "rollout" : has("twist") || has("wood chop") ? "twist" : has("mountain") ? "climber" : "crunch";
    if (group === "biceps") return has("wrist") ? "wrist" : has("preacher") || has("spider") || has("concentration") ? "preacher" : "curl";
    if (group === "triceps") return has("close grip") ? "bench" : has("dip") ? "dip" : has("diamond") ? "pushup" : has("skull") || has("jm press") ? "skull" : has("overhead") ? "overhead" : has("kickback") ? "kickback" : "pushdown";
    return "squat";
  }
  PAT.pullover = { a: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: 196, a2: 196, bench: BENCH, eq: "dumbbell" }, b: { root: "hip", hip: [120, 120], t: 180, l1: 10, l2: 92, a1: -80, a2: -84, bench: BENCH, eq: "dumbbell" }, m: [["lats", "chest"], ["triceps"]], cue: "Kollar hafif bükük; ağırlığı başın arkasına yay çizerek indir." };
  // v36: tekrar, hareketin gerçek başlangıç pozundan başlar (ör. bench press'te bar yukarıda, kollar açık → göğse in → it)
  ["bench", "incline", "fly", "pushup", "skull", "pullover", "legpress"].forEach(function (k) { var x = PAT[k], t = x.a; x.a = x.b; x.b = t; });

  // ------------------------------------------------------------------ çizim
  function el(tag, at) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); return e; }
  function mix(a, b, t) { var o = {}, k; for (k in a) { if (typeof a[k] === "number") o[k] = /^(s|th|t|a1|a2|l1|l2|foot|hand)$/.test(k) ? lerpAng(a[k], b[k] === undefined ? a[k] : b[k], t) : lerp(a[k], b[k] === undefined ? a[k] : b[k], t); else if (Array.isArray(a[k]) && typeof a[k][0] === "number") o[k] = [lerp(a[k][0], (b[k] || a[k])[0], t), lerp(a[k][1], (b[k] || a[k])[1], t)]; else if (a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) && k === "far") o[k] = mix(a[k], b[k] || a[k], t); else o[k] = a[k]; } return o; }
  /** Pozdan eklem noktaları. */
  function joints(p) {
    var J = {};
    if (p.root === "ankle") {
      J.ankle = p.at.slice(); J.knee = dir(p.s, L.shin, J.ankle); J.hip = dir(p.th, L.thigh, J.knee);
    } else { J.hip = p.hip.slice(); J.knee = dir(p.l1, L.thigh, J.hip); J.ankle = dir(p.l2, L.shin, J.knee); }
    J.toe = dir(p.foot === undefined ? 0 : p.foot, L.foot, J.ankle);
    J.neck = dir(p.t, L.torso, J.hip); J.head = dir(p.t, L.neck, J.neck);
    J.sh = dir(p.t, -3, J.neck);
    var a1 = p.armRel ? p.t + p.a1 : p.a1, a2 = p.armRel ? p.t + p.a2 : p.a2;
    // eller sabit bir noktadaysa (bar, zemin) kol açıları iki eklemli ters kinematikle bulunur; bend: dirseğin yönü
    if (p.ik) {
      var dx = p.ik[0] - J.sh[0], dy = p.ik[1] - J.sh[1], d = Math.min(Math.hypot(dx, dy), L.ua + L.fa - 0.5), phi = Math.atan2(dy, dx) / RAD;
      var ca = (L.ua * L.ua + d * d - L.fa * L.fa) / (2 * L.ua * d), al = Math.acos(Math.max(-1, Math.min(1, ca))) / RAD;
      a1 = phi + (p.bend || 1) * al; var eb = dir(a1, L.ua, J.sh); a2 = Math.atan2(p.ik[1] - eb[1], p.ik[0] - eb[0]) / RAD;
    }
    J.elbow = dir(a1, L.ua, J.sh); J.wrist = dir(a2, L.fa, J.elbow); J.handEnd = dir(p.hand !== undefined ? a2 + p.hand : a2, L.hand, J.wrist);
    J.a1 = a1; J.a2 = a2;
    var F = p.far || {};
    if (p.root === "ankle" && !F.l1) { J.fknee = J.knee; J.fankle = J.ankle; J.ftoe = J.toe; }
    else { var l1 = F.l1 !== undefined ? F.l1 : (p.root === "ankle" ? Math.atan2(J.knee[1] - J.hip[1], J.knee[0] - J.hip[0]) / RAD : p.l1), l2 = F.l2 !== undefined ? F.l2 : (p.root === "ankle" ? Math.atan2(J.ankle[1] - J.knee[1], J.ankle[0] - J.knee[0]) / RAD : p.l2);
      J.fknee = dir(l1, L.thigh, J.hip); J.fankle = dir(l2, L.shin, J.fknee); J.ftoe = dir(p.foot === undefined ? 0 : p.foot, L.foot, J.fankle); }
    var fa1 = F.a1 !== undefined ? F.a1 : a1, fa2 = F.a2 !== undefined ? F.a2 : a2;
    J.felbow = dir(fa1, L.ua, J.sh); J.fwrist = dir(fa2, L.fa, J.felbow);
    return J;
  }
  // ---- v37: hacimli (3B görünümlü) çizim — gölgeli kapsül uzuvlar, uzak taraf derinlikte (kaydırılmış ve koyu), zemin gölgesi,
  // derinlikli ekipman (sehpa, plaka, dambıl). Yalnız çalışan kaslar renklenir (birincil koyu turuncu, ikincil açık). Tümü yerel SVG.
  var UID = 0, D = [5, -3.5];   // derinlik yönü (izleyiciden uzaklaşan taraf: sağ-yukarı)
  var SK = { dark: "#a47a5b", base: "#d6b291", hi: "#f2dbc3" }, SKF = { dark: "#7f5c44", base: "#b28e70", hi: "#cfb093" };
  var LIGHT = [-0.42, -0.91];
  function f2(p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }
  function add(p, q, k) { k = k === undefined ? 1 : k; return [p[0] + q[0] * k, p[1] + q[1] * k]; }
  function defs(svg) {
    var id = "mv" + (++UID) + "-", d = el("defs", {});
    function grad(tag, name, stops, at) { var g = el(tag, at); g.setAttribute("id", id + name); stops.forEach(function (s) { g.appendChild(el("stop", { offset: s[0], "stop-color": s[1], "stop-opacity": s[2] === undefined ? 1 : s[2] })); }); d.appendChild(g); }
    var RG = { cx: "36%", cy: "32%", r: "72%" };
    grad("radialGradient", "head", [[0, "#f7e5d2"], [0.55, "#d9b897"], [1, "#9c7357"]], RG);
    grad("radialGradient", "mp", [[0, "#ff9a6b"], [0.55, "#e4572e"], [1, "#a2301a"]], RG);
    grad("radialGradient", "ms", [[0, "#ffd9a8"], [0.55, "#f0a35e"], [1, "#b96d2e"]], RG);
    grad("radialGradient", "plate", [[0, "#6b727c"], [0.6, "#30353c"], [1, "#16191d"]], RG);
    grad("radialGradient", "shadow", [[0, "#000", 0.30], [0.6, "#000", 0.12], [1, "#000", 0]], { cx: "50%", cy: "50%", r: "50%" });
    grad("linearGradient", "floor", [[0, "#8a8f96", 0.16], [1, "#8a8f96", 0]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad("linearGradient", "metal", [[0, "#b4bac2"], [0.45, "#6a7079"], [1, "#373c43"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad("linearGradient", "padtop", [[0, "#7c838d"], [1, "#5d636c"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad("linearGradient", "pad", [[0, "#4a5058"], [1, "#2a2e33"]], { x1: 0, y1: 0, x2: 0, y2: 1 });
    grad("linearGradient", "torsoF", [[0, "#a47a5b"], [0.18, "#d6b291"], [0.42, "#f0d8bf"], [0.75, "#d6b291"], [1, "#9c7357"]], { x1: 0, y1: 0, x2: 1, y2: 0 });
    svg.appendChild(d); return id;
  }
  function capPath(a, b, r1, r2) {
    var dx = b[0] - a[0], dy = b[1] - a[1], ln = Math.hypot(dx, dy) || 0.001, nx = -dy / ln, ny = dx / ln;
    var p1 = [a[0] + nx * r1, a[1] + ny * r1], p2 = [b[0] + nx * r2, b[1] + ny * r2], p3 = [b[0] - nx * r2, b[1] - ny * r2], p4 = [a[0] - nx * r1, a[1] - ny * r1];
    return "M" + f2(p1) + "L" + f2(p2) + "A" + r2.toFixed(2) + " " + r2.toFixed(2) + " 0 0 0 " + f2(p3) + "L" + f2(p4) + "A" + r1.toFixed(2) + " " + r1.toFixed(2) + " 0 0 0 " + f2(p1) + "Z";
  }
  /** Uzuv zinciri: önce tüm koyu kenarlar, sonra ana ton, en son parlak şerit — eklem yerlerinde dikiş görünmez. */
  function chain(g, pts, rs, C) {
    var L3 = [[C.dark, 1, 0, 1], [C.base, 0.8, 0.2, 1], [C.hi, 0.3, 0.5, 0.75]];
    L3.forEach(function (ly) {
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], ln = Math.hypot(dx, dy) || 0.001, nx = -dy / ln, ny = dx / ln, dot = nx * LIGHT[0] + ny * LIGHT[1];
        var o1 = rs[i] * ly[2] * dot, o2 = rs[i + 1] * ly[2] * dot;
        g.appendChild(el("path", { d: capPath([a[0] + nx * o1, a[1] + ny * o1], [b[0] + nx * o2, b[1] + ny * o2], rs[i] * ly[1], rs[i + 1] * ly[1]), fill: ly[0], opacity: ly[3] }));
      }
    });
  }
  function blob(g, c, rx, ry, ang, fill, op) { g.appendChild(el("ellipse", { cx: c[0].toFixed(1), cy: c[1].toFixed(1), rx: rx, ry: ry, transform: "rotate(" + ang.toFixed(1) + " " + c[0].toFixed(1) + " " + c[1].toFixed(1) + ")", fill: fill, opacity: op === undefined ? 1 : op })); }
  function muscle(g, a, b, spec, fill) {
    var t = spec[1], side = spec[2], ux = b[0] - a[0], uy = b[1] - a[1], ln = Math.hypot(ux, uy) || 1; ux /= ln; uy /= ln;
    var nx = uy, ny = -ux, off = side * 4, c = [a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off];
    blob(g, c, spec[3] / 2 + 1.5, spec[4] / 1.7, Math.atan2(uy, ux) / RAD, fill, 0.95);
  }
  function head(g, c, dirUp, front, id) {
    g.appendChild(el("circle", { cx: c[0].toFixed(1), cy: c[1].toFixed(1), r: L.head, fill: "url(#" + id + "head)" }));
    // saç: başın arka-üst yarısı (yüzün baktığı yönü gösterir)
    var bx = -front[0] * 0.75 + dirUp[0] * 0.65, by = -front[1] * 0.75 + dirUp[1] * 0.65, th = Math.atan2(by, bx), r = L.head + 0.3, s = 1.75;
    var p1 = [c[0] + Math.cos(th - s) * r, c[1] + Math.sin(th - s) * r], p2 = [c[0] + Math.cos(th + s) * r, c[1] + Math.sin(th + s) * r];
    g.appendChild(el("path", { d: "M" + f2(p1) + "A" + r + " " + r + " 0 0 1 " + f2(p2) + "Q" + f2([c[0] + Math.cos(th) * 2, c[1] + Math.sin(th) * 2]) + " " + f2(p1) + "Z", fill: "#3a2d26" }));
  }
  function floorAndShadow(g, p, J, id) {
    if (p.nofloor) return;
    g.appendChild(el("rect", { x: 0, y: 184, width: 200, height: 16, fill: "url(#" + id + "floor)" }));
    g.appendChild(el("line", { x1: 6, y1: 184, x2: 194, y2: 184, class: "mv-floor" }));
    if (!J) return;
    var xs = [J.ankle[0], J.toe[0], J.hip[0], J.fankle[0], J.knee[0]]; if (p.floor) xs.push(J.head[0], J.neck[0], J.wrist[0]);
    var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
    g.appendChild(el("ellipse", { cx: ((lo + hi) / 2 + 3).toFixed(1), cy: 185.5, rx: ((hi - lo) / 2 + 16).toFixed(1), ry: 5, fill: "url(#" + id + "shadow)" }));
  }
  /** Derinlikli sehpa / oturak: üst yüz, ön yüz, ayaklar (uzak ayaklar soluk). */
  function box3(g, x, y, w, hh, tilt, id, legs) {
    var gg = el("g", tilt ? { transform: "rotate(" + tilt + " " + (x + w / 2) + " " + (y + hh / 2) + ")" } : {}), dp = [D[0] * 1.6, D[1] * 1.6];
    if (legs) [x + 10, x + w - 10].forEach(function (lx) { gg.appendChild(el("line", { x1: lx + dp[0], y1: y + hh + dp[1], x2: lx + dp[0], y2: 184 + dp[1] * 0.6, stroke: "#8d939b", "stroke-width": 2.6 })); });
    gg.appendChild(el("path", { d: "M" + x + " " + y + "L" + (x + w) + " " + y + "L" + (x + w + dp[0]) + " " + (y + dp[1]) + "L" + (x + dp[0]) + " " + (y + dp[1]) + "Z", fill: "url(#" + id + "padtop)" }));
    gg.appendChild(el("path", { d: "M" + (x + w) + " " + y + "L" + (x + w + dp[0]) + " " + (y + dp[1]) + "L" + (x + w + dp[0]) + " " + (y + hh + dp[1]) + "L" + (x + w) + " " + (y + hh) + "Z", fill: "#3b4047" }));
    gg.appendChild(el("rect", { x: x, y: y, width: w, height: hh, rx: 2, fill: "url(#" + id + "pad)" }));
    if (legs) [x + 10, x + w - 10].forEach(function (lx) { gg.appendChild(el("line", { x1: lx, y1: y + hh, x2: lx, y2: 184, stroke: "#5d636c", "stroke-width": 3.2, "stroke-linecap": "round" })); });
    g.appendChild(gg);
  }
  function plate(g, c, id, far) {
    var r = 13, rx = 6;
    blob(g, [c[0] - 2.6, c[1]], rx, r, 0, far ? "#24282d" : "#1b1e22");
    blob(g, c, rx, r, 0, "url(#" + id + "plate)", far ? 0.85 : 1);
    blob(g, c, 1.8, 3.2, 0, "#a5abb3", far ? 0.6 : 1);
  }
  function dumbbell(g, w, ang, id, far) {
    var u = [Math.cos(ang * RAD), Math.sin(ang * RAD)], a = add(w, u, -7), b = add(w, u, 7);
    g.appendChild(el("line", { x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1), stroke: "#7a8089", "stroke-width": 2.4 }));
    [a, b].forEach(function (c) { g.appendChild(el("rect", { x: (c[0] - 3.4).toFixed(1), y: (c[1] - 5).toFixed(1), width: 6.8, height: 10, rx: 1.8, fill: far ? "#30353b" : "url(#" + id + "metal)", transform: "rotate(" + ang.toFixed(1) + " " + c[0].toFixed(1) + " " + c[1].toFixed(1) + ")" })); });
  }
  function bar(g, a, b, w) { g.appendChild(el("line", { x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1), stroke: "#4b5058", "stroke-width": w || 3, "stroke-linecap": "round" })); }

  var R = { thigh: [7.6, 5.4], shin: [5.2, 3.6], foot: [3, 2.2], ua: [5.3, 4.1], fa: [4.1, 3.1], hand: [3, 2.5] };
  function drawSide(g, p, pat, id) {
    var J = joints(p), prim = pat.m[0], sec = pat.m[1];
    function mf(k) { return prim.indexOf(k) >= 0 ? "url(#" + id + "mp)" : sec.indexOf(k) >= 0 ? "url(#" + id + "ms)" : null; }
    var FJ = {}; ["fknee", "fankle", "ftoe", "felbow", "fwrist"].forEach(function (k) { FJ[k] = add(J[k], D); }); FJ.hip = add(J.hip, D); FJ.sh = add(J.sh, D);
    floorAndShadow(g, p, J, id);
    // arka plan ekipmanı
    if (p.bench) { var bn = p.bench; box3(g, bn.x, bn.y, bn.w, bn.h, bn.tilt, id, bn.h < 20); }
    if (p.seat) { box3(g, J.hip[0] - 20, J.hip[1] + 4, 34, 7, 0, id, false); bar(g, [J.hip[0] - 3, J.hip[1] + 11], [J.hip[0] - 3, 184], 3.4); box3(g, J.hip[0] - 24, J.hip[1] - 52, 7, 56, 0, id, false); }
    if (p.pad) box3(g, J.sh[0] + 4, J.sh[1] + 10, 28, 7, 45, id, false);
    if (p.eq === "pullbar") { bar(g, [40 + D[0] * 2, (p.barY || 14) + D[1] * 2], [170 + D[0] * 2, (p.barY || 14) + D[1] * 2], 2.5); bar(g, [40, p.barY || 14], [170, p.barY || 14], 4); }
    if (p.eq === "bars") { bar(g, [70 + D[0] * 2, (p.barY || 126) + D[1] * 2], [150 + D[0] * 2, (p.barY || 126) + D[1] * 2], 3); bar(g, [140 + D[0] * 2, (p.barY || 126) + D[1] * 2], [140 + D[0] * 2, 184 + D[1]], 2.5); }
    if (p.eq === "cable" && p.anchor) { g.appendChild(el("circle", { cx: p.anchor[0], cy: p.anchor[1], r: 4.5, fill: "url(#" + id + "metal)" })); g.appendChild(el("line", { x1: p.anchor[0], y1: p.anchor[1], x2: J.wrist[0].toFixed(1), y2: J.wrist[1].toFixed(1), class: "mv-cable" })); }
    if (p.eq === "bike") {   // sabit bisiklet: ayak, sele, ön volan, gidon; pedal kolu ayağı izler
      var CR = [116, 166], FW = [152, 160]; bar(g, [66, 184], [176, 184], 4.5); bar(g, CR, [92, 184], 3.4); bar(g, FW, [164, 184], 3.4);
      g.appendChild(el("circle", { cx: FW[0], cy: FW[1], r: 17, fill: "url(#" + id + "metal)", stroke: "#2f343a", "stroke-width": 2 })); g.appendChild(el("circle", { cx: FW[0], cy: FW[1], r: 3, fill: "#2f343a" }));
      bar(g, [J.hip[0] + 1, J.hip[1] + 8], CR, 3.8); bar(g, CR, FW, 3.6); bar(g, [FW[0] - 4, FW[1] - 14], J.wrist, 3.4); bar(g, CR, add(J.fankle, D), 2.4);
      box3(g, J.hip[0] - 12, J.hip[1] + 3, 22, 5, 0, id, false);
    }
    if (p.eq === "barbell") { var fw = add(J.wrist, D, 2.2); bar(g, fw, J.wrist, 3); plate(g, fw, id, true); }
    if (p.eq === "dumbbell" || p.eq === "handle") dumbbell(g, add(J.fwrist, D), J.a2 + 90, id, true);
    // uzak taraf uzuvları (derinlikte, koyu ton)
    chain(g, [FJ.hip, FJ.fknee, FJ.fankle, FJ.ftoe], [R.thigh[0], R.thigh[1], R.shin[1], R.foot[1]], SKF);
    chain(g, [FJ.sh, FJ.felbow, FJ.fwrist], [R.ua[0], R.ua[1], R.fa[1]], SKF);
    // gövde (kalça ve göğüs hacmiyle), boyun, baş
    var tu = [J.neck[0] - J.hip[0], J.neck[1] - J.hip[1]], tl = Math.hypot(tu[0], tu[1]) || 1; tu = [tu[0] / tl, tu[1] / tl];
    var front = [-tu[1], tu[0]];   // gövdenin ön yüzü (ayakta: sağ)
    var tang = Math.atan2(tu[1], tu[0]) / RAD;
    blob(g, add(add(J.hip, tu, 4), front, -3.2), 9.5, 8.2, tang, SK.dark);
    blob(g, add(add(J.hip, tu, tl * 0.74), front, 2.6), 9, 7.2, tang, SK.dark);
    chain(g, [J.hip, add(J.hip, tu, tl * 0.55), J.neck], [9.4, 9.8, 11.2], SK);
    chain(g, [add(J.neck, tu, -2), J.head], [3.8, 3.6], SK);
    head(g, J.head, tu, front, id);
    ["traps", "lats", "lowerBack", "chest", "abs", "obliques"].forEach(function (k) { var f = mf(k); if (f) muscle(g, J.neck, J.hip, MSIDE[k], f); });
    // yakın bacak
    chain(g, [J.hip, J.knee, J.ankle, J.toe], [R.thigh[0], R.thigh[1], R.shin[1], R.foot[1]], SK);
    ["glutes", "hamstrings", "quads", "adductors"].forEach(function (k) { var f = mf(k); if (f) muscle(g, J.hip, J.knee, MSIDE[k], f); });
    if (mf("calves")) muscle(g, J.knee, J.ankle, MSIDE.calves, mf("calves"));
    // yakın kol
    chain(g, [J.sh, J.elbow, J.wrist, J.handEnd], [R.ua[0], R.ua[1], R.fa[1], R.hand[1]], SK);
    ["triceps", "biceps", "rearDelt", "frontDelt", "sideDelt"].forEach(function (k) { var f = mf(k); if (f) muscle(g, J.sh, J.elbow, MSIDE[k], f); });
    if (mf("forearms")) muscle(g, J.elbow, J.wrist, MSIDE.forearms, mf("forearms"));
    // ön plan ekipmanı
    if (p.eq === "barbell") plate(g, J.wrist, id, false);
    if (p.eq === "dumbbell" || p.eq === "handle") dumbbell(g, J.handEnd, J.a2 + 90, id, false);
    if (p.eq === "sled") { var sg = el("g", { transform: "rotate(-35 " + J.ankle[0].toFixed(1) + " " + J.ankle[1].toFixed(1) + ")" }); box3(sg, J.ankle[0] - 3, J.ankle[1] - 18, 7, 34, 0, id, false); g.appendChild(sg); }
    if (p.eq === "bike") { bar(g, [116, 166], J.ankle, 2.8); g.appendChild(el("circle", { cx: 116, cy: 166, r: 4, fill: "#2f343a" })); }
    if (p.eq === "pad") g.appendChild(el("circle", { cx: J.ankle[0].toFixed(1), cy: J.ankle[1].toFixed(1), r: 5.2, fill: "url(#" + id + "pad)" }));
    if (p.eq === "wheel") { var wc = [J.wrist[0], J.wrist[1] + 4]; blob(g, add(wc, D, 1.2), 4.5, 8.5, 0, "#24282d"); blob(g, wc, 4.5, 8.5, 0, "url(#" + id + "plate)"); }
  }
  function drawFront(g, p, pat, id) {
    var prim = pat.m[0], sec = pat.m[1];
    function mf(k) { return prim.indexOf(k) >= 0 ? "url(#" + id + "mp)" : sec.indexOf(k) >= 0 ? "url(#" + id + "ms)" : null; }
    var cx = 100, sh = p.sh || 0, hipY = 108;
    floorAndShadow(g, p, null, id);
    g.appendChild(el("ellipse", { cx: cx, cy: 185.5, rx: 34, ry: 5, fill: "url(#" + id + "shadow)" }));
    // bacaklar
    [-1, 1].forEach(function (s) { var hp = [cx + s * 9, hipY], kn = [cx + s * 11, hipY + 38], an = [cx + s * 12, hipY + 74]; chain(g, [hp, kn, an, [an[0] + s * 6, an[1] + 2]], [7.6, 5.6, 3.8, 2.2], s < 0 ? SKF : SK);
      var q = mf("quads"); if (q) blob(g, [cx + s * 10, hipY + 18], 5.6, 14, s * -3, q, 0.95); var c = mf("calves"); if (c) blob(g, [cx + s * 11.5, hipY + 50], 4, 9.5, 0, c, 0.95); });
    // kollar (a1 / a2: sağ kol için açı; sol kol aynalanır) — gövdenin arkasında kalan kısım için önce çizilir
    var arms = [-1, 1].map(function (s) { var shp = [cx + s * 20, 62 + sh], a1 = s > 0 ? p.a1 : 180 - p.a1, a2 = s > 0 ? p.a2 : 180 - p.a2, e1 = dir(a1, L.ua, shp), wr = dir(a2, L.fa, e1); return { s: s, shp: shp, e1: e1, wr: wr, a1: a1 }; });
    // gövde
    var tp = "M" + (cx - 20) + " " + (60 + sh) + "Q" + cx + " " + (54 + sh) + " " + (cx + 20) + " " + (60 + sh) + "L" + (cx + 13) + " " + (hipY + 6) + "Q" + cx + " " + (hipY + 10) + " " + (cx - 13) + " " + (hipY + 6) + "Z";
    g.appendChild(el("path", { d: tp, fill: "url(#" + id + "torsoF)" }));
    chain(g, [[cx, 50 + sh], [cx, 60 + sh]], [3.8, 4.2], SK);
    head(g, [cx, 36 + sh], [0, -1], [0, 0.0001], id);
    g.appendChild(el("circle", { cx: cx, cy: 36 + sh, r: L.head, fill: "url(#" + id + "head)" }));
    g.appendChild(el("path", { d: "M" + (cx - 10) + " " + (32 + sh) + "Q" + cx + " " + (20 + sh) + " " + (cx + 10) + " " + (32 + sh) + "Q" + cx + " " + (27 + sh) + " " + (cx - 10) + " " + (32 + sh) + "Z", fill: "#3a2d26" }));
    // anatomik hatlar (silik)
    g.appendChild(el("path", { d: "M" + (cx - 15) + " " + (76 + sh) + "Q" + cx + " " + (82 + sh) + " " + (cx + 15) + " " + (76 + sh) + "M" + cx + " " + (66 + sh) + "L" + cx + " " + (hipY + 2), stroke: SK.dark, "stroke-width": 1, fill: "none", opacity: 0.45 }));
    var t = mf("traps"); if (t) g.appendChild(el("path", { d: "M" + (cx - 13) + " " + (59 + sh) + "Q" + cx + " " + (49 + sh) + " " + (cx + 13) + " " + (59 + sh), stroke: t, "stroke-width": 6, fill: "none", "stroke-linecap": "round" }));
    var ch = mf("chest"); if (ch) [-1, 1].forEach(function (s) { blob(g, [cx + s * 8.5, 70 + sh], 8, 5.6, 0, ch, 0.95); });
    var ab = mf("abs"); if (ab) g.appendChild(el("rect", { x: cx - 7, y: 80 + sh * 0.3, width: 14, height: 22, rx: 5, fill: ab, opacity: 0.95 }));
    var ob = mf("obliques"); if (ob) [-1, 1].forEach(function (s) { blob(g, [cx + s * 12, 92], 3.5, 8, 0, ob, 0.95); });
    arms.forEach(function (A) {
      chain(g, [A.shp, A.e1, A.wr], [5.4, 4.2, 3.1], A.s < 0 ? SKF : SK);
      var bi = mf("biceps"); if (bi) blob(g, [(A.shp[0] + A.e1[0]) / 2, (A.shp[1] + A.e1[1]) / 2], 8.5, 3.8, A.a1, bi, 0.95);
      var dl = mf("sideDelt") || mf("frontDelt"); g.appendChild(el("circle", { cx: A.shp[0], cy: A.shp[1], r: 6.6, fill: dl || (A.s < 0 ? SKF.base : SK.base) }));
      if (p.eq === "dumbbell") { var w = A.wr; g.appendChild(el("rect", { x: (w[0] - 4.2).toFixed(1), y: (w[1] - 7.5).toFixed(1), width: 8.4, height: 15, rx: 2.4, fill: "url(#" + id + "metal)" })); }
    });
    if (p.eq === "barbell") { var wl = arms[0].wr, wr = arms[1].wr; bar(g, [wl[0] - 22, wl[1]], [wr[0] + 22, wr[1]], 3.4); [[wl[0] - 22, wl[1]], [wr[0] + 22, wr[1]]].forEach(function (c) { blob(g, c, 3.4, 12, 0, "url(#" + id + "plate)"); }); }
  }
  function render(svg, p, pat) {
    if (!svg._mvid) { svg._mvid = defs(svg); svg._lay = el("g", {}); svg.appendChild(svg._lay); }
    var lay = svg._lay; while (lay.firstChild) lay.removeChild(lay.firstChild);
    if (pat.view === "front") drawFront(lay, p, pat, svg._mvid); else drawSide(lay, p, pat, svg._mvid);
  }
  var RM = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // v36: hareket "set" hâlinde oynar — 2 tekrar, her tekrar simetrik tempoda (iniş = kalkış süresi, uçlarda kısa duraklama),
  // ardından kısa dinlenme. Büyük pencerede (üye isteyerek açtığı için) cihazda "hareketi azalt" açık olsa da oynar; durdur / oynat düğmesi vardır.
  var REP_MS = 2600, HOLD = 0.08, REPS = 2, REST_MS = 1100, CYCLE = REPS * REP_MS + REST_MS;
  function phaseAt(ms) {
    var c = ms % CYCLE, rep = Math.floor(c / REP_MS);
    if (rep >= REPS) return { k: 0, rep: 0 };
    var u = (c % REP_MS) / REP_MS, x;   // 0 → 0.5 git (a → b), 0.5 → 1 dön (b → a); uçlarda HOLD kadar bekle
    if (u < 0.5) x = Math.min(1, Math.max(0, (u - HOLD / 2) / (0.5 - HOLD))); else x = 1 - Math.min(1, Math.max(0, (u - 0.5 - HOLD / 2) / (0.5 - HOLD)));
    return { k: (1 - Math.cos(x * Math.PI)) / 2, rep: rep + 1 };
  }
  /** Canlı çizim: { el, stop, play, pause, playing } — görünürken oynar, görünmezken durur. o.force: "hareketi azalt" tercihinde de oynat. */
  function animated(pk, size, o) {
    o = o || {};
    var pat = PAT[pk] || PAT.squat, svg = el("svg", { viewBox: "0 0 200 200", width: size, height: size, role: "img", class: "mv-svg" }), raf = 0, t0 = 0, vis = true, dead = false, off = 0, paused = RM && !o.force, pausedAt = 0, lastRep = -1;
    function draw(p) { render(svg, p, pat); }
    function frame(ts) {
      if (dead) return;
      if (!svg.isConnected) { dead = true; return; }
      if (!t0) t0 = ts - off;
      var ph = phaseAt(ts - t0);
      draw(mix(pat.a, pat.b, ph.k));
      if (ph.rep !== lastRep) { lastRep = ph.rep; if (o.onRep) o.onRep(ph.rep, REPS); }
      if (vis && !paused) raf = requestAnimationFrame(frame);
    }
    draw(pat.a);
    if (!paused) raf = requestAnimationFrame(frame);
    else if (o.onRep) o.onRep(-1, REPS);
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (en) { var v = en[0].isIntersecting; if (v && !vis) { vis = true; if (!paused) { t0 = 0; raf = requestAnimationFrame(frame); } } else if (!v) { vis = false; cancelAnimationFrame(raf); off = pausedAt; } });
      setTimeout(function () { if (svg.isConnected) io.observe(svg); }, 0);
    }
    return { el: svg, stop: function () { dead = true; cancelAnimationFrame(raf); },
      pause: function () { if (paused) return; paused = true; cancelAnimationFrame(raf); off = t0 ? performance.now() - t0 : 0; t0 = 0; },
      play: function () { if (!paused || dead) return; paused = false; t0 = 0; lastRep = -2; raf = requestAnimationFrame(frame); },
      playing: function () { return !paused; } };
  }
  function legend(pat) {
    function chips(list, cls) { return list.map(function (k) { return h("span", { class: "mv-chip " + cls }, h("i"), h("span", { text: MUSCLE_TR[k] || k })); }); }
    return h("div", { class: "mv-lgd" }, pat.m[0].length ? h("div", null, h("small", { text: "Birincil kaslar" }), chips(pat.m[0], "p")) : null, pat.m[1].length ? h("div", null, h("small", { text: "Yardımcı kaslar" }), chips(pat.m[1], "s")) : null);
  }
  // v36: kas grubu simgesi — önden (sırt ve arka kol için arkadan) küçük vücut çizimi, çalışan bölge renkli. Antrenman günlerinin altında gösterilir.
  var BODY = [["circle", { cx: 16, cy: 5, r: 3.6 }], ["path", { d: "M8.4 11.6Q16 9.6 23.6 11.6L22.2 27Q16 29 9.8 27Z" }],
    ["line", { x1: 8.6, y1: 12.6, x2: 5.6, y2: 22.6, w: 3.2 }], ["line", { x1: 5.6, y1: 22.6, x2: 4.6, y2: 30.5, w: 2.6 }], ["line", { x1: 23.4, y1: 12.6, x2: 26.4, y2: 22.6, w: 3.2 }], ["line", { x1: 26.4, y1: 22.6, x2: 27.4, y2: 30.5, w: 2.6 }],
    ["line", { x1: 12.6, y1: 27.6, x2: 11.8, y2: 37.6, w: 4 }], ["line", { x1: 11.8, y1: 37.6, x2: 11.6, y2: 46, w: 3.2 }], ["line", { x1: 19.4, y1: 27.6, x2: 20.2, y2: 37.6, w: 4 }], ["line", { x1: 20.2, y1: 37.6, x2: 20.4, y2: 46, w: 3.2 }]];
  var HL = {
    chest: [["ellipse", { cx: 12.6, cy: 15.4, rx: 3.3, ry: 2.3 }], ["ellipse", { cx: 19.4, cy: 15.4, rx: 3.3, ry: 2.3 }]],
    shoulder: [["circle", { cx: 8.6, cy: 12.8, r: 2.5 }], ["circle", { cx: 23.4, cy: 12.8, r: 2.5 }]],
    back: [["path", { d: "M9.3 13.2L14.6 16.4 15 25.2 10.6 24.2Z" }], ["path", { d: "M22.7 13.2L17.4 16.4 17 25.2 21.4 24.2Z" }], ["path", { d: "M12 11.2Q16 10 20 11.2L16 14Z" }]],
    legs: [["line", { x1: 12.6, y1: 28.6, x2: 11.9, y2: 36.6, w: 3.4 }], ["line", { x1: 19.4, y1: 28.6, x2: 20.1, y2: 36.6, w: 3.4 }], ["line", { x1: 11.7, y1: 39.2, x2: 11.6, y2: 43.6, w: 2.6 }], ["line", { x1: 20.3, y1: 39.2, x2: 20.4, y2: 43.6, w: 2.6 }]],
    abs: [["rect", { x: 13.4, y: 18.6, width: 5.2, height: 7.6, rx: 1.4 }]],
    biceps: [["line", { x1: 7.9, y1: 15, x2: 6.3, y2: 20.4, w: 2.4 }], ["line", { x1: 24.1, y1: 15, x2: 25.7, y2: 20.4, w: 2.4 }]],
    triceps: [["line", { x1: 8.1, y1: 15.2, x2: 6.5, y2: 20.6, w: 2.4 }], ["line", { x1: 23.9, y1: 15.2, x2: 25.5, y2: 20.6, w: 2.4 }]],
    cardio: [["path", { d: "M16 21.6c-3.6-2.4-5.2-4.2-5.2-6.1 0-1.5 1.1-2.6 2.5-2.6.9 0 1.8.5 2.7 1.5.9-1 1.8-1.5 2.7-1.5 1.4 0 2.5 1.1 2.5 2.6 0 1.9-1.6 3.7-5.2 6.1z" }]],
  };
  function shape(g, sp, cls) { var at = {}, k; for (k in sp[1]) if (k !== "w") at[k] = sp[1][k]; if (sp[0] === "line") { at["stroke-width"] = sp[1].w; at["stroke-linecap"] = "round"; } at.class = cls; g.appendChild(el(sp[0], at)); }
  AVF.muscleIcon = function (key, size) {
    var svg = el("svg", { viewBox: "0 0 32 48", width: size || 22, height: Math.round((size || 22) * 1.5), class: "mi-svg", "aria-hidden": "true" });
    BODY.forEach(function (sp) { shape(svg, sp, "mi-b"); });
    (HL[key] || []).forEach(function (sp) { shape(svg, sp, "mi-h"); });
    if (key === "back" || key === "triceps") svg.appendChild(el("path", { d: "M13.6 5h4.8", class: "mi-back", "stroke-width": 1.2 }));   // arkadan görünüm işareti (saç çizgisi)
    return svg;
  };
  AVF.movePattern = patternOf;
  /** Durağan poz (yazdırma / önizleme): which = "a" | "b". */
  AVF.moveStatic = function (pk, which, size) { var pat = PAT[pk] || PAT.squat, svg = el("svg", { viewBox: "0 0 200 200", width: size || 120, height: size || 120, class: "mv-svg" }); var pose = typeof which === "number" ? mix(pat.a, pat.b, which) : which === "mid" ? mix(pat.a, pat.b, 0.5) : pat[which || "b"]; render(svg, pose, pat); return svg; };
  AVF.movePatterns = function () { return Object.keys(PAT); };
  AVF.moveMuscles = function (name, group) { var p = PAT[patternOf(name, group)]; return p ? p.m : [[], []]; };
  /** Büyük görünüm (pencere): figür, kas açıklaması ve kısa teknik notu. */
  AVF.moveDialog = function (name, group) {
    var pk = patternOf(name, group), pat = PAT[pk], prev = document.activeElement, ov;
    var rep = h("span", { class: "mv-rep", "aria-live": "off" }), an = animated(pk, 300, { force: true, onRep: function (r, n) {
      AVF.mount(rep, r > 0 ? [h("b", { "data-notr": "", text: r + " / " + n }), h("span", { text: "tekrar" })] : r === 0 ? h("span", { text: "Dinlenme" }) : h("span", { text: "Duraklatıldı" })); } });
    var pp = h("button", { type: "button", class: "btn ghost sm mv-pp", onclick: function () { if (an.playing()) an.pause(); else an.play(); paintPP(); } });
    function paintPP() { var on = an.playing(); AVF.mount(pp, AVF.icon(on ? "pause" : "play", "bico"), h("span", { text: on ? "Durdur" : "Oynat" })); pp.setAttribute("aria-pressed", String(!on)); if (!on) AVF.mount(rep, h("span", { text: "Duraklatıldı" })); }
    paintPP();
    function close() { an.stop(); document.removeEventListener("keydown", key, true); if (ov && ov.parentNode) ov.parentNode.removeChild(ov); if (AVF.lockScroll) AVF.lockScroll(false); try { prev && prev.focus(); } catch (e) { /* yok */ } }
    function key(e) { if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === x ? pp : x).focus(); } }   // odak pencerede kalır (kapat ↔ durdur/oynat)
    var x = h("button", { class: "x", type: "button", "aria-label": T("Kapat"), onclick: close }, AVF.icon("x"));
    var dlg = h("div", { class: "dlg mv-dlg", role: "dialog", "aria-modal": "true", "aria-label": name },
      x, h("div", { class: "mv-hd" }, h("span", { class: "tile" }, AVF.icon("play")), h("div", null, h("small", { text: "Hareket gösterimi" }), h("h2", { "data-notr": "", text: name }))),
      h("div", { class: "mv-stage" }, an.el, h("div", { class: "mv-ctl" }, rep, pp)), legend(pat), h("p", { class: "mv-cue" }, AVF.icon("info", "bico"), h("span", { text: pat.cue })),
      h("small", { class: "hint", text: "Gösterim temsilîdir; ağırlığı ve hareket açıklığını koçunuzun yönlendirmesine göre ayarlayın." }));
    ov = h("div", { class: "ov", onmousedown: function (e) { if (e.target === ov) close(); } }, dlg);
    document.body.appendChild(ov); if (AVF.lockScroll) AVF.lockScroll(true); document.addEventListener("keydown", key, true); x.focus();
  };
  /** "İzle" düğmesi: farenin üstüne gelince küçük önizleme, tıklayınca büyük pencere. */
  AVF.moveButton = function (name, group) {
    if (!name) return null;
    var tip = null, an = null, t = null;
    var b = h("button", { type: "button", class: "mv-btn", "aria-label": T("İzle") + ": " + name, title: T("Hareketi izle"), onclick: function (e) { e.preventDefault(); e.stopPropagation(); hide(); AVF.moveDialog(name, group); } }, AVF.icon("play"), h("span", { text: "İzle" }));
    function hide() { clearTimeout(t); if (an) an.stop(); if (tip && tip.parentNode) tip.parentNode.removeChild(tip); tip = null; an = null; }
    function show() {
      if (tip || !window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
      an = animated(patternOf(name, group), 150);
      tip = h("div", { class: "mv-tip", role: "tooltip" }, an.el, h("small", { "data-notr": "", text: name }));
      document.body.appendChild(tip);
      var r = b.getBoundingClientRect(), tw = 172, x = Math.min(window.innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2)), y = r.top - 196 < 8 ? r.bottom + 8 : r.top - 196;
      tip.style.left = x + "px"; tip.style.top = y + "px";
    }
    b.addEventListener("mouseenter", function () { clearTimeout(t); t = setTimeout(show, 220); });
    b.addEventListener("mouseleave", hide); b.addEventListener("blur", hide);
    return b;
  };
})();

import { FOOD_MICROS, MICRO_KEYS } from "./foodMicros.js";
// Plan oluşturucu katalogları — beslenme, antrenman, supplement, farmakoloji ve değerli notlar.
// TEK KAYNAK: sunucu doğrulaması ve arayüz (GET /api/plan-catalog) bu dosyayı kullanır.
// Sistem plan İÇERİĞİ üretmez veya önermez: yalnız seçilebilecek kalemleri ve hesap (makro, hacim, mL) kurallarını tanımlar.

// ------------------------------------------------------------------ BESLENME
// Değerler 100 g ÇİĞ (pişirilmemiş) ağırlık içindir. Kaynak: USDA FoodData Central (SR Legacy / Foundation Foods).
// Yalnız yumurtalar ADET ile, diğer tüm besinler GRAM ile planlanır (üyeye gram ve lbs olarak gösterilir).
// Yumurta boyları Türk Gıda Kodeksi / AB sınıflarına göredir (M: 53–63 g, L: 63–73 g kabuklu); yenilebilir kısım ≈ %88 kabul edilmiştir.
//   M bütün ≈ 51 g (beyaz ≈ 34 g) · L bütün ≈ 60 g (beyaz ≈ 40 g).
// v25 → v36: sebzeler artık makroya EKLENİR (USDA çiğ değerleriyle). Yalnız "Yeşillik ve serbest sebzeler" grubu (tere, roka, maydanoz,
// dereotu, marul, salatalık, biberler, limon) çok az ve serbest kullanıldığı için makroya EKLENMEZ, yalnız lif olarak sayılır.
export const FOOD_GROUPS = [["protein", "Protein kaynakları", "egg"], ["carb", "Karbonhidrat kaynakları", "utensils"], ["fruit", "Meyveler ve bal", "apple"], ["fat", "Yağ kaynakları", "drop"],
  ["veg", "Sebzeler", "leaf"], ["herb", "Yeşillik ve serbest sebzeler (makroya eklenmez)", "leaf"]];
export const FOODS = [
  // key, ad, grup, birim ("g" | "adet"), adet başına gram, 100 g için [kcal, protein, karbonhidrat, yağ], kaynak notu
  ["egg_white_m", "Yumurta Beyazı (M)", "protein", "adet", 34, [52, 10.9, 0.73, 0.17], "USDA SR Legacy: Egg, white, raw, fresh (FDC 172183)"],
  ["egg_whole_m", "Yumurta Bütün (M)", "protein", "adet", 51, [143, 12.56, 0.72, 9.51], "USDA SR Legacy: Egg, whole, raw, fresh"],
  ["egg_white_l", "Yumurta Beyazı (L)", "protein", "adet", 40, [52, 10.9, 0.73, 0.17], "USDA SR Legacy: Egg, white, raw, fresh (FDC 172183)"],
  ["egg_whole_l", "Yumurta Bütün (L)", "protein", "adet", 60, [143, 12.56, 0.72, 9.51], "USDA SR Legacy: Egg, whole, raw, fresh"],
  ["chicken_breast", "Tavuk Göğüs", "protein", "g", 0, [112, 22.5, 0, 1.93], "USDA Foundation: Chicken, breast, boneless, skinless, raw (FDC 2646170)"],
  ["beef_lean", "Yağsız Kıyma", "protein", "g", 0, [137, 21.41, 0, 5.0], "USDA SR Legacy: Beef, ground, 95% lean / 5% fat, raw"],
  ["beef_low", "Az Yağlı Kıyma (%10–15)", "protein", "g", 0, [196, 19.3, 0, 12.5], "USDA SR Legacy: Beef, ground, 90/10 ve 85/15, raw — ortalama"],
  ["salmon", "Norveç Somonu", "protein", "g", 0, [208, 20.42, 0, 13.42], "USDA SR Legacy: Fish, salmon, Atlantic, farmed, raw"],
  ["tuna", "Ton Balığı", "protein", "g", 0, [109, 24.4, 0, 0.49], "USDA SR Legacy: Fish, tuna, fresh, yellowfin, raw (FDC 175159)"],
  ["tilapia", "Tilapya Balık", "protein", "g", 0, [96, 20.08, 0, 1.7], "USDA SR Legacy: Fish, tilapia, raw (FDC 175176)"],
  ["whiting", "Mezgit Balık", "protein", "g", 0, [90, 18.31, 0, 1.31], "USDA SR Legacy: Fish, whiting, mixed species, raw"],
  ["greek_yogurt", "Süzme Yoğurt", "protein", "g", 0, [73, 9.95, 3.94, 1.92], "USDA SR Legacy: Yogurt, Greek, plain, lowfat (az yağlı süzme yoğurt)"],
  ["lor", "Lor Peyniri", "protein", "g", 0, [72, 12.39, 2.72, 1.02], "USDA SR Legacy: Cheese, cottage, lowfat, 1% milkfat — az yağlı lor için en yakın karşılık"],
  ["sweet_potato", "Tatlı Patates", "carb", "g", 0, [86, 1.57, 20.12, 0.05, 3.0], "USDA SR Legacy: Sweet potato, raw, unprepared"],
  ["potato", "Sarı Patates", "carb", "g", 0, [77, 2.05, 17.49, 0.09, 2.1], "USDA SR Legacy: Potatoes, flesh and skin, raw"],
  ["oats", "Yulaf Ezmesi", "carb", "g", 0, [379, 13.15, 67.7, 6.52, 10.1], "USDA SR Legacy: Cereals, oats, regular and quick, not fortified, dry (FDC 173904)"],
  ["rice_basmati", "Basmati Pirinç", "carb", "g", 0, [365, 7.13, 79.95, 0.66, 1.3], "USDA SR Legacy: Rice, white, long-grain, regular, raw"],
  ["rice_jasmine", "Yasemin Pirinç", "carb", "g", 0, [365, 7.13, 79.95, 0.66, 1.3], "USDA SR Legacy: Rice, white, long-grain, regular, raw"],
  ["rice_baldo", "Baldo Pirinç", "carb", "g", 0, [360, 6.61, 79.34, 0.58, 1.4], "USDA SR Legacy: Rice, white, medium-grain, raw"],
  ["rye_bread", "Çavdar Ekmek", "carb", "g", 0, [259, 8.5, 48.3, 3.3, 5.8], "USDA SR Legacy: Bread, rye"],
  ["ww_bread", "Tam Buğday Ekmek", "carb", "g", 0, [252, 12.45, 42.71, 3.5, 6.0], "USDA SR Legacy: Bread, whole-wheat, commercially prepared"],
  ["banana", "Muz", "fruit", "g", 0, [89, 1.09, 22.84, 0.33, 2.6], "USDA SR Legacy: Bananas, raw"],
  ["pineapple", "Ananas", "fruit", "g", 0, [50, 0.54, 13.12, 0.12, 1.4], "USDA SR Legacy: Pineapple, raw, all varieties"],
  ["apple_green", "Yeşil Elma", "fruit", "g", 0, [58, 0.44, 13.61, 0.19, 2.8], "USDA SR Legacy: Apples, raw, granny smith, with skin"],
  ["apple_red", "Kırmızı Elma", "fruit", "g", 0, [59, 0.27, 14.06, 0.2, 2.3], "USDA SR Legacy: Apples, raw, red delicious, with skin"],
  ["blueberry", "Yaban Mersini", "fruit", "g", 0, [57, 0.74, 14.49, 0.33, 2.4], "USDA SR Legacy: Blueberries, raw"],
  ["raspberry", "Ahududu", "fruit", "g", 0, [52, 1.2, 11.94, 0.65, 6.5], "USDA SR Legacy: Raspberries, raw"],
  ["blackberry", "Böğürtlen", "fruit", "g", 0, [43, 1.39, 9.61, 0.49, 5.3], "USDA SR Legacy: Blackberries, raw"],
  ["honey", "Bal", "fruit", "g", 0, [304, 0.3, 82.4, 0, 0.2], "USDA SR Legacy: Honey"],
  ["olive_oil", "Zeytinyağı (Soğuk Sıkım)", "fat", "g", 0, [884, 0, 0, 100], "USDA SR Legacy: Oil, olive, salad or cooking"],
  ["coconut_oil", "Hindistancevizi Yağı (Soğuk Sıkım)", "fat", "g", 0, [892, 0, 0, 99.06], "USDA SR Legacy: Oil, coconut"],
  ["avocado", "Avokado", "fat", "g", 0, [160, 2.0, 8.53, 14.66, 6.7], "USDA SR Legacy: Avocados, raw, all commercial varieties"],
  // v25: yağ kaynağı ezmeler (100 g için [kcal, protein, karbonhidrat, yağ, lif])
  ["peanut_butter", "Fıstık Ezmesi (Şekersiz)", "fat", "g", 0, [598, 22.2, 22.3, 51.4, 5.0], "USDA SR Legacy: Peanut butter, smooth style, without salt (FDC 172470)"],   // v38: FDC kaydıyla yeniden doğrulandı (eski değer 588 / 25,09 / 19,56 / 50,39 güncel kayıtla uyuşmuyordu)
  ["almond_butter", "Badem Ezmesi (Şekersiz)", "fat", "g", 0, [614, 20.96, 18.82, 55.5, 10.3], "USDA SR Legacy: Nuts, almond butter, plain, without salt added (FDC 168588)"],
  // v36: protein kaynakları
  ["turkey_breast", "Hindi Göğüs", "protein", "g", 0, [114, 23.3, 0, 2.33, 0], "USDA SR Legacy: Turkey, retail parts, breast, meat only, raw (FDC 174515)"],
  ["sea_bass", "Levrek", "protein", "g", 0, [97, 18.43, 0, 2.0, 0], "USDA SR Legacy: Fish, sea bass, mixed species, raw (FDC 175142)"],
  ["shrimp", "Karides", "protein", "g", 0, [85, 20.1, 0, 0.51, 0], "USDA SR Legacy: Crustaceans, shrimp, raw"],
  ["tuna_can", "Ton Balığı (Konserve, Suyu Süzülmüş)", "protein", "g", 0, [90, 19.0, 0.08, 0.94, 0], "USDA Foundation: Fish, tuna, light, canned in water, drained solids (FDC 334194)"],
  // v36: karbonhidrat kaynakları (kuru / pişmemiş ağırlık)
  ["rice_brown", "Esmer Pirinç", "carb", "g", 0, [367, 7.54, 76.25, 3.2, 3.6], "USDA SR Legacy: Rice, brown, long-grain, raw (FDC 169703)"],
  ["rice_black", "Siyah Pirinç", "carb", "g", 0, [361, 7.57, 77.2, 3.44, 4.18], "USDA Foundation: Rice, black, unenriched, raw (FDC 2710825) — enerji Atwater özel faktörleriyle (361 kcal)"],
  ["rice_cake", "Pirinç Patlağı (Sade)", "carb", "g", 0, [387, 8.2, 81.5, 2.8, 4.2], "USDA SR Legacy: Snacks, rice cakes, brown rice, plain, unsalted (FDC 170250)"],
  ["rice_flour", "Pirinç Unu (Tatlandırıcılı)", "carb", "g", 0, [366, 5.95, 80.13, 1.42, 2.4], "USDA SR Legacy: Rice flour, white, unenriched (FDC 169714) — kalorisiz tatlandırıcı değeri değiştirmez"],
  ["corn_flakes", "Mısır Gevreği (Şekersiz / Sade)", "carb", "g", 0, [365, 6.4, 79.5, 1.6, 3.5], "USDA FNDDS: Cereal, corn flakes, plain (FDC 2708453)"],
  ["pasta", "Makarna (Kuru)", "carb", "g", 0, [371, 13.04, 74.67, 1.51, 3.2], "USDA SR Legacy: Pasta, dry, enriched"],
  ["pasta_ww", "Tam Buğday Makarna (Kuru)", "carb", "g", 0, [352, 13.87, 73.37, 2.93, 9.2], "USDA SR Legacy: Pasta, whole-wheat, dry (FDC 169738)"],
  ["bulgur", "Bulgur (Kuru)", "carb", "g", 0, [342, 12.29, 75.87, 1.33, 12.5], "USDA SR Legacy: Bulgur, dry"],
  ["quinoa", "Kinoa (Kuru)", "carb", "g", 0, [368, 14.12, 64.16, 6.07, 7.0], "USDA SR Legacy: Quinoa, uncooked (FDC 168874)"],
  ["chickpeas", "Nohut (Kuru)", "carb", "g", 0, [378, 20.47, 62.95, 6.04, 12.2], "USDA SR Legacy: Chickpeas, mature seeds, raw (FDC 173756)"],
  ["lentils", "Yeşil Mercimek (Kuru)", "carb", "g", 0, [352, 24.63, 63.35, 1.06, 10.7], "USDA SR Legacy: Lentils, raw (FDC 172420)"],
  // v36: meyveler
  ["pomegranate", "Nar", "fruit", "g", 0, [83, 1.67, 18.7, 1.17, 4.0], "USDA SR Legacy: Pomegranates, raw (FDC 169134)"],
  ["grapefruit", "Greyfurt", "fruit", "g", 0, [42, 0.77, 10.66, 0.14, 1.6], "USDA SR Legacy: Grapefruit, raw, pink and red, all areas"],
  ["orange", "Portakal", "fruit", "g", 0, [47, 0.94, 11.75, 0.12, 2.4], "USDA SR Legacy: Oranges, raw, all commercial varieties (FDC 169097)"],
  ["mandarin", "Mandalina", "fruit", "g", 0, [53, 0.81, 13.34, 0.31, 1.8], "USDA SR Legacy: Tangerines, (mandarin oranges), raw"],
  ["strawberry", "Çilek", "fruit", "g", 0, [32, 0.67, 7.68, 0.3, 2.0], "USDA SR Legacy: Strawberries, raw (FDC 167762)"],
  ["kiwi", "Kivi", "fruit", "g", 0, [61, 1.14, 14.66, 0.52, 3.0], "USDA SR Legacy: Kiwifruit, green, raw"],
  ["pear", "Armut", "fruit", "g", 0, [57, 0.36, 15.23, 0.14, 3.1], "USDA SR Legacy: Pears, raw"],
  ["watermelon", "Karpuz", "fruit", "g", 0, [30, 0.61, 7.55, 0.15, 0.4], "USDA SR Legacy: Watermelon, raw (FDC 167765)"],
  ["grapes", "Üzüm", "fruit", "g", 0, [69, 0.72, 18.1, 0.16, 0.9], "USDA SR Legacy: Grapes, red or green, raw (FDC 174683)"],
  ["cherries", "Kiraz", "fruit", "g", 0, [63, 1.06, 16.01, 0.2, 2.1], "USDA SR Legacy: Cherries, sweet, raw (FDC 171719)"],
  ["dates", "Hurma (Medjool)", "fruit", "g", 0, [277, 1.81, 74.97, 0.15, 6.7], "USDA SR Legacy: Dates, medjool"],
  // v36: çiğ kuruyemişler (tuzsuz)
  ["almond_raw", "Çiğ Badem (Tuzsuz)", "fat", "g", 0, [579, 21.15, 21.55, 49.93, 12.5], "USDA SR Legacy: Nuts, almonds (FDC 170567)"],
  ["hazelnut_raw", "Çiğ Fındık (Tuzsuz)", "fat", "g", 0, [628, 14.95, 16.7, 60.75, 9.7], "USDA SR Legacy: Nuts, hazelnuts or filberts"],
  ["cashew_raw", "Çiğ Kaju (Tuzsuz)", "fat", "g", 0, [553, 18.22, 30.19, 43.85, 3.3], "USDA SR Legacy: Nuts, cashew nuts, raw (FDC 170162)"],
  ["peanut_raw", "Çiğ Yer Fıstığı (Tuzsuz)", "fat", "g", 0, [567, 25.8, 16.13, 49.24, 8.5], "USDA SR Legacy: Peanuts, all types, raw (FDC 172430)"],
  ["pistachio_raw", "Çiğ Antep Fıstığı (Tuzsuz)", "fat", "g", 0, [560, 20.16, 27.17, 45.32, 10.6], "USDA SR Legacy: Nuts, pistachio nuts, raw"],
  ["walnut", "Ceviz İçi (Tuzsuz)", "fat", "g", 0, [654, 15.23, 13.71, 65.21, 6.7], "USDA SR Legacy: Nuts, walnuts, english"],
  // v36: SEBZELER — makroya eklenir (100 g çiğ)
  ["artichoke", "Enginar", "veg", "g", 0, [47, 3.27, 10.51, 0.15, 5.4], "USDA SR Legacy: Artichokes, (globe or french), raw"],
  ["asparagus", "Kuşkonmaz", "veg", "g", 0, [20, 2.2, 3.88, 0.12, 2.1], "USDA SR Legacy: Asparagus, raw"],
  ["broccoli", "Brokoli", "veg", "g", 0, [34, 2.82, 6.64, 0.37, 2.6], "USDA SR Legacy: Broccoli, raw (FDC 170379)"],
  ["cauliflower", "Karnıbahar", "veg", "g", 0, [25, 1.92, 4.97, 0.28, 2.0], "USDA SR Legacy: Cauliflower, raw"],
  ["zucchini", "Kabak (Sakız Kabağı)", "veg", "g", 0, [17, 1.21, 3.11, 0.32, 1.0], "USDA SR Legacy: Squash, summer, zucchini, includes skin, raw"],
  ["pumpkin", "Bal Kabağı", "veg", "g", 0, [26, 1.0, 6.5, 0.1, 0.5], "USDA SR Legacy: Pumpkin, raw (FDC 168448)"],
  ["spinach", "Ispanak", "veg", "g", 0, [23, 2.86, 3.63, 0.39, 2.2], "USDA SR Legacy: Spinach, raw (FDC 168462)"],
  ["green_beans", "Taze Fasulye", "veg", "g", 0, [31, 1.83, 6.97, 0.22, 2.7], "USDA SR Legacy: Beans, snap, green, raw"],
  ["brussels", "Brüksel Lahanası", "veg", "g", 0, [43, 3.38, 8.95, 0.3, 3.8], "USDA SR Legacy: Brussels sprouts, raw (FDC 170383)"],
  ["cabbage", "Lahana", "veg", "g", 0, [25, 1.28, 5.8, 0.1, 2.5], "USDA SR Legacy: Cabbage, raw (FDC 169975)"],
  ["mushroom", "Mantar (Kültür)", "veg", "g", 0, [22, 3.09, 3.26, 0.34, 1.0], "USDA SR Legacy: Mushrooms, white, raw"],
  ["celery", "Kereviz Sapı", "veg", "g", 0, [14, 0.69, 2.97, 0.17, 1.6], "USDA SR Legacy: Celery, raw"],
  ["leek", "Pırasa", "veg", "g", 0, [61, 1.5, 14.15, 0.3, 1.8], "USDA SR Legacy: Leeks, (bulb and lower leaf-portion), raw"],
  ["tomato", "Domates", "veg", "g", 0, [18, 0.88, 3.89, 0.2, 1.2], "USDA SR Legacy: Tomatoes, red, ripe, raw, year round average (FDC 170457)"],
  ["carrot", "Havuç", "veg", "g", 0, [41, 0.93, 9.58, 0.24, 2.8], "USDA SR Legacy: Carrots, raw (FDC 170393)"],
  ["eggplant", "Patlıcan", "veg", "g", 0, [25, 0.98, 5.88, 0.18, 3.0], "USDA SR Legacy: Eggplant, raw (FDC 169228)"],
  ["onion", "Kuru Soğan", "veg", "g", 0, [40, 1.1, 9.34, 0.1, 1.7], "USDA SR Legacy: Onions, raw (FDC 170000)"],
  // YEŞİLLİK VE SERBEST SEBZELER — makroya EKLENMEZ (yalnız lif; 100 g çiğ için)
  ["watercress", "Tere", "herb", "g", 0, [0, 0, 0, 0, 0.5], "USDA SR Legacy: Watercress, raw (lif)"],
  ["arugula", "Roka", "herb", "g", 0, [0, 0, 0, 0, 1.6], "USDA SR Legacy: Arugula, raw (lif)"],
  ["parsley", "Maydanoz", "herb", "g", 0, [0, 0, 0, 0, 3.3], "USDA SR Legacy: Parsley, fresh (lif)"],
  ["dill", "Dereotu", "herb", "g", 0, [0, 0, 0, 0, 2.1], "USDA SR Legacy: Dill weed, fresh (lif)"],
  ["lettuce", "Marul", "herb", "g", 0, [0, 0, 0, 0, 2.1], "USDA SR Legacy: Lettuce, cos or romaine, raw (lif)"],
  ["cucumber", "Salatalık", "herb", "g", 0, [0, 0, 0, 0, 0.5], "USDA SR Legacy: Cucumber, with peel, raw (lif)"],
  ["green_pepper", "Yeşil Biber (Sivri / Çarliston)", "herb", "g", 0, [0, 0, 0, 0, 1.7], "USDA SR Legacy: Peppers, sweet, green, raw (lif)"],
  ["bell_green", "Yeşil Dolma Biber", "herb", "g", 0, [0, 0, 0, 0, 1.7], "USDA SR Legacy: Peppers, sweet, green, raw (lif)"],
  ["bell_red", "Kırmızı Dolma Biber", "herb", "g", 0, [0, 0, 0, 0, 2.1], "USDA SR Legacy: Peppers, sweet, red, raw (lif)"],
  ["red_pepper", "Kırmızı Biber (Kapya)", "herb", "g", 0, [0, 0, 0, 0, 2.1], "USDA SR Legacy: Peppers, sweet, red, raw (lif)"],
  ["lemon", "Limon (Suyu)", "herb", "g", 0, [0, 0, 0, 0, 0.3], "USDA SR Legacy: Lemon juice, raw (lif)"],
].map(([key, name, group, unit, pieceG, m, src]) => ({ key, name, group, unit, pieceG, kcal: m[0], protein: m[1], carb: m[2], fat: m[3], fiber: m[4] || 0, fiberOnly: group === "herb", source: src, micro: FOOD_MICROS[key] || null }));
// v29: HAŞLANMIŞ AĞIRLIK — uzman besini haşlanmış (pişmiş) ağırlıkla da yazabilir. Makrolar her zaman ÇİĞ değerden hesaplanır:
//   çiğ eşdeğer = haşlanmış ağırlık ÷ pişme verimi. Verim = USDA çiğ / pişmiş enerji yoğunluğu oranı (yaklaşık; su kaybı / su çekme).
//   Ör. pirinç ≈ 2,8 (100 g çiğ → ≈ 280 g haşlanmış), tavuk göğüs ≈ 0,74 (100 g çiğ → ≈ 74 g pişmiş). Listede olmayan besin haşlanmaz.
export const COOK_YIELD = {
  chicken_breast: 0.74, beef_lean: 0.78, beef_low: 0.78, salmon: 0.8, tuna: 0.84, tilapia: 0.75, whiting: 0.78,
  egg_white_m: 1, egg_whole_m: 1, egg_white_l: 1, egg_whole_l: 1,
  sweet_potato: 1.13, potato: 0.89, oats: 5.3, rice_basmati: 2.8, rice_jasmine: 2.8, rice_baldo: 2.77,
  pasta: 2.35, quinoa: 3.07, bulgur: 4.12, chickpeas: 2.3, lentils: 3.03,   // v36: USDA pişmiş enerji (makarna 158, kinoa 120, bulgur 83, nohut 164, mercimek 116 kcal/100 g)
  pumpkin: 1.3, carrot: 1.17, eggplant: 0.71,
  artichoke: 0.95, asparagus: 0.92, broccoli: 0.92, cauliflower: 0.92, zucchini: 0.9, spinach: 0.8, green_beans: 0.95, brussels: 0.95, cabbage: 0.9, mushroom: 0.8, leek: 0.9,
};
for (const f of FOODS) f.cook = COOK_YIELD[f.key] || null;
export const FOOD_BY_KEY = Object.fromEntries(FOODS.map((f) => [f.key, f]));
export const MEALS_MAX = 8, MEALS_MIN = 2, FIRST_MEAL = "Sabah Kahvaltısı", LAST_MEAL = "Son Öğün";
// v37: oruç tutan üye — en fazla 2 öğün: Sahur ve İftar
export const FAST_MEALS = ["Sahur", "İftar"];   // v29: en az 2 öğün; ilk ve son öğün sabittir
// v25: beslenme programı günlere göre değişebilir (ör. Pazartesi, Salı… ya da Antrenman günü / Dinlenme günü); en fazla 7 gün.
export const NUTRITION_DAYS_MAX = 7;
// v25: HER ÜYEYE GİDEN, DEĞİŞTİRİLEMEZ NOT (beslenme ve değerli notlar bölümünde her zaman gösterilir; planla saklanmaz, düzenlenemez)
export const FIXED_NOTE = "Pişirme esnasında yağ kesinlikle kullanılmamalıdır! Yemekler haşlanarak hazırlanır. Gramajlar aksi belirtilmedikçe çiğ ağırlıktır (“Haşlanmış ağırlık” yazan besinler pişmiş hâliyle tartılır).";
// v29: değerli notlarda ve beslenme programında her üyeye gösterilen SABİT notlar (düzenlenemez; planla saklanmaz)
export const FIXED_NOTES = [
  ["flame", "Pişirme esnasında yağ kesinlikle kullanılmamalıdır!", "warn"],
  ["drop", "Yemekler haşlanarak hazırlanır; ızgara veya fırın için koçunuza danışın."],
  ["scale", "Gramajlar aksi belirtilmedikçe çiğ (pişirilmemiş) ağırlıktır; “Haşlanmış ağırlık” yazan besinler pişmiş hâliyle tartılır."],
  ["leaf", "Sebze tüketmeyi ihmal etmeyin; her ana öğünde yeşillik veya sebze bulundurun."],
  ["drop", "Su tüketimini ihmal etmeyin; gün içine yayarak için."],
  ["clock", "Öğün saatlerine ve öğün sırasına sadık kalın; öğün atlamayın."],
  ["scale", "Besinleri göz kararı değil, mutfak tartısıyla tartın."],
  ["alert", "Planda olmayan bir besin, sos veya içecek eklemeden önce koçunuza danışın."],
];

// ------------------------------------------------------------------ ANTRENMAN
export const MUSCLE_GROUPS = [
  ["chest", "Göğüs Antrenmanı", "muscle", ["Bench Press", "Incline Bench Press", "Decline Bench Press", "Dumbbell Press", "Incline Dumbbell Press", "Decline Dumbbell Press", "Dumbbell Fly", "Incline Dumbbell Fly",
    "Cable Crossover", "Low Cable Fly", "High Cable Fly", "Pec Deck (Butterfly)", "Machine Chest Press", "Incline Machine Press", "Smith Machine Bench Press", "Incline Smith Press", "Hammer Strength Chest Press", "Dips (Göğüs)", "Push-up (Şınav)", "Svend Press", "Pullover"]],
  ["shoulder", "Omuz Antrenmanı", "target", ["Overhead Press (Barbell)", "Seated Dumbbell Press", "Arnold Press", "Machine Shoulder Press", "Smith Machine Shoulder Press", "Lateral Raise (Dumbbell)", "Cable Lateral Raise",
    "Machine Lateral Raise", "Front Raise", "Cable Front Raise", "Reverse Pec Deck", "Rear Delt Fly (Dumbbell)", "Face Pull", "Upright Row", "Lu Raise", "Landmine Press", "Barbell Shrug", "Dumbbell Shrug"]],
  ["back", "Sırt Antrenmanı", "layers", ["Deadlift", "Rack Pull", "Pull-up (Barfiks)", "Chin-up", "Lat Pulldown (Geniş)", "Lat Pulldown (Dar / V-Bar)", "Barbell Row", "Pendlay Row", "Dumbbell Row (Tek kol)",
    "T-Bar Row", "Seated Cable Row", "Chest Supported Row", "Machine Row", "Meadows Row", "Straight Arm Pulldown", "Cable Pullover", "Hyperextension", "Good Morning"]],
  ["legs", "Bacak Antrenmanı", "steps", ["Back Squat", "Front Squat", "Hack Squat", "Leg Press", "Smith Machine Squat", "Bulgarian Split Squat", "Walking Lunge", "Reverse Lunge", "Goblet Squat", "Leg Extension",
    "Romanian Deadlift", "Stiff-Leg Deadlift", "Lying Leg Curl", "Seated Leg Curl", "Hip Thrust", "Glute Bridge", "Cable Kickback", "Hip Abduction", "Hip Adduction", "Standing Calf Raise", "Seated Calf Raise", "Leg Press Calf Raise", "Step-up", "Sissy Squat"]],
  ["abs", "Karın Antrenmanı", "body", ["Crunch", "Cable Crunch", "Machine Crunch", "Reverse Crunch", "Hanging Leg Raise", "Lying Leg Raise", "Captain's Chair Knee Raise", "Plank", "Side Plank", "Russian Twist",
    "Ab Wheel Rollout", "Bicycle Crunch", "Dead Bug", "Pallof Press", "Wood Chop (Cable)", "Vacuum (Karın içe çekme)", "Mountain Climber", "V-up"]],
  ["biceps", "Ön Kol Antrenmanı", "muscle", ["Barbell Curl", "EZ Bar Curl", "Dumbbell Curl", "Alternating Dumbbell Curl", "Hammer Curl", "Incline Dumbbell Curl", "Preacher Curl", "Machine Preacher Curl", "Concentration Curl",
    "Cable Curl", "Bayesian Cable Curl", "Spider Curl", "Reverse Curl", "Zottman Curl", "Wrist Curl", "Reverse Wrist Curl", "Farmer's Walk"]],
  ["triceps", "Arka Kol Antrenmanı", "muscle", ["Close Grip Bench Press", "Dips (Arka kol)", "Bench Dip", "Skull Crusher (EZ Bar)", "Dumbbell Skull Crusher", "Overhead Dumbbell Extension", "Overhead Cable Extension",
    "Rope Pushdown", "Straight Bar Pushdown", "V-Bar Pushdown", "Single Arm Cable Pushdown", "Dumbbell Kickback", "Cable Kickback (Arka kol)", "JM Press", "Machine Dip", "Diamond Push-up"]],
  ["cardio", "Kardiyo Egzersizi", "pulse", ["Koşu bandı (yürüyüş)", "Koşu bandı (eğimli yürüyüş)", "Koşu bandı (koşu)", "Eliptik", "Sabit bisiklet", "Spin bisiklet", "Kürek (Rowing)", "Merdiven (Stair climber)",
    "Açık hava yürüyüşü", "Açık hava koşusu", "HIIT", "İp atlama", "Yüzme", "Assault bike", "Sled push"]],
].map(([key, name, icon, exercises]) => ({ key, name, icon, exercises }));
export const GROUP_BY_KEY = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g.key, g]));
export const DAYS_MAX = 7, EXERCISES_PER_DAY_MAX = 20, EXERCISES_PER_DAY_MIN = 3;   // v37: her antrenman gününde en az 3 hareket
// v29: set en fazla 5; tekrar 3–20 (tek sayı ya da "8-12" gibi aralık). Aynı gün aynı hareket iki kez yazılamaz.
export const SETS_MAX = 5, REPS_MIN = 3, REPS_MAX = 20;
export const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

// ------------------------------------------------------------------ SUPPLEMENT
export const SUPP_GROUPS = [
  ["protein", "Protein", "egg", ["Whey Protein", "Whey Protein İzolat", "Hidrolize Whey", "Kazein", "Yumurta Proteini", "Vegan Protein (Bezelye / Pirinç)", "Sığır Proteini"]],
  ["amino", "Amino Asitler", "flask", ["BCAA", "EAA", "L-Glutamin", "L-Karnitin", "Asetil L-Karnitin", "Beta-Alanin", "L-Sitrülin Malat", "L-Arjinin", "Taurin", "Glisin", "L-Tirozin", "HMB"]],
  ["creatine", "Kreatin", "bolt", ["Kreatin Monohidrat", "Kreatin HCl", "Kre-Alkalyn"]],
  ["perf", "Performans ve Enerji", "flame", ["Kafein", "Pre-Workout", "Nitrat (Pancar Kökü)", "Elektrolit"]],
  ["carb", "Karbonhidrat ve Kilo Alımı", "utensils", ["Maltodekstrin", "Dekstroz", "Cyclic Dextrin", "Waxy Maize", "Gainer (Kilo alımı)"]],
  ["fat", "Yağ Asitleri", "drop", ["Omega-3 (Balık Yağı)", "Krill Yağı", "CLA", "MCT Yağı"]],
  ["vitamin", "Vitaminler", "pill", ["Multivitamin", "Vitamin A", "Vitamin B1 (Tiamin)", "Vitamin B2 (Riboflavin)", "Vitamin B3 (Niasin)", "Vitamin B5 (Pantotenik asit)", "Vitamin B6", "Vitamin B7 (Biotin)",
    "Vitamin B9 (Folat)", "Vitamin B12", "Vitamin B Complex", "Vitamin C", "Vitamin D3", "Vitamin D3 + K2", "Vitamin E", "Vitamin K2"]],
  ["mineral", "Mineraller", "shield", ["Magnezyum (Sitrat / Bisglisinat)", "Çinko", "ZMA", "Kalsiyum", "Demir", "Potasyum", "Selenyum", "İyot", "Krom", "Bakır", "Manganez", "Sodyum (Tuz tableti)"]],
  ["other", "Diğer", "spark", ["Kolajen", "Glukozamin + Kondroitin", "MSM", "Ashwagandha", "Rhodiola", "Melatonin", "Probiyotik", "Koenzim Q10", "Psyllium (Lif)", "Yeşil Çay Ekstresi", "Zerdeçal (Kurkumin)",
    "Alfa Lipoik Asit", "NAC", "Elektrolit Tozu", "Sindirim Enzimi"]],
].map(([key, name, icon, items]) => ({ key, name, icon, items }));
// Her kalemin görsel kimliği: [biçim, kısa kod]. Biçim çizimi arayüzde (avf-glyphs.js) yapılır; kod rozet olarak yazılır.
// Biçimler: tub (toz kutu), capsule, softgel, tablet, bottle (sıvı), leaf (bitkisel), element (mineral), vial, ampoule, blister.
export const SUPP_GLYPH = {
  "Whey Protein": ["tub", "WP"], "Whey Protein İzolat": ["tub", "ISO"], "Hidrolize Whey": ["tub", "HYD"], "Kazein": ["tub", "CAS"], "Yumurta Proteini": ["tub", "EGG"], "Vegan Protein (Bezelye / Pirinç)": ["tub", "VEG"], "Sığır Proteini": ["tub", "BEEF"],
  "BCAA": ["tub", "BCAA"], "EAA": ["tub", "EAA"], "L-Glutamin": ["tub", "GLN"], "L-Karnitin": ["bottle", "CAR"], "Asetil L-Karnitin": ["capsule", "ALC"], "Beta-Alanin": ["tub", "βA"], "L-Sitrülin Malat": ["tub", "CIT"], "L-Arjinin": ["capsule", "ARG"],
  "Taurin": ["tub", "TAU"], "Glisin": ["tub", "GLY"], "L-Tirozin": ["capsule", "TYR"], "HMB": ["capsule", "HMB"],
  "Kreatin Monohidrat": ["tub", "CM"], "Kreatin HCl": ["capsule", "HCL"], "Kre-Alkalyn": ["capsule", "KRE"],
  "Kafein": ["tablet", "CAF"], "Pre-Workout": ["tub", "PRE"], "Nitrat (Pancar Kökü)": ["tub", "NO3"], "Elektrolit": ["tub", "ELK"],
  "Maltodekstrin": ["tub", "MAL"], "Dekstroz": ["tub", "DEX"], "Cyclic Dextrin": ["tub", "HBC"], "Waxy Maize": ["tub", "WXM"], "Gainer (Kilo alımı)": ["tub", "GNR"],
  "Omega-3 (Balık Yağı)": ["softgel", "Ω3"], "Krill Yağı": ["softgel", "KRL"], "CLA": ["softgel", "CLA"], "MCT Yağı": ["bottle", "MCT"],
  "Multivitamin": ["tablet", "MV"], "Vitamin A": ["capsule", "A"], "Vitamin B1 (Tiamin)": ["tablet", "B1"], "Vitamin B2 (Riboflavin)": ["tablet", "B2"], "Vitamin B3 (Niasin)": ["tablet", "B3"], "Vitamin B5 (Pantotenik asit)": ["tablet", "B5"],
  "Vitamin B6": ["tablet", "B6"], "Vitamin B7 (Biotin)": ["tablet", "B7"], "Vitamin B9 (Folat)": ["tablet", "B9"], "Vitamin B12": ["tablet", "B12"], "Vitamin B Complex": ["capsule", "B+"], "Kolin (B4)": ["tablet", "B4"], "İnositol (B8)": ["tablet", "B8"], "Vitamin C": ["tablet", "C"],
  "Vitamin D3": ["softgel", "D3"], "Vitamin D3 + K2": ["softgel", "D3K2"], "Vitamin E": ["softgel", "E"], "Vitamin K2": ["softgel", "K2"],
  "Magnezyum (Sitrat / Bisglisinat)": ["element", "Mg"], "Çinko": ["element", "Zn"], "ZMA": ["element", "ZMA"], "Kalsiyum": ["element", "Ca"], "Demir": ["element", "Fe"], "Potasyum": ["element", "K"], "Selenyum": ["element", "Se"],
  "İyot": ["element", "I"], "Krom": ["element", "Cr"], "Bakır": ["element", "Cu"], "Manganez": ["element", "Mn"], "Sodyum (Tuz tableti)": ["element", "Na"],
  "Kolajen": ["tub", "COL"], "Glukozamin + Kondroitin": ["tablet", "G+C"], "MSM": ["capsule", "MSM"], "Ashwagandha": ["leaf", "ASH"], "Rhodiola": ["leaf", "RHO"], "Melatonin": ["tablet", "MEL"], "Probiyotik": ["capsule", "PRO"],
  "Koenzim Q10": ["softgel", "Q10"], "Psyllium (Lif)": ["leaf", "PSY"], "Yeşil Çay Ekstresi": ["leaf", "EGCG"], "Zerdeçal (Kurkumin)": ["leaf", "CUR"], "Alfa Lipoik Asit": ["capsule", "ALA"], "NAC": ["capsule", "NAC"],
  "Elektrolit Tozu": ["tub", "ELK"], "Sindirim Enzimi": ["capsule", "ENZ"],
};
// Kalori içeren supplementlerin tipik besin değeri (100 g için [kcal, protein, karbonhidrat, yağ]) ve birim başına gram.
// Ürüne göre değişir; planda "tipik değer" olarak gösterilir. unitG: ölçek / kapsül / mL için gram karşılığı.
export const SUPP_MACROS = {
  // v38: whey değerleri Scitec Nutrition 100% Whey Protein Professional etiketinden (scitecnutrition.com: 100 g = 382 kcal, 73 g protein, 8,4 g karbonhidrat, 5,9 g yağ, 1,3 g tuz; 1 servis 30 g)
  "Whey Protein": { m: [382, 73, 8.4, 5.9], unitG: { "ölçek": 30 }, micro: { na: 520 }, src: "Scitec Nutrition 100% Whey Protein Professional etiketi" }, "Whey Protein İzolat": { m: [370, 90, 2, 1], unitG: { "ölçek": 30 } }, "Hidrolize Whey": { m: [380, 85, 4, 2], unitG: { "ölçek": 30 } },
  "Kazein": { m: [360, 80, 6, 2], unitG: { "ölçek": 33 } }, "Yumurta Proteini": { m: [375, 80, 5, 1], unitG: { "ölçek": 30 } }, "Vegan Protein (Bezelye / Pirinç)": { m: [390, 76, 7, 7], unitG: { "ölçek": 30 } },
  "Sığır Proteini": { m: [380, 90, 1, 1], unitG: { "ölçek": 30 } }, "Kolajen": { m: [360, 90, 0, 0], unitG: { "ölçek": 10 } },
  "Maltodekstrin": { m: [380, 0, 95, 0], unitG: { "ölçek": 50 } }, "Dekstroz": { m: [365, 0, 91, 0], unitG: { "ölçek": 50 } }, "Cyclic Dextrin": { m: [380, 0, 95, 0], unitG: { "ölçek": 50 } },
  "Waxy Maize": { m: [380, 0, 95, 0], unitG: { "ölçek": 50 } }, "Gainer (Kilo alımı)": { m: [380, 20, 75, 2], unitG: { "ölçek": 100 } },
  // v38: Nature's Supreme Omega 3 1000 mg (naturessupreme.com): 1 kapsül = 1.000 mg balık yağı, 360 mg EPA, 260 mg DHA; enerji yağdan hesaplanır (1 g × 9 kcal)
  "Omega-3 (Balık Yağı)": { m: [900, 0, 0, 100], unitG: { "kapsül": 1, "mL": 0.92 }, micro: { epa: 36000, dha: 26000 }, src: "Nature's Supreme Omega 3 1000 mg etiketi" }, "Krill Yağı": { m: [900, 0, 0, 100], unitG: { "kapsül": 0.5 } }, "CLA": { m: [900, 0, 0, 100], unitG: { "kapsül": 1 } },
  "MCT Yağı": { m: [830, 0, 0, 100], unitG: { "mL": 0.94, "ölçek": 15 } },
};
// v38: "Aromasız" ibaresi yalnız sade (aromasız) satılan bu ürünlerde gösterilir; protein tozları aromalıdır, onlarda tipik değer kullanılır.
// v44: içeriği etikete göre bilinen kombine ürünler — bir birimdeki (kapsül / tablet) etken maddeler. Plan özetinde ürün yerine
// bu maddeler, alınan adetle çarpılarak tek tek listelenir (aynı adlı tekil vitaminlerle toplanır). Yalnız etikete bağlı ürünler.
// Nature's Supreme Vitamin B Complex (naturessupreme.com ürün sayfası, "Ürün İçeriği", 1 bitkisel kapsül; günde 1 kapsül önerilir).
export const SUPP_LABELS = {
  "Vitamin B Complex": {
    per: ["kapsül", "tablet"], src: "Nature's Supreme Vitamin B Complex etiketi",
    // [ad (plan özetinde, tekil vitaminle aynı ad → toplanır), miktar, birim, kısa ad]
    items: [["Vitamin B1 (Tiamin)", 100, "mg", "B1"], ["Vitamin B2 (Riboflavin)", 100, "mg", "B2"], ["Vitamin B3 (Niasin)", 100, "mg", "B3"],
      ["Kolin (B4)", 50, "mg", "B4"], ["Vitamin B5 (Pantotenik asit)", 100, "mg", "B5"], ["Vitamin B6", 10, "mg", "B6"],
      ["Vitamin B7 (Biotin)", 100, "mcg", "B7"], ["İnositol (B8)", 50, "mg", "B8"], ["Vitamin B9 (Folat)", 100, "mcg", "B9"], ["Vitamin B12", 100, "mcg", "B12"]],
  },
};
// v44: adı değişen supplementler (kayıtlı planlarda eski adla gelirse yeni ada çevrilir; migrate-v38 kayıtları zaten günceller)
export const SUPP_RENAMED = { "B Kompleks": "Vitamin B Complex" };
export const SUPP_UNFLAVORED = ["Kreatin Monohidrat", "Kreatin HCl", "Kre-Alkalyn", "L-Glutamin", "L-Arjinin", "Taurin", "L-Sitrülin Malat"];
// SUPP_MACROS[x].micro: 100 g ürün için mikro değer (mg). EPA / DHA besin tablosunda yoktur, supplementten ayrı satır olarak gösterilir.
export const SUPP_MICRO_KEYS = [["epa", "EPA", "mg"], ["dha", "DHA", "mg"]];
export const SUPP_UNITS = ["g", "mg", "mcg", "IU", "kapsül", "tablet", "ölçek", "mL", "damla"];
// v29: her supplementin ölçüldüğü birimler (ilki varsayılan). Toz ürünler gram / ölçek (gram değerinin lbs karşılığı arayüzde gösterilir),
// vitaminler etikete göre IU / mcg / mg, mineraller mg / mcg, kapsül ve tablet ürünler adetle.
const U_POWDER = ["g", "ölçek"], U_CAPS = ["kapsül", "mg"], U_MG = ["mg", "kapsül", "tablet"];
export const SUPP_UNIT_MAP = {
  "Whey Protein": U_POWDER, "Whey Protein İzolat": U_POWDER, "Hidrolize Whey": U_POWDER, "Kazein": U_POWDER, "Yumurta Proteini": U_POWDER, "Vegan Protein (Bezelye / Pirinç)": U_POWDER, "Sığır Proteini": U_POWDER,
  "BCAA": U_POWDER, "EAA": U_POWDER, "L-Glutamin": U_POWDER, "L-Karnitin": ["mL", "g", "mg", "kapsül"], "Asetil L-Karnitin": ["mg", "g", "kapsül"], "Beta-Alanin": U_POWDER, "L-Sitrülin Malat": U_POWDER,
  "L-Arjinin": ["g", "mg", "kapsül"], "Taurin": U_POWDER, "Glisin": U_POWDER, "L-Tirozin": ["mg", "kapsül"], "HMB": ["g", "kapsül"],
  "Kreatin Monohidrat": U_POWDER, "Kreatin HCl": ["g", "kapsül"], "Kre-Alkalyn": ["g", "kapsül"],
  "Kafein": ["mg", "tablet", "kapsül"], "Pre-Workout": U_POWDER, "Nitrat (Pancar Kökü)": U_POWDER, "Elektrolit": U_POWDER,
  "Maltodekstrin": U_POWDER, "Dekstroz": U_POWDER, "Cyclic Dextrin": U_POWDER, "Waxy Maize": U_POWDER, "Gainer (Kilo alımı)": U_POWDER,
  "Omega-3 (Balık Yağı)": ["kapsül", "mg", "mL"], "Krill Yağı": ["kapsül", "mg"], "CLA": ["kapsül", "mg", "g"], "MCT Yağı": ["mL", "g", "ölçek"],
  "Multivitamin": ["tablet", "kapsül"], "Vitamin A": ["IU", "mcg"], "Vitamin B1 (Tiamin)": ["mg"], "Vitamin B2 (Riboflavin)": ["mg"], "Vitamin B3 (Niasin)": ["mg"], "Vitamin B5 (Pantotenik asit)": ["mg"],
  "Vitamin B6": ["mg"], "Vitamin B7 (Biotin)": ["mcg"], "Vitamin B9 (Folat)": ["mcg"], "Vitamin B12": ["mcg"], "Vitamin B Complex": ["kapsül", "tablet"], "Vitamin C": ["mg", "g"],
  "Vitamin D3": ["IU"], "Vitamin D3 + K2": ["IU"], "Vitamin E": ["IU", "mg"], "Vitamin K2": ["mcg"],
  "Magnezyum (Sitrat / Bisglisinat)": ["mg"], "Çinko": ["mg"], "ZMA": ["kapsül"], "Kalsiyum": ["mg"], "Demir": ["mg"], "Potasyum": ["mg"], "Selenyum": ["mcg"], "İyot": ["mcg"], "Krom": ["mcg"], "Bakır": ["mg"], "Manganez": ["mg"], "Sodyum (Tuz tableti)": ["tablet", "mg"],
  "Kolajen": U_POWDER, "Glukozamin + Kondroitin": ["mg", "tablet"], "MSM": ["g", "mg", "kapsül"], "Ashwagandha": U_MG, "Rhodiola": U_MG, "Melatonin": ["mg"], "Probiyotik": ["kapsül"],
  "Koenzim Q10": U_MG, "Psyllium (Lif)": U_POWDER, "Yeşil Çay Ekstresi": U_MG, "Zerdeçal (Kurkumin)": U_MG, "Alfa Lipoik Asit": U_MG, "NAC": U_MG, "Elektrolit Tozu": U_POWDER, "Sindirim Enzimi": ["kapsül"],
};
export const SUPP_STATE = [["fasted", "Açlık"], ["fed", "Tokluk"], ["any", "Farketmez"]];
// v29: kullanım zamanları (aynı supplement aynı zamana iki kez yazılamaz; farklı zamanlara yazılabilir — ör. sabah ve 2. öğünde kreatin)
// v36: öğün öğün planlama — Sabah (1. öğün) ve Son Öğün sabittir, aradakiler 2.–7. öğün. Üyeye öğün sırasıyla listelenir.
//   Üçüncü alan: "meal" (öğün yuvası), "extra" (antrenman / gece), "legacy" (eski kayıtlar için kabul edilir; yeni girişte sunulmaz).
export const SUPP_WHEN = [["morning", "Sabah", "meal"], ["m2", "2. Öğün", "meal"], ["m3", "3. Öğün", "meal"], ["m4", "4. Öğün", "meal"], ["m5", "5. Öğün", "meal"], ["m6", "6. Öğün", "meal"],
  ["m7", "7. Öğün", "meal"], ["last", "Son Öğün", "meal"], ["pre", "Antrenman öncesi", "extra"], ["intra", "Antrenman sırasında", "extra"], ["post", "Antrenman sonrası", "extra"],
  ["night", "Yatmadan önce", "extra"], ["noon", "Öğle", "legacy"], ["evening", "Akşam", "legacy"], ["meal", "Öğünle", "legacy"]];
export const ITEMS_MAX = 40;

// ------------------------------------------------------------------ FARMAKOLOJİ
// Yalnız madde LİSTESİ ve hesap kuralı. Doz, sıklık, süre ve konsantrasyon (mg/mL) değerlerini planı hazırlayan uzman girer;
// sistem doz önermez. Enjeksiyonda çekilecek hacim = uygulama dozu (mg) ÷ konsantrasyon (mg/mL).
export const PHARMA_GROUPS = [
  ["inj", "Enjektabl Steroidler", "syringe", "inj", ["Testosteron Enantat", "Testosteron Sipionat", "Testosteron Propiyonat", "Sustanon 250", "Testosteron Undekanoat", "Nandrolon Dekanoat", "Nandrolon Fenilpropiyonat (NPP)",
    "Trenbolon Asetat", "Trenbolon Enantat", "Trenbolon Hexahidrobenzilkarbonat", "Drostanolon Propiyonat (Masteron P)", "Drostanolon Enantat (Masteron E)", "Metenolon Enantat (Primobolan Depot)", "Boldenon Undesilenat", "Stanozolol (Enjektabl)"]],
  ["oral", "Oral Steroidler", "pill", "oral", ["Oksandrolon (Anavar)", "Metandrostenolon (Dianabol)", "Stanozolol (Oral)", "Oksimetolon (Anadrol)", "Klorodehidrometiltestosteron (Turinabol)", "Metiltestosteron", "Fluoksimesteron (Halotestin)", "Mesterolon (Proviron)"]],
  ["peptide", "Peptitler", "flask", "pep", ["BPC-157", "TB-500", "BPC-157 + TB-500", "Ipamorelin", "CJC-1295 (DAC'sız)", "CJC-1295 + Ipamorelin", "GHRP-6", "Hexarelin", "Tesamorelin", "Sermorelin", "HGH",
    "Semaglutide", "Tirzepatide", "Retatrutide", "AOD-9604", "MOTS-c", "GHK-Cu", "Epitalon", "Melanotan II", "PT-141", "Selank", "Semax", "Thymosin Alpha-1", "KPV", "SS-31", "NAD+", "IGF-1 LR3", "HCG"]],
  ["protect", "Koruyucular", "shield", "oral", ["Arimidex (Anastrozol)", "Tamoxifen (Nolvadex)", "Klomen (Klomifen)", "Proviron (Mesterolon)", "Dostinex (Kabergolin)", "Cialis (Tadalafil)", "Aspirin",
    "NAC-600 (N-Asetil Sistein)", "TUDCA", "Liv-52", "Deve Dikeni (Silimarin)", "Saw Palmetto",
    // v37: bitkisel / destekleyici ürünler (Omega-3 ve Koenzim Q10 buradan çıkarıldı; ikisi supplement planında)
    "Ashwagandha", "Zerdeçal (Kurkumin)", "Berberin", "Bergamot (Citrus Bergamot)", "Enginar Ekstresi", "Taurin", "Ginkgo Biloba", "Tongkat Ali"]],
].map(([key, name, icon, mode, items]) => ({ key, name, icon, mode, items }));
// Görsel kimlik ve klasik piyasa sunumu (etiket bilgisi — doz değildir):
//   inj: [kod, mg/mL]  · oral/koruyucu: [kod, tablet başına mg]  · peptit: [kod, şişe seçenekleri (Alpeptit kataloğu), birim]
export const PHARMA_INFO = {
  "Testosteron Enantat": ["TE", 250], "Testosteron Sipionat": ["TC", 250], "Testosteron Propiyonat": ["TP", 100], "Sustanon 250": ["S250", 250], "Testosteron Undekanoat": ["TU", 250],
  "Nandrolon Dekanoat": ["ND", 250], "Nandrolon Fenilpropiyonat (NPP)": ["NPP", 100], "Trenbolon Asetat": ["TA", 100], "Trenbolon Enantat": ["TRE", 200], "Trenbolon Hexahidrobenzilkarbonat": ["THX", 76.5],
  "Drostanolon Propiyonat (Masteron P)": ["MP", 100], "Drostanolon Enantat (Masteron E)": ["ME", 200], "Metenolon Enantat (Primobolan Depot)": ["PRI", 100], "Boldenon Undesilenat": ["EQ", 250], "Stanozolol (Enjektabl)": ["WI", 50],
  "Oksandrolon (Anavar)": ["VAR", 10], "Metandrostenolon (Dianabol)": ["DBL", 10], "Stanozolol (Oral)": ["WO", 10], "Oksimetolon (Anadrol)": ["ADR", 50], "Klorodehidrometiltestosteron (Turinabol)": ["TBL", 10],
  "Metiltestosteron": ["MT", 25], "Fluoksimesteron (Halotestin)": ["HAL", 10], "Mesterolon (Proviron)": ["PRV", 25],
  "Arimidex (Anastrozol)": ["ARI", 1], "Tamoxifen (Nolvadex)": ["NOL", 20], "Klomen (Klomifen)": ["CLO", 50], "Proviron (Mesterolon)": ["PRV", 25], "Dostinex (Kabergolin)": ["CAB", 0.5], "Cialis (Tadalafil)": ["CIA", 5], "Aspirin": ["ASP", 100],
  "NAC-600 (N-Asetil Sistein)": ["NAC", 600], "TUDCA": ["TUD", 250], "Liv-52": ["L52", null], "Deve Dikeni (Silimarin)": ["SIL", 140], "Saw Palmetto": ["SAW", 320],
  "Ashwagandha": ["ASH", null], "Zerdeçal (Kurkumin)": ["CUR", null], "Berberin": ["BRB", null], "Bergamot (Citrus Bergamot)": ["BRG", null], "Enginar Ekstresi": ["ENG", null], "Taurin": ["TAU", null],
  "Ginkgo Biloba": ["GNK", null], "Tongkat Ali": ["TGK", null],
  "AOD-9604": ["AOD", [2, 5]], "BPC-157": ["BPC", [5, 10]], "BPC-157 + TB-500": ["B+T", [10, 20]], "CJC-1295 (DAC'sız)": ["CJC", [2, 5]], "CJC-1295 + Ipamorelin": ["C+I", [10]], "Epitalon": ["EPI", [10, 50]],
  "GHK-Cu": ["GHK", [50, 100]], "GHRP-6": ["GH6", [5, 10]], "Hexarelin": ["HEX", [2, 5]], "HGH": ["HGH", [10, 15, 24], "IU"], "Ipamorelin": ["IPA", [5, 10]], "KPV": ["KPV", [5, 10]],
  "Melanotan II": ["MT2", [10]], "MOTS-c": ["MOT", [10, 40]], "NAD+": ["NAD", [100, 500]], "PT-141": ["PT", [10]], "Retatrutide": ["RET", [5, 10, 20]], "Selank": ["SEL", [5, 10]],
  "Semaglutide": ["SEM", [2, 5, 10]], "Semax": ["SMX", [5, 10]], "Sermorelin": ["SER", [2, 5]], "SS-31": ["SS31", [10, 50]], "TB-500": ["TB", [5, 10]], "Tesamorelin": ["TES", [2, 5, 10]],
  "Thymosin Alpha-1": ["TA1", [5, 10]], "Tirzepatide": ["TIR", [5, 10, 15, 20, 30]], "IGF-1 LR3": ["IGF", [1]], "HCG": ["HCG", [5000], "IU"],
};
export const PHARMA_FREQ = [["daily", "Her gün"], ["eod", "Gün aşırı"], ["e3d", "3 günde bir"], ["w1", "Haftada 1"], ["w2", "Haftada 2"], ["w3", "Haftada 3"], ["w4", "Haftada 4"], ["w5", "Haftada 5"], ["custom", "Özel (notta belirtin)"]];
// haftalık uygulama sayısı (haftalık toplam mg hesabı için)
export const FREQ_PER_WEEK = { daily: 7, eod: 3.5, e3d: 7 / 3, w1: 1, w2: 2, w3: 3, w4: 4, w5: 5, custom: null };
// v37: listeden çıkarılan / adı değişen maddeler — eski planlarda kalır; yeniden kaydedilirken yeni ada çevrilir ya da korunur
export const PHARMA_RENAMED = { "HGH (Somatropin)": "HGH" };
export const PHARMA_LEGACY = { protect: ["Omega-3 (Balık Yağı)", "Koenzim Q10"] };
export const DOSE_UNITS = ["mg", "mcg", "IU"];

// ------------------------------------------------------------------ DEĞERLİ NOTLAR
export const NOTE_FIELDS = {
  rest: { label: "Set arası dinlenme", icon: "timer", options: ["45 sn", "60 sn", "75 sn", "90 sn", "2 dk", "2,5 dk", "3 dk", "4 dk", "5 dk"] },
  water: { label: "Günlük su", icon: "drop", options: ["1,5 L", "2 L", "2,5 L", "3 L", "3,5 L", "4 L", "4,5 L", "5 L", "5,5 L", "6 L", "6,5 L", "7 L", "7,5 L", "8 L"] },
  salt: { label: "Günlük Himalaya tuzu", icon: "flask", options: ["Tuzsuz", "1 g", "2 g", "3 g", "4 g", "5 g", "6 g", "7 g", "8 g", "10 g", "12 g", "15 g"] },
  sleep: { label: "Uyku süresi", icon: "clock", options: ["6 saat", "6,5 saat", "7 saat", "7,5 saat", "8 saat", "8,5 saat", "9 saat", "9,5 saat", "10 saat"] },
  bedtime: { label: "Yatış saati", icon: "clock", options: ["21:00", "21:30", "22:00", "22:30", "23:00", "23:30", "00:00", "00:30", "01:00"] },
  // v29
  steps: { label: "Günlük adım hedefi", icon: "steps", options: ["6.000", "7.000", "8.000", "9.000", "10.000", "12.000", "14.000", "15.000", "18.000", "20.000"] },
  cardio: { label: "Kardiyo zamanı", icon: "pulse", options: ["Sabah aç karnına", "Antrenman sonrası", "Akşam", "Antrenmandan ayrı bir saatte", "Kardiyo yok"] },
  cheat: { label: "Serbest öğün", icon: "utensils", options: ["Yok", "Haftada 1", "2 haftada 1", "Ayda 1"] },
  weighin: { label: "Tartılma günü", icon: "scale", options: ["Her sabah", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"] },
  photo: { label: "Gelişim fotoğrafı günü", icon: "image", options: ["Haftada 1 (Pazartesi)", "Haftada 1 (Pazar)", "2 haftada 1", "Ayda 1"] },
  caffeine: { label: "Kafein sınırı", icon: "coffee", options: ["Serbest", "Günde 1 fincan", "Günde 2 fincan", "Öğleden sonra yok", "Kafein yok"] },
};

// v36: listeden çıkarılan seçenekler eski planlarda kalabilir (yeniden kaydedilince de kabul edilir; yeni seçimde sunulmaz)
export const NOTE_LEGACY = { rest: ["30 sn"] };
export const NOTE_MAX = 500;
export function catalog() {
  return { foods: FOODS, foodGroups: FOOD_GROUPS, mealsMax: MEALS_MAX, mealsMin: MEALS_MIN, firstMeal: FIRST_MEAL, lastMeal: LAST_MEAL, fastMeals: FAST_MEALS, nutritionDaysMax: NUTRITION_DAYS_MAX, fixedNote: FIXED_NOTE, fixedNotes: FIXED_NOTES,
    groups: MUSCLE_GROUPS, daysMax: DAYS_MAX, exercisesMax: EXERCISES_PER_DAY_MAX, exercisesMin: EXERCISES_PER_DAY_MIN, setsMax: SETS_MAX, repsMin: REPS_MIN, repsMax: REPS_MAX, weekdays: WEEKDAYS,
    supps: SUPP_GROUPS, suppUnits: SUPP_UNITS, suppUnitMap: SUPP_UNIT_MAP, suppState: SUPP_STATE, suppWhen: SUPP_WHEN, itemsMax: ITEMS_MAX,
    suppGlyph: SUPP_GLYPH, suppMacros: SUPP_MACROS, suppLabels: SUPP_LABELS, suppUnflavored: SUPP_UNFLAVORED, microKeys: MICRO_KEYS, suppMicroKeys: SUPP_MICRO_KEYS, pharmaInfo: PHARMA_INFO,
    pharma: PHARMA_GROUPS, pharmaFreq: PHARMA_FREQ, freqPerWeek: FREQ_PER_WEEK, doseUnits: DOSE_UNITS, notes: NOTE_FIELDS, noteMax: NOTE_MAX };
}

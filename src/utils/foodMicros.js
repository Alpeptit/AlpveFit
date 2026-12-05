// v38: besinlerin mikro besin değerleri — 100 g için, USDA FoodData Central kayıtlarından tek tek alınıp makro değerleriyle karşılaştırılarak doğrulandı.
// Sıra: na, k, ca, mg, fe, zn, vc, va, vd, b12, fol (Na, K, Ca, Mg, Fe, Zn, C vitamini mg · A vitamini RAE µg · D vitamini µg · B12 µg · folat DFE µg).
// null: USDA kaydında değer yok ya da (ABD'de zenginleştirilmiş üründe) zenginleştirmeden gelen değer — Türkiye ürünü için bilinmiyor.
export const MICRO_KEYS = [["na", "Sodyum", "mg"], ["k", "Potasyum", "mg"], ["ca", "Kalsiyum", "mg"], ["mg", "Magnezyum", "mg"], ["fe", "Demir", "mg"], ["zn", "Çinko", "mg"],
  ["vc", "C Vitamini", "mg"], ["va", "A Vitamini (RAE)", "µg"], ["vd", "D Vitamini", "µg"], ["b12", "B12 Vitamini", "µg"], ["fol", "Folat (DFE)", "µg"]];
export const FOOD_MICROS = {
  egg_white_m: [166, 163, 7, 11, 0.08, 0.03, 0, 0, 0, 0.09, 4], // FDC 172183 Egg, white, raw, fresh
  egg_whole_m: [142, 138, 56, 12, 1.75, 1.29, 0, 160, 2, 0.89, 47], // FDC 171287 Egg, whole, raw, fresh
  egg_white_l: [166, 163, 7, 11, 0.08, 0.03, 0, 0, 0, 0.09, 4], // FDC 172183 Egg, white, raw, fresh
  egg_whole_l: [142, 138, 56, 12, 1.75, 1.29, 0, 160, 2, 0.89, 47], // FDC 171287 Egg, whole, raw, fresh
  chicken_breast: [45, 334, 5, 28, 0.37, 0.68, 0, 9, 0, 0.21, 9], // FDC 171077 Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw
  beef_lean: [66, 346, 9, 22, 2.38, 5.09, 0, 4, 0.1, 2.24, 5], // FDC 171790 Beef, ground, 95% lean meat / 5% fat, raw
  beef_low: [66, 308, 13.5, 19, 2.165, 4.635, 0, 4, 0.1, 2.19, 6], // FDC 174030 Beef, ground, 90% lean meat / 10% fat, raw + FDC 171796 Beef, ground, 85% lean meat / 15% fat, raw
  salmon: [59, 363, 9, 27, 0.34, 0.36, 3.9, 58, 11, 3.23, 26], // FDC 175167 Fish, salmon, Atlantic, farmed, raw
  tuna: [45, 441, 4, 35, 0.77, 0.37, 0, 18, 1.7, 2.08, 2], // FDC 175159 Fish, tuna, fresh, yellowfin, raw
  tilapia: [52, 302, 10, 27, 0.56, 0.33, 0, 0, 3.1, 1.58, 24], // FDC 175176 Fish, tilapia, raw
  whiting: [72, 249, 48, 21, 0.34, 0.88, 0, 30, 1.4, 2.3, 13], // FDC 173713 Fish, whiting, mixed species, raw
  greek_yogurt: [34, 141, 115, 11, 0.04, 0.6, 0.8, 90, 0, 0.52, 12], // FDC 170903 Yogurt, Greek, plain, lowfat
  lor: [406, 86, 61, 5, 0.14, 0.38, 0, 11, 0, 0.63, 12], // FDC 173417 Cheese, cottage, lowfat, 1% milkfat
  sweet_potato: [55, 337, 30, 25, 0.61, 0.3, 2.4, 709, 0, 0, 11], // FDC 168482 Sweet potato, raw, unprepared
  potato: [6, 425, 12, 23, 0.81, 0.3, 19.7, 0, 0, 0, 15], // FDC 170026 Potatoes, flesh and skin, raw
  oats: [6, 362, 52, 138, 4.25, 3.64, 0, 0, 0, 0, 32], // FDC 173904 Cereals, oats, regular and quick, not fortified, dry
  rice_basmati: [5, 115, 28, 25, 0.8, 1.09, 0, 0, 0, 0, 8], // FDC 169756 Rice, white, long-grain, regular, raw, unenriched
  rice_jasmine: [5, 115, 28, 25, 0.8, 1.09, 0, 0, 0, 0, 8], // FDC 169756 Rice, white, long-grain, regular, raw, unenriched
  rice_baldo: [1, 86, 9, 35, 0.8, 1.16, 0, null, 0, 0, 9], // FDC 169760 Rice, white, medium-grain, raw, unenriched
  rye_bread: [603, 166, 73, 40, null, 1.14, 0.4, 0, 0, 0, null], // FDC 172684 Bread, rye
  ww_bread: [455, 254, 161, 75, 2.47, 1.77, 0, 0, 0, 0, 42], // FDC 172688 Bread, whole-wheat, commercially prepared
  banana: [1, 358, 5, 27, 0.26, 0.15, 8.7, 3, 0, 0, 20], // FDC 173944 Bananas, raw
  pineapple: [1, 109, 13, 12, 0.29, 0.12, 47.8, 3, 0, 0, 18], // FDC 169124 Pineapple, raw, all varieties
  apple_green: [1, 120, 5, 5, 0.15, 0.04, null, 5, null, null, null], // FDC 168203 Apples, raw, granny smith, with skin
  apple_red: [1, 104, 6, 5, 0.11, 0.04, null, 3, null, null, null], // FDC 168201 Apples, raw, red delicious, with skin
  blueberry: [1, 77, 6, 6, 0.28, 0.16, 9.7, 3, 0, 0, 6], // FDC 171711 Blueberries, raw
  raspberry: [1, 151, 25, 22, 0.69, 0.42, 26.2, 2, 0, 0, 21], // FDC 167755 Raspberries, raw
  blackberry: [1, 162, 29, 20, 0.62, 0.53, 21, 11, 0, 0, 25], // FDC 173946 Blackberries, raw
  honey: [4, 52, 6, 2, 0.42, 0.22, 0.5, 0, 0, 0, 2], // FDC 169640 Honey
  olive_oil: [2, 1, 1, 0, 0.56, 0, 0, 0, 0, 0, 0], // FDC 171413 Oil, olive, salad or cooking
  coconut_oil: [0, 0, 1, 0, 0.05, 0.02, 0, 0, 0, 0, 0], // FDC 171412 Oil, coconut
  avocado: [7, 485, 12, 29, 0.55, 0.64, 10, 7, 0, 0, 81], // FDC 171705 Avocados, raw, all commercial varieties
  peanut_butter: [17, 558, 49, 168, 1.74, 2.51, 0, 0, 0, 0, 87], // FDC 172470 Peanut butter, smooth style, without salt
  almond_butter: [7, 748, 347, 279, 3.49, 3.29, 0, 0, 0, 0, 53], // FDC 168588 Nuts, almond butter, plain, without salt added
  turkey_breast: [74, 267, 9, 27, 0.76, 1.16, 0, 5, 0.2, 1.35, null], // FDC 174515 Turkey, retail parts, breast, meat only, raw
  sea_bass: [68, 256, 10, 41, 0.29, 0.4, 0, 46, 5.6, 0.3, 5], // FDC 175142 Fish, sea bass, mixed species, raw
  shrimp: [119, 264, 64, 35, 0.52, 1.34, null, null, null, null, null], // FDC 175179 Crustaceans, shrimp, raw
  tuna_can: [219, 176, 18, 22.7, 1.67, 0.66, null, null, 1.2, 2.57, null], // FDC 334194 Fish, tuna, light, canned in water, drained solids
  rice_brown: [5, 250, 9, 116, 1.29, 2.13, 0, 0, 0, 0, 23], // FDC 169703 Rice, brown, long-grain, raw
  rice_black: [0, 256, 14, 113, 1.12, 1.72, null, null, null, null, null], // FDC 2710825 Rice, black, unenriched, raw
  rice_cake: [26, 290, 11, 131, 1.49, 3, 0, 0, 0, 0, 21], // FDC 170250 Snacks, rice cakes, brown rice, plain, unsalted
  rice_flour: [0, 76, 10, 35, 0.35, 0.8, 0, 0, 0, 0, 4], // FDC 169714 Rice flour, white, unenriched
  corn_flakes: [703, 128, 4, 29, null, 0.6, 0, null, null, null, null], // FDC 2708453 Cereal, corn flakes, plain
  pasta: [6, 223, 21, 53, 1.3, 1.41, 0, 0, 0, 0, 18], // FDC 168927 Pasta, dry, unenriched
  pasta_ww: [6, 434, 29, 128, 3.62, 2.97, null, null, 0, 0, 69], // FDC 169738 Pasta, whole-wheat, dry
  bulgur: [17, 410, 35, 164, 2.46, 1.93, 0, 0, 0, 0, 27], // FDC 170688 Bulgur, dry
  quinoa: [5, 563, 47, 197, 4.57, 3.1, null, 1, 0, 0, 184], // FDC 168874 Quinoa, uncooked
  chickpeas: [24, 718, 57, 79, 4.31, 2.76, 4, 3, 0, 0, 557], // FDC 173756 Chickpeas, mature seeds, raw
  lentils: [6, 677, 35, 47, 6.51, 3.27, 4.5, 2, 0, 0, 479], // FDC 172420 Lentils, raw
  pomegranate: [3, 236, 10, 12, 0.3, 0.35, 10.2, 0, 0, 0, 38], // FDC 169134 Pomegranates, raw
  grapefruit: [0, 135, 22, 9, 0.08, 0.07, 31.2, 58, 0, 0, 13], // FDC 174673 Grapefruit, raw, pink and red, all areas
  orange: [0, 181, 40, 10, 0.1, 0.07, 53.2, 11, 0, 0, 30], // FDC 169097 Oranges, raw, all commercial varieties
  mandarin: [2, 166, 37, 12, 0.15, 0.07, 26.7, 34, 0, 0, 16], // FDC 169105 Tangerines, (mandarin oranges), raw
  strawberry: [1, 153, 16, 13, 0.41, 0.14, 58.8, 1, 0, 0, 24], // FDC 167762 Strawberries, raw
  kiwi: [3, 312, 34, 17, 0.31, 0.14, 92.7, 4, 0, 0, 25], // FDC 168153 Kiwifruit, green, raw
  pear: [1, 116, 9, 7, 0.18, 0.1, 4.3, 1, 0, 0, 7], // FDC 169118 Pears, raw
  watermelon: [1, 112, 7, 10, 0.24, 0.1, 8.1, 28, 0, 0, 3], // FDC 167765 Watermelon, raw
  grapes: [2, 191, 10, 7, 0.36, 0.07, 3.2, 3, 0, 0, 2], // FDC 174683 Grapes, red or green, raw
  cherries: [0, 222, 13, 11, 0.36, 0.07, 7, 3, 0, 0, 4], // FDC 171719 Cherries, sweet, raw
  dates: [1, 696, 64, 54, 0.9, 0.44, 0, 7, 0, null, 15], // FDC 168191 Dates, medjool
  almond_raw: [1, 733, 269, 270, 3.71, 3.12, 0, 0, 0, 0, 44], // FDC 170567 Nuts, almonds
  hazelnut_raw: [0, 680, 114, 163, 4.7, 2.45, 6.3, 1, 0, 0, 113], // FDC 170581 Nuts, hazelnuts or filberts
  cashew_raw: [12, 660, 37, 292, 6.68, 5.78, 0.5, 0, 0, 0, 25], // FDC 170162 Nuts, cashew nuts, raw
  peanut_raw: [18, 705, 92, 168, 4.58, 3.27, 0, 0, 0, 0, 240], // FDC 172430 Peanuts, all types, raw
  pistachio_raw: [1, 1020, 105, 121, 3.92, 2.2, 5.6, 26, 0, 0, 51], // FDC 170184 Nuts, pistachio nuts, raw
  walnut: [2, 441, 98, 158, 2.91, 3.09, 1.3, 1, 0, 0, 98], // FDC 170187 Nuts, walnuts, english
  artichoke: [94, 370, 44, 60, 1.28, 0.49, 11.7, 1, 0, 0, 68], // FDC 169205 Artichokes, (globe or french), raw
  asparagus: [2, 202, 24, 14, 2.14, 0.54, 5.6, 38, 0, 0, 52], // FDC 168389 Asparagus, raw
  broccoli: [33, 316, 47, 21, 0.73, 0.41, 89.2, 31, 0, 0, 63], // FDC 170379 Broccoli, raw
  cauliflower: [30, 299, 22, 15, 0.42, 0.27, 48.2, 0, 0, 0, 57], // FDC 169986 Cauliflower, raw
  zucchini: [8, 261, 16, 18, 0.37, 0.32, 17.9, 10, 0, 0, 24], // FDC 169291 Squash, summer, zucchini, includes skin, raw
  pumpkin: [1, 340, 21, 12, 0.8, 0.32, 9, 426, 0, 0, 16], // FDC 168448 Pumpkin, raw
  spinach: [79, 558, 99, 79, 2.71, 0.53, 28.1, 469, 0, 0, 194], // FDC 168462 Spinach, raw
  green_beans: [6, 211, 37, 25, 1.03, 0.24, 12.2, 35, 0, 0, 33], // FDC 169961 Beans, snap, green, raw
  brussels: [25, 389, 42, 23, 1.4, 0.42, 85, 38, 0, 0, 61], // FDC 170383 Brussels sprouts, raw
  cabbage: [18, 170, 40, 12, 0.47, 0.18, 36.6, 5, 0, 0, 43], // FDC 169975 Cabbage, raw
  mushroom: [5, 318, 3, 9, 0.5, 0.52, 2.1, 0, 0.2, 0.04, 17], // FDC 169251 Mushrooms, white, raw
  celery: [80, 260, 40, 11, 0.2, 0.13, 3.1, 22, 0, 0, 36], // FDC 169988 Celery, raw
  leek: [20, 180, 59, 28, 2.1, 0.12, 12, 83, 0, 0, 64], // FDC 169246 Leeks, (bulb and lower leaf-portion), raw
  tomato: [5, 237, 10, 11, 0.27, 0.17, 13.7, 42, 0, 0, 15], // FDC 170457 Tomatoes, red, ripe, raw, year round average
  carrot: [69, 320, 33, 12, 0.3, 0.24, 5.9, 835, 0, 0, 19], // FDC 170393 Carrots, raw
  eggplant: [2, 229, 9, 14, 0.23, 0.16, 2.2, 1, 0, 0, 22], // FDC 169228 Eggplant, raw
  onion: [4, 146, 23, 10, 0.21, 0.17, 7.4, 0, 0, 0, 19], // FDC 170000 Onions, raw
  watercress: [41, 330, 120, 21, 0.2, 0.11, 43, 160, 0, 0, 9], // FDC 170068 Watercress, raw
  arugula: [27, 369, 160, 47, 1.46, 0.47, 15, 119, 0, 0, 97], // FDC 169387 Arugula, raw
  parsley: [56, 554, 138, 50, 6.2, 1.07, 133, 421, 0, 0, 152], // FDC 170416 Parsley, fresh
  dill: [61, 738, 208, 55, 6.59, 0.91, 85, 386, 0, 0, 150], // FDC 172233 Dill weed, fresh
  lettuce: [8, 247, 33, 14, 0.97, 0.23, 4, 436, 0, 0, 136], // FDC 169247 Lettuce, cos or romaine, raw
  cucumber: [2, 147, 16, 13, 0.28, 0.2, 2.8, 5, 0, 0, 7], // FDC 168409 Cucumber, with peel, raw
  green_pepper: [3, 175, 10, 10, 0.34, 0.13, 80.4, 18, 0, 0, 10], // FDC 170427 Peppers, sweet, green, raw
  bell_green: [3, 175, 10, 10, 0.34, 0.13, 80.4, 18, 0, 0, 10], // FDC 170427 Peppers, sweet, green, raw
  bell_red: [4, 211, 7, 12, 0.43, 0.25, 128, 157, 0, 0, 46], // FDC 170108 Peppers, sweet, red, raw
  red_pepper: [4, 211, 7, 12, 0.43, 0.25, 128, 157, 0, 0, 46], // FDC 170108 Peppers, sweet, red, raw
  lemon: [1, 103, 6, 6, 0.08, 0.05, 38.7, 0, 0, 0, 20], // FDC 167747 Lemon juice, raw
};
// Kaynak notu: tavuk göğsünün makrosu USDA Foundation 2646170'ten, mikro değerleri (Foundation kaydında vitamin olmadığından) SR Legacy 171077'den;
// makarna mikroları zenginleştirilmemiş kuru makarnadan (168927); mısır gevreği ve çavdar ekmeğinde ABD zenginleştirmesinden gelen demir / folat / vitaminler alınmadı.

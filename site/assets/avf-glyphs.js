/* AlpveFit — kalem görselleri: her besin, supplement, vitamin, mineral ve farmakolojik madde için ayrı simge.
   Çizimler statik SVG'dir (kullanıcı verisi içermez). AVF.glyph(tür, anahtar, kod) → <span class="gly"> */
(function () {
  "use strict";
  var AVF = window.AVF;
  var NS = "http://www.w3.org/2000/svg";
  // 24×24, çizgi tabanlı; "f:" ile başlayan parça dolgu (renk tonu) olarak çizilir.
  var EGG = "M12 3c3.6 0 6.2 5.4 6.2 9.8A6.2 6.2 0 015.8 12.8C5.8 8.4 8.4 3 12 3z";
  var FISH = "M3 12c3-4.5 8-6 12.5-3.2L20 6v12l-4.5-2.8C11 18 6 16.5 3 12zM8 11.2v.01";
  var BOWL = "M3.5 11h17a8.5 8.5 0 01-17 0zM8 20.5h8";
  var D = {
    egg_white: [EGG], egg_whole: [EGG, "f:M12 15.2a3 3 0 100-6 3 3 0 000 6z"],
    chicken_breast: ["M14.5 3.5c3.4 0 6 2.6 6 5.8 0 3.6-3.4 6.2-7.4 6.2-.7 0-1.4-.1-2-.3L8 18.3a1.9 1.9 0 11-2.6-1.4 1.9 1.9 0 11-1.3-2.6l3-3a6 6 0 01-.2-1.6c0-3.6 3.6-6.2 7.6-6.2z"],
    beef: ["M5 7.5C7 4.5 12 3.5 16 5s5 5.5 3.5 9-6 6-10 5.5S3 15.5 3.5 12 4 8.5 5 7.5z", "M9 10.5a2.2 2.2 0 104.4 0 2.2 2.2 0 00-4.4 0z"],
    fish: [FISH], salmon: [FISH, "M11 9.5l1.2 5M13.6 9l1 4.6"],
    yogurt: ["M5 8h14l-1.6 11.2a2 2 0 01-2 1.8H8.6a2 2 0 01-2-1.8z", "M4 8h16M8 8c0-2.2 1.8-4 4-4s4 1.8 4 4"],
    lor: [BOWL, "M8 10.5c0-1.2 1-2 2-2s2 .8 2 2M12 10.5c0-1.4 1.1-2.4 2.4-2.4s2.1 1 2.1 2.4"],
    sweet_potato: ["M4 14c-1-3.5 2-8 6.5-9.5S19.5 4 20.5 7.5s-2 8.5-6.5 10.5S5 17.5 4 14z", "M3 16l-1 1M21 6.5l1-1"],
    potato: ["M5.5 8.5C7.5 4.5 14 3.5 17.5 6s3.5 9-.5 11.5-10 2.5-11.5-.5-1.5-5.5 0-8.5z", "M9 9.5v.01M14 8.5v.01M12.5 14v.01M16 12.5v.01"],
    oats: [BOWL, "M7.5 9.5l1-2M10.5 9.5l.5-2.6M13.5 9.5l-.2-2.6M16.5 9.5l-.8-2.2"],
    rice: [BOWL, "M8 9c.5-1 1.5-1 2 0M11 8.5c.5-1 1.5-1 2 0M14 9c.5-1 1.5-1 2 0", "M17 3l-5 6M20 4.5l-6 5"],
    bread: ["M4.5 10.5A3.5 3.5 0 017 4.5h10a3.5 3.5 0 012.5 6V19a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 19z", "M9 9l1.5 1.5M12.5 8.5L14 10"],
    banana: ["M4 6c0 7.5 5.5 13 13 13 1.8 0 3-.6 3.6-1.4-1-.4-2-.4-3.6-.6C11 16.4 7 12.5 6.4 5.8 6 4.6 4 4.6 4 6z", "M4.6 4.5L4 3"],
    pineapple: ["M12 9.5c3 0 5 2.6 5 6s-2 5.5-5 5.5-5-2-5-5.5 2-6 5-6z", "M12 9.5V3M12 6l-3-2.5M12 6l3-2.5M9 13l6 4M15 13l-6 4"],
    apple: ["f:M12 7.5c-1.6-1.2-4.5-1.3-6 .8-1.8 2.6-.6 7.6 1.6 10.4 1.2 1.6 2.6 2.4 4.4 1.4 1.8 1 3.2.2 4.4-1.4 2.2-2.8 3.4-7.8 1.6-10.4-1.5-2.1-4.4-2-6-.8z", "M12 7.5V4M12 5.5c1.2-1.6 2.6-2 4-2"],
    berries: ["M8 14.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM16 14.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM12 20.5a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z", "M8 8V6M16 8V6M12 14v-1.6"],
    raspberry: ["M12 7.5c3.6 0 6 3.4 6 7s-2.6 6-6 6-6-2.4-6-6 2.4-7 6-7z", "M9.5 11v.01M12 10v.01M14.5 11v.01M10.5 14v.01M13.5 14v.01M12 17v.01M12 7.5L10 4M12 7.5l2-3.5"],
    honey: ["M7 8h10v10.5a2.5 2.5 0 01-2.5 2.5h-5A2.5 2.5 0 017 18.5z", "M6 8h12M9 5h6v3M10 13.5l2-1.2 2 1.2v2.3l-2 1.2-2-1.2z"],
    oil: ["M10 3h4v3.5l1.6 2.2a5 5 0 011 3V19a2 2 0 01-2 2H9.4a2 2 0 01-2-2v-7.3a5 5 0 011-3L10 6.5z", "f:M7.4 14h9.2v5a2 2 0 01-2 2H9.4a2 2 0 01-2-2z"],
    coconut: ["M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z", "f:M12 8a4.5 4.5 0 100 9 4.5 4.5 0 000-9z", "M10 6v.01M14 6v.01M12 5v.01"],
    avocado: ["M12 3c3 0 5.5 5 5.5 9.5A5.5 5.5 0 0112 21a5.5 5.5 0 01-5.5-8.5C6.5 8 9 3 12 3z", "f:M12 11a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6z"],
    // supplement / farmakoloji biçimleri
    tub: ["M5.5 8h13v11a2 2 0 01-2 2h-9a2 2 0 01-2-2z", "M5 5h14v3H5z", "f:M5.5 12h13v4h-13z"],
    capsule: ["M8.2 15.8a3.8 3.8 0 01-5.4-5.4l7.6-7.6a3.8 3.8 0 015.4 5.4z", "f:M8.2 15.8l4-4M12.2 11.8l-5.4-5.4", "M13.5 13.5l7.6 7.6"],
    softgel: ["f:M12 3.5c4.2 0 7 3.8 7 8.5s-2.8 8.5-7 8.5-7-3.8-7-8.5 2.8-8.5 7-8.5z", "M10 8.5c-.8.6-1.3 1.6-1.4 2.7"],
    tablet: ["M12 4a8 8 0 100 16 8 8 0 000-16z", "M6.4 6.4l11.2 11.2"],
    bottle: ["M9 3h6v3l2 2.5V19a2 2 0 01-2 2H9a2 2 0 01-2-2V8.5L9 6z", "f:M7 13h10v6a2 2 0 01-2 2H9a2 2 0 01-2-2z"],
    leaf: ["M5 19c0-8 5-14 15-15-1 10-7 15-15 15z", "M5 19l7-7"],
    element: ["M4 4h16v16H4z"],
    vial: ["M8 3h8v3H8z", "M9 6h6v13a2 2 0 01-2 2h-2a2 2 0 01-2-2z", "f:M9 12h6v7a2 2 0 01-2 2h-2a2 2 0 01-2-2z"],
    lyo: ["M8 3h8v3H8z", "M9 6h6v13a2 2 0 01-2 2h-2a2 2 0 01-2-2z", "f:M9 17h6v2a2 2 0 01-2 2h-2a2 2 0 01-2-2z"],
    blister: ["M3.5 6.5h17v11h-17z", "M8 12a2 2 0 100-.01M16 12a2 2 0 100-.01M12 12a2 2 0 100-.01"],
    pill2: ["M9.5 20.5a6 6 0 01-6-6l7-7a6 6 0 018.5 8.5l-7 7a6 6 0 01-2.5-2.5z", "M7 10l7 7"],
    // v25: fıstık / badem ezmesi ve sebzeler (lif kaynağı)
    jar: ["M7 3.5h10v3.5H7z", "M6.5 7h11v12a2 2 0 01-2 2h-7a2 2 0 01-2-2z", "f:M6.5 11h11v5h-11z"],
    herb: ["M12 21V8", "M12 13c-3 0-5-2-5-5 3 0 5 2 5 5zM12 10c3 0 5-2 5-5-3 0-5 2-5 5zM12 17.5c3 0 5-2 5-5-3 0-5 2-5 5z"],
    broccoli: ["M7.2 12.5a3.2 3.2 0 011.6-6 3.6 3.6 0 016.4 0 3.2 3.2 0 011.6 6z", "M10 12.5l.6 8h2.8l.6-8M12 12.5v3"],
    cabbage: ["M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z", "M12 20.5c-2.6-2-3.8-5-3.8-8.5S9.4 6 12 3.5M12 20.5c2.6-2 3.8-5 3.8-8.5"],
    brussels: ["M8 15a4 4 0 100-8 4 4 0 000 8zM16 19.5a4 4 0 100-8 4 4 0 000 8z", "M8 7c-1.2 2.4-1.2 5.6 0 8M16 11.5c-1.2 2.4-1.2 5.6 0 8"],
    mushroom: ["M3.5 11.5a8.5 7 0 0117 0z", "M9.5 11.5v7a1.5 1.5 0 001.5 1.5h2a1.5 1.5 0 001.5-1.5v-7", "M8 8v.01M12 6.5v.01M16 8v.01"],
    cucumber: ["M5 16.5L16.5 5a3 3 0 014.2 4.2L9.2 20.7A3 3 0 015 16.5z", "M10.5 12.5v.01M13.5 9.5v.01M8.5 16v.01M16.5 7.5v.01"],
    zucchini: ["M4.5 19.5c-1.4-1.4-.4-3.8 1.8-6l7-7c2.5-2.5 5-3.4 6.4-2s.5 3.9-2 6.4l-7 7c-2.2 2.2-4.8 3-6.2 1.6z", "M19.8 4.2L21.5 2.5", "M8 15l3-3M11 16l2.5-2.5"],
    beans: ["M4 5c2 8 7 13 15 15l1.2-2C13.4 16.2 9.2 11 7.2 4z", "M8.5 9.5v.01M11 13v.01M14.2 16v.01"],
    lettuce: ["M12 21c-5 0-8-3.5-8-8 0-3 2-5 4-6 1-2.5 2.5-4 4-4s3 1.5 4 4c2 1 4 3 4 6 0 4.5-3 8-8 8z", "M12 21V9M12 14l-3-3M12 17l3-3"],
    artichoke: ["M12 3c3.5 2.5 6 6 6 9.5A6 6 0 0112 18a6 6 0 01-6-5.5C6 9 8.5 5.5 12 3z", "M12 18v3M8.5 9.5L12 12l3.5-2.5M7 13.5l5 3 5-3"],
    asparagus: ["M8 21V8.5M12 21V5.5M16 21V8.5", "M8 8.5L6.8 6.3 8 4.2l1.2 2.1zM12 5.5l-1.2-2 1.2-1.7 1.2 1.7zM16 8.5l-1.2-2.2L16 4.2l1.2 2.1z"],
    pepper: ["M8 7.5c-3 0-4.5 3-4 7s3 6.5 6 6.5c1 0 1.5-.4 2-1 .5.6 1 1 2 1 3 0 5.5-2.5 6-6.5s-1-7-4-7c-1.5 0-2.5.9-4 .9S9.5 7.5 8 7.5z", "M12 8.4V5.5c0-1.2.9-2.3 2.2-2.5"],
    celery: ["M7 21l1-13.5M12 21V6.5M17 21l-1-13.5", "M8 7.5C6 6.6 5 4.6 6 3.4c2 0 3 2 2 4.1zM12 6.5c-1-1.5-1-3.6 0-4.2 1 .6 1 2.7 0 4.2zM16 7.5c2-.9 3-2.9 2-4.1-2 0-3 2-2 4.1z"],
    leek: ["M10 21V11h4v10zM10 21h4", "M10 11L6 3M12 11V3M14 11l4-8", "f:M10 16h4v5h-4z"],
    // v36: yeni besinler
    shrimp: ["M17 5c-4.5 0-9.5 2.5-10.6 7-.9 3.8 1.6 7 5.4 7.5 1.4.2 2.4-.6 2.2-1.6", "M12 19.5l-2.2 1.6M12 19.5l.6 2", "M17 5l3-2M17 5l3.2.8", "M10.2 8.8l1.8 2.2M8.2 12.4l2.6.8M8.6 16.2l2.6-.7"],
    can: ["M6 6.5c0-1.4 2.7-2.5 6-2.5s6 1.1 6 2.5v11c0 1.4-2.7 2.5-6 2.5s-6-1.1-6-2.5z", "M6 6.5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5", "f:M6 11.5h12v4H6z"],
    ricecake: ["M4 9.5c0-2 3.6-3.5 8-3.5s8 1.5 8 3.5v5c0 2-3.6 3.5-8 3.5S4 16.5 4 14.5z", "M4 9.5c0 2 3.6 3.5 8 3.5s8-1.5 8-3.5", "M8.5 9.3v.01M12 8.4v.01M15.5 9.3v.01M10.3 10.6v.01M13.8 10.6v.01"],
    flakes: [BOWL, "M6.8 9l2.4-1.8 1.4 1.8zM11.2 8.4l2.6-1.2.8 1.8zM15.6 9l2-1.4.8 1.4z"],
    pasta: ["M3.5 13.5l7-7 3 3-7 7z", "M10.5 19.5l7-7 3 3-7 7z", "M5.5 13.8l4.3-4.3M12.5 19.8l4.3-4.3"],
    grain: [BOWL, "M7.5 9v.01M9.5 8v.01M11.5 9v.01M13.5 8v.01M15.5 9v.01M17 8.2v.01M10.5 6.8v.01M14.5 6.8v.01"],
    chickpea: ["M8 5.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM16 6.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM11.5 12.5a3.5 3.5 0 110 7 3.5 3.5 0 010-7z", "M9.6 6.4l-.9 1M17.6 7.4l-.9 1M13.1 13.4l-.9 1"],
    lentil: ["M4 9.5c0-1.4 1.6-2.5 3.5-2.5S11 8.1 11 9.5 9.4 12 7.5 12 4 10.9 4 9.5zM13 8.5c0-1.4 1.6-2.5 3.5-2.5S20 7.1 20 8.5 18.4 11 16.5 11 13 9.9 13 8.5zM8.5 15.5c0-1.4 1.6-2.5 3.5-2.5s3.5 1.1 3.5 2.5S13.9 18 12 18s-3.5-1.1-3.5-2.5z"],
    almond: ["M12 3c3.5 3 5.5 7 5.5 10.5S15 20.5 12 20.5 6.5 17 6.5 13.5 8.5 6 12 3z", "M12 6.5c-1.6 2.6-2 5.6-1.4 9"],
    hazelnut: ["M12 8.5a6 6 0 110 12 6 6 0 010-12z", "f:M6.4 12c0-3.6 2.5-6.5 5.6-6.5s5.6 2.9 5.6 6.5c-1.6-.9-3.5-1.4-5.6-1.4s-4 .5-5.6 1.4z", "M12 5.5V3"],
    cashew: ["M7.5 4.5c-3.4 3-3.6 9 .4 12.8 4 3.6 9.6 3.4 12.1-.6-2.1.5-4.8.1-7.2-1.8-2.5-2-3.6-5.6-2.6-8.7-.6-1.4-1.6-2-2.7-1.7z"],
    peanut: ["M12 3.5c2.5 0 4 1.9 4 4 0 1.2-.6 2-.6 3.2s.6 1.8.6 3.3c0 2.5-1.8 4.5-4 4.5s-4-2-4-4.5c0-1.5.6-2.1.6-3.3S8 8.7 8 7.5c0-2.1 1.5-4 4-4z", "M10.8 7v.01M13.2 8.6v.01M10.8 13.4v.01M13.2 15v.01"],
    pistachio: ["M4.5 15c0-5.2 3.3-9.5 7.5-9.5s7.5 4.3 7.5 9.5c-2.1-1.4-4.7-2.1-7.5-2.1s-5.4.7-7.5 2.1z", "f:M8 13.4c.9-2.8 2.3-4.4 4-4.4s3.1 1.6 4 4.4c-1.3-.4-2.6-.6-4-.6s-2.7.2-4 .6z", "M4.5 15c2.1 3 4.7 4.5 7.5 4.5s5.4-1.5 7.5-4.5"],
    walnut: ["M12 3.5c4.5 0 8 3.8 8 8.5s-3.5 8.5-8 8.5-8-3.8-8-8.5 3.5-8.5 8-8.5z", "M12 3.5v17M8 7.5c1.2 1.2 1.2 2.8 0 4.2s-1.2 3 0 4.4M16 7.5c-1.2 1.2-1.2 2.8 0 4.2s1.2 3 0 4.4"],
    citrus: ["M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z", "f:M12 6a6 6 0 100 12 6 6 0 000-12z", "M12 6v12M6 12h12M7.8 7.8l8.4 8.4M16.2 7.8l-8.4 8.4"],
    pomegranate: ["M12 6.5c4.4 0 8 3.3 8 7.3S16.4 21 12 21s-8-3.2-8-7.2 3.6-7.3 8-7.3z", "M9.4 6.8L9 3.5l2 1.5 1-2 1 2 2-1.5-.4 3.3", "M9 12.5v.01M12 11.3v.01M15 12.5v.01M10.5 15.5v.01M13.5 15.5v.01M12 18.3v.01"],
    strawberry: ["M12 7c4 0 6.5 2 6.5 5 0 4.5-4 9-6.5 9S5.5 16.5 5.5 12c0-3 2.5-5 6.5-5z", "M12 7L9 4.3M12 7l3-2.7M12 7V3", "M9.5 11.5v.01M12 10.8v.01M14.5 11.5v.01M10.5 14.5v.01M13.5 14.5v.01M12 17.5v.01"],
    kiwi: ["M12 3.5a8.5 8.5 0 100 17 8.5 8.5 0 000-17z", "f:M12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z", "M12 6.5v.01M17.5 12v.01M12 17.5v.01M6.5 12v.01M15.9 8.1v.01M8.1 8.1v.01M15.9 15.9v.01M8.1 15.9v.01"],
    pear: ["M12 6c1.8 0 2.8 1.5 3 3.5.2 1.6 2.5 3 2.5 6.3A5.5 5.5 0 0112 21a5.5 5.5 0 01-5.5-5.2c0-3.3 2.3-4.7 2.5-6.3C9.2 7.5 10.2 6 12 6z", "M12 6V3.5M12 4.5c1-1 2.3-1.3 3.5-1"],
    watermelon: ["M3.5 8.5a8.5 8.5 0 0017 0z", "f:M5.8 8.5h12.4a6.2 6.2 0 01-12.4 0z", "M9 10.8v.01M12 12.6v.01M15 10.8v.01"],
    grapes: ["M9 5.5a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zM15 5.5a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zM12 9.8a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zM7.5 10a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zM16.5 10a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4zM12 14.4a2.2 2.2 0 110 4.4 2.2 2.2 0 010-4.4z", "M12 5.2V2.5l2-1"],
    cherry: ["M7.5 14a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM16.5 13a3.5 3.5 0 110 7 3.5 3.5 0 010-7z", "M7.5 14C8 9 11 5.2 15 3M16.5 13c-.4-4-.9-7.4-1.5-10"],
    date: ["M8 5c2.6-1.5 7-1 8.5 3.5S15.2 18 12 19.6 6 18 5.5 13.5 6 6.2 8 5z", "M8.4 8c1.9 3 2.4 7 1.9 10.4"],
    pumpkin: ["M12 7c-3-1.5-8 0-8 6s4 8 8 8 8-2 8-8-5-7.5-8-6z", "M12 7v14M8.6 8c-1.6 3-1.6 9 0 12.6M15.4 8c1.6 3 1.6 9 0 12.6", "M12 7c0-2 1-3.5 2.5-4.2"],
    tomato: ["M12 7a7 7 0 110 14 7 7 0 010-14z", "M8.8 6.8L12 8.3l3.2-1.5M12 8.3V4.5"],
    carrot: ["M16 8L4.5 19.5 7.7 9.6c1.7-2.2 5.3-3.1 8.3-1.6z", "M16 8l3-3M16 8l4.2-.6M16 8l.6-4.2", "M9 12.2l1.5 1M7.4 15.6l1.5 1"],
    eggplant: ["M15 6.5c2.5 1 3.5 4 2 6.5l-5 6.5c-2 2.5-6 2-7.2-.6-1-2.4.2-4.6 2.5-6l5-5.6c1-.9 1.7-1.2 2.7-.8z", "M15 6.5c.5-1.5 1.8-2.5 3.5-2.5M13.9 6.9l2.7 1.6"],
    onion: ["M12 5c4 3 7 6 7 9.5S16 21 12 21s-7-3-7-6.5S8 8 12 5z", "M12 5V2.5M12 21c-2-2-2.5-4.5-2.5-7S10.5 8 12 5M12 21c2-2 2.5-4.5 2.5-7S13.5 8 12 5"],
  };
  // tür/anahtar → [çizim, ton]
  var FOOD = {
    egg_white_m: ["egg_white", "y", "M"], egg_whole_m: ["egg_whole", "y", "M"], egg_white_l: ["egg_white", "y", "L"], egg_whole_l: ["egg_whole", "y", "L"],
    chicken_breast: ["chicken_breast", "o"], beef_lean: ["beef", "r", "%5"], beef_low: ["beef", "r", "%15"], salmon: ["salmon", "o"], tuna: ["fish", "b", "TON"], tilapia: ["fish", "s", "TIL"], whiting: ["fish", "s", "MEZ"],
    greek_yogurt: ["yogurt", "s"], lor: ["lor", "s"], sweet_potato: ["sweet_potato", "o"], potato: ["potato", "y"], oats: ["oats", "y"], rice_basmati: ["rice", "s", "BAS"], rice_jasmine: ["rice", "s", "YAS"], rice_baldo: ["rice", "s", "BAL"],
    rye_bread: ["bread", "o", "ÇAV"], ww_bread: ["bread", "o", "TAM"], banana: ["banana", "y"], pineapple: ["pineapple", "y"], apple_green: ["apple", "g"], apple_red: ["apple", "r"], blueberry: ["berries", "b"],
    raspberry: ["raspberry", "r"], blackberry: ["berries", "p"], honey: ["honey", "y"], olive_oil: ["oil", "g"], coconut_oil: ["coconut", "s"], avocado: ["avocado", "g"],
    peanut_butter: ["jar", "o", "FIS"], almond_butter: ["jar", "y", "BAD"],
    watercress: ["herb", "g", "TER"], arugula: ["herb", "g", "ROK"], parsley: ["herb", "g", "MAY"], dill: ["herb", "g", "DER"],
    artichoke: ["artichoke", "g"], asparagus: ["asparagus", "g"], broccoli: ["broccoli", "g"], cauliflower: ["broccoli", "s"], zucchini: ["zucchini", "g"],
    spinach: ["leaf", "g", "ISP"], lettuce: ["lettuce", "g"], cucumber: ["cucumber", "g"], green_beans: ["beans", "g"], brussels: ["brussels", "g"], cabbage: ["cabbage", "g"],
    mushroom: ["mushroom", "s"], green_pepper: ["pepper", "g"], celery: ["celery", "g"], leek: ["leek", "g"],
    turkey_breast: ["chicken_breast", "s", "HİN"], sea_bass: ["fish", "b", "LEV"], shrimp: ["shrimp", "o"], tuna_can: ["can", "b", "TON"],
    rice_brown: ["rice", "o", "ESM"], rice_black: ["rice", "p", "SİY"], rice_cake: ["ricecake", "y"], rice_flour: ["grain", "y", "UN"], corn_flakes: ["flakes", "y"], pasta: ["pasta", "y"], pasta_ww: ["pasta", "o", "TAM"],
    bulgur: ["grain", "o", "BUL"], quinoa: ["grain", "s", "KİN"], chickpeas: ["chickpea", "y"], lentils: ["lentil", "g"],
    pomegranate: ["pomegranate", "r"], grapefruit: ["citrus", "r", "GRY"], orange: ["citrus", "o", "POR"], mandarin: ["citrus", "o", "MAN"], strawberry: ["strawberry", "r"], kiwi: ["kiwi", "g"],
    pear: ["pear", "g"], watermelon: ["watermelon", "r"], grapes: ["grapes", "p"], cherries: ["cherry", "r"], dates: ["date", "o"],
    almond_raw: ["almond", "o"], hazelnut_raw: ["hazelnut", "o"], cashew_raw: ["cashew", "y"], peanut_raw: ["peanut", "y"], pistachio_raw: ["pistachio", "g"], walnut: ["walnut", "o"],
    pumpkin: ["pumpkin", "o"], tomato: ["tomato", "r"], carrot: ["carrot", "o"], eggplant: ["eggplant", "p"], onion: ["onion", "s"],
    bell_green: ["pepper", "g", "DLM"], bell_red: ["pepper", "r", "DLM"], red_pepper: ["pepper", "r", "KPY"], lemon: ["citrus", "y", "LİM"],
  };
  var CODE_EN = { UN: "FLR", "HİN": "TRK", LEV: "BAS", ESM: "BRN", "SİY": "BLK", BUL: "BLG", "KİN": "QNA", GRY: "GRF", POR: "ORG", MAN: "MND", DLM: "BEL", KPY: "RED", "LİM": "LMN", TON: "TUN", MEZ: "WHT", YAS: "JAS", "ÇAV": "RYE", TAM: "WW", FIS: "PNT", BAD: "ALM", TER: "CRS", ROK: "ARU", MAY: "PAR", DER: "DIL", ISP: "SPN" };   // kısa rozet kodları (İngilizce arayüz)
  var SHAPE_TONE = { tub: "s", capsule: "b", softgel: "y", tablet: "s", bottle: "b", leaf: "g", element: "p", vial: "o", lyo: "b", blister: "s" };
  function svg(parts) {
    var el = document.createElementNS(NS, "svg");
    el.setAttribute("viewBox", "0 0 24 24"); el.setAttribute("aria-hidden", "true"); el.setAttribute("class", "gly-s");
    parts.forEach(function (d) {
      var p = document.createElementNS(NS, "path"), fill = d.indexOf("f:") === 0;
      p.setAttribute("d", fill ? d.slice(2) : d);
      if (fill) p.setAttribute("class", "gf");
      el.appendChild(p);
    });
    return el;
  }
  /** kind: "food" | "supp" | "pharma"; key: besin anahtarı veya kalem adı; extra: { shape, code } */
  AVF.glyph = function (kind, key, opt) {
    opt = opt || {};
    var draw, tone, code;
    if (kind === "food") { var f = FOOD[key] || ["oats", "s"]; draw = f[0]; tone = f[1]; code = f[2]; if (code && AVF.lang === "en") code = CODE_EN[code] || code; }
    else { draw = opt.shape || "tablet"; tone = SHAPE_TONE[draw] || "s"; code = opt.code; }
    var span = document.createElement("span");
    span.className = "gly t-" + tone + (draw === "element" ? " el" : "");
    span.setAttribute("aria-hidden", "true");
    span.appendChild(svg(D[draw] || D.tablet));
    if (code) { var b = document.createElement("b"); b.className = "gly-c" + (code.length > 3 ? " sm" : ""); b.setAttribute("data-notr", ""); b.textContent = code; span.appendChild(b); }
    return span;
  };
  AVF.suppGlyph = function (cat, name) { var g = (cat.suppGlyph || {})[name] || ["tablet", ""]; return AVF.glyph("supp", name, { shape: g[0], code: g[1] }); };
  AVF.pharmaGlyph = function (cat, group, name) {
    var info = (cat.pharmaInfo || {})[name] || [""], shape = group === "inj" ? "vial" : group === "peptide" ? "lyo" : group === "protect" ? "blister" : "tablet";
    return AVF.glyph("pharma", name, { shape: shape, code: info[0] });
  };
})();

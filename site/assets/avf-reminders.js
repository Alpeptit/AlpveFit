/* AlpveFit — Saat Hatırlatmaları (panel, v33): üye öğün ve supplement saatlerini seçer; zamanı gelince telefonuna / bilgisayarına
   bildirim gelir (cihaz bildirimi açıksa). Öğünler güncel beslenme planından, zamanlar güncel supplement planından gelir.
   Saatler Türkiye saatidir. Bildirim listesine yazılmaz. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h;
  function T(s) { return AVF.t ? AVF.t(s) : s; }
  var MEAL_DEF = ["08:00", "11:00", "14:00", "17:00", "20:00", "22:00", "23:00", "23:30"];
  var SUPP_DEF = { morning: "08:00", m2: "11:00", m3: "14:00", m4: "17:00", m5: "20:00", m6: "22:00", m7: "23:00", last: "23:30", noon: "13:00", evening: "19:00", pre: "17:00", intra: "18:00", post: "19:00", meal: "13:00", night: "23:00" };

  function candidates(nut, sup, cat) {
    var out = [];
    var p = nut && nut[0] && nut[0].data, day = p ? (p.days && p.days[0]) || p : null;
    var ms = (day && day.meals || []).slice(0, 8);   // v29: ilk öğün Sabah Kahvaltısı, son öğün Son Öğün (sabit), aradakiler sırayla
    ms.forEach(function (m, i) { out.push({ slot: "meal:" + i, label: m.title || (i === 0 ? "Sabah Kahvaltısı" : i === ms.length - 1 && ms.length > 1 ? "Son Öğün" : (i + 1) + ". Öğün"), icon: "utensils", def: MEAL_DEF[i] }); });
    var s = sup && sup[0] && sup[0].data, used = {};
    (s && s.items || []).forEach(function (it) { (it.when || []).forEach(function (w) { used[w] = true; }); });
    (cat && cat.suppWhen || []).forEach(function (w) { if (used[w[0]]) out.push({ slot: "supp:" + w[0], label: w[1] + " " + T("supplementleri"), icon: "pill", def: SUPP_DEF[w[0]] || "09:00" }); });
    return out;
  }

  AVF.reminderView = function (el) {
    function load() {
      AVF.mount(el, h("h2", { class: "ptitle", text: "Saat Hatırlatmaları" }), AVF.skeleton(2));
      Promise.all([AVF.api("GET", "/plan-reminders"), AVF.api("GET", "/plans?kind=nutrition").catch(function () { return []; }), AVF.api("GET", "/plans?kind=supplement").catch(function () { return []; }),
        AVF.planCatalog ? AVF.planCatalog(false).catch(function () { return null; }) : null, AVF.push ? AVF.push.state() : "unsupported"]).then(function (x) {
        var cfg = x[0], saved = {}; (cfg.times || []).forEach(function (t) { saved[t.slot] = t; });
        var cands = candidates(x[1], x[2], x[3]);
        Object.keys(saved).forEach(function (k) { if (!cands.some(function (c) { return c.slot === k; })) cands.push({ slot: k, label: saved[k].label, icon: k.indexOf("supp:") === 0 ? "pill" : "utensils", def: saved[k].time, stale: true }); });
        var rows = cands.map(function (c) {
          var on = h("input", { type: "checkbox", class: "rm-on", "aria-label": c.label }); on.checked = !!saved[c.slot];
          var tm = h("input", { type: "time", class: "inp rm-t", value: saved[c.slot] ? saved[c.slot].time : c.def, step: "300", "aria-label": T("Saat") + " — " + c.label });
          tm.disabled = !on.checked; on.addEventListener("change", function () { tm.disabled = !on.checked; });
          return { c: c, on: on, tm: tm, el: h("li", { class: "rm-row" + (c.stale ? " stale" : "") }, h("label", { class: "rm-l" }, on, h("span", { class: "tile sm" }, AVF.icon(c.icon)),
            h("span", null, h("b", { "data-notr": "", text: T(c.label) }), c.stale ? h("small", { text: "Güncel planınızda artık yok" }) : null)), tm) };
        });
        var master = h("input", { type: "checkbox", id: "rm-master" }); master.checked = !!cfg.enabled;
        var msg = h("div", { "aria-live": "polite" }), save = h("button", { type: "button", class: "btn" }, AVF.icon("check", "bico"), h("span", { text: "Kaydet" }));
        var devBox = h("div");
        function paintDev(st) {
          var on = st === "on";
          AVF.mount(devBox, h("div", { class: "note" + (on ? "" : " warn") }, AVF.icon(on ? "bell" : "alert", "bico"),
            h("span", { text: on ? (cfg.devices > 1 ? "Bu cihazda bildirimler açık. Hatırlatmalar bildirim açık olan tüm cihazlarınıza gelir." : "Bu cihazda bildirimler açık; hatırlatmalar buraya gelir.")
              : st === "install" ? "iPhone / iPad'de bildirim için önce AlpveFit'i ana ekrana ekleyin, sonra uygulamadan açın."
              : st === "denied" ? "Bildirim izni kapalı. Tarayıcı / telefon ayarlarından AlpveFit için bildirimlere izin verin."
              : st === "unsupported" ? (cfg.devices ? "Bu tarayıcı bildirim desteklemiyor; hatırlatmalar bildirim açık olan diğer cihazlarınıza gelir." : "Bu tarayıcı bildirim desteklemiyor.")
              : cfg.devices ? "Bu cihazda bildirim kapalı; hatırlatmalar bildirim açık olan diğer cihazlarınıza gelir." : "Hiçbir cihazınızda bildirim açık değil; açmadan hatırlatma gelmez." }),
            st === "off" ? h("button", { type: "button", class: "btn sm", onclick: function (ev) {
              var b = ev.currentTarget; b.disabled = true;
              AVF.push.enable().then(function () { cfg.devices = Math.max(1, cfg.devices); return AVF.push.state(); }).then(paintDev, function (er) { b.disabled = false; AVF.toast(AVF.errText(er), "err"); });
            } }, AVF.icon("bell", "bico"), h("span", { text: "Bu cihazda bildirimleri aç" })) : null));
        }
        paintDev(x[4]);
        save.addEventListener("click", function () {
          var times = rows.filter(function (r) { return r.on.checked; }).map(function (r) { return { slot: r.c.slot, label: r.c.label, time: r.tm.value }; });
          if (times.some(function (t) { return !/^\d{2}:\d{2}$/.test(t.time); })) return AVF.mount(msg, h("div", { class: "note err", role: "alert", text: T("Seçtiğiniz her hatırlatma için bir saat girin.") }));
          save.disabled = true;
          AVF.api("PUT", "/plan-reminders", { enabled: master.checked, times: times }).then(function (r) {
            save.disabled = false; master.checked = r.enabled;
            AVF.mount(msg, h("div", { class: "note", role: "status", text: r.enabled ? T("Kaydedildi. Hatırlatmalar seçtiğiniz saatlerde gelecek.") : T("Kaydedildi. Hatırlatmalar kapalı.") }));
          }, function (er) { save.disabled = false; AVF.mount(msg, h("div", { class: "note err", role: "alert", text: AVF.errText(er) })); });
        });
        AVF.mount(el, h("h2", { class: "ptitle", text: "Saat Hatırlatmaları" }),
          h("p", { class: "hint", text: "Öğün ve supplement saatlerinizi seçin; zamanı gelince telefonunuza ya da bilgisayarınıza bildirim gelir. Saatler Türkiye saatidir. Bu hatırlatmalar bildirim listenize eklenmez." }),
          devBox,
          h("section", { class: "card rm-card" },
            h("label", { class: "fs-tg rm-master" }, h("span", null, h("b", { text: "Hatırlatmalar açık" }), h("small", { class: "hint", text: "Kapatırsanız seçtiğiniz saatler saklanır, bildirim gönderilmez." })), h("span", { class: "sw" }, master, h("i"))),
            rows.length ? h("ul", { class: "rm-list" }, rows.map(function (r) { return r.el; }))
              : AVF.state("clock", "Hatırlatılacak öğün ya da supplement yok", "Koçunuz beslenme veya supplement planınızı yayınladığında öğünleriniz burada listelenir."),
            msg, h("div", { class: "row" }, save)));
      }, function (e) {
        var c = e && e.data && e.data.code;
        AVF.mount(el, h("h2", { class: "ptitle", text: "Saat Hatırlatmaları" }), c === "no_access"
          ? AVF.state("lock", "Bu bölüm hesabınız için etkin değil", "Beslenme ya da supplement planınız tanımlandığında saat hatırlatmaları açılır.")
          : AVF.state("alert", "Hatırlatmalar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: load }, "Tekrar dene")));
      });
    }
    load();
  };
})();

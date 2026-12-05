/* AlpveFit — site kabuğu, yönlendirme, ana sayfa ve üye paneli.
   Panel düzeni Alpeptit "Kullanıcı Paneli" ile aynıdır (koyu üst çubuk + kahraman bandı + sol menü/kullanıcı kartı + akordeyon kartlar;
   mobilde yatay kaydırmalı sekme menüsü). İçerik AlpveFit hizmetlerine uyarlanmıştır: yalnız kullanıcının KENDİ, YAYINLANMIŞ planları. */
(function () {
  "use strict";
  var AVF = window.AVF, h = AVF.h;
  var view, tools, drawer, nav, unread = 0, kinds = null, kindsAt = 0;

  function link(href, children, attrs) {
    attrs = attrs || {}; attrs.href = href; attrs["data-link"] = "";
    return h("a", attrs, children);
  }
  // Aynı bölüm içindeki sekme geçişleri (üye paneli sekmeleri; forum listeleri, kategoriler, kaydedilenler…) sayfayı başa atmaz:
  // kaydırma yeri korunur, yalnız yeni içerik görünür alanın üstünde kaldıysa içeriğin başına gelinir. Konu sayfası ve yeni konu ise başta açılır.
  function area(p) {
    p = String(p || "").split("?")[0];
    if (p.indexOf("/panel") === 0) return "panel";
    if (p.indexOf("/forum") === 0 && !/^\/forum\/(konu|yeni)(\/|$)/.test(p)) return "forum";
    return null;
  }
  // v25: sayfa geçişleri — site yeni sürüme güncellendiyse sonraki geçiş tam sayfa yüklemesiyle yapılır (eski kodla yeni sunucu
  // uyuşmazlığı "yenileyince düzeliyor" sorununa yol açıyordu). Denetim en çok 5 dakikada bir, arka planda yapılır.
  var BUILD = (function () { var el = document.querySelector('script[src*="/assets/avf-app.js"]'), m = el && /[?&]v=(\w+)/.exec(el.getAttribute("src") || ""); return m ? m[1] : null; })();
  var stale = false, buildAt = Date.now();
  function checkBuild() {
    if (!BUILD || stale || Date.now() - buildAt < 5 * 60000) return;
    buildAt = Date.now();
    fetch("/", { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (t) {
      var m = /\/assets\/avf-app\.js\?v=(\w+)/.exec(t || ""); if (m && m[1] !== BUILD) stale = true;
    }, function () {});
  }
  AVF._checkBuild = function () { buildAt = 0; checkBuild(); };
  function go(path, replace) {
    if (/^\/uzman(\/|$)/.test(path)) { location.assign(path); return; }   // uzman paneli ayrı sayfadır
    if (stale) { if (replace) location.replace(path); else location.assign(path); return; }
    checkBuild();
    var from = location.pathname, y = window.pageYOffset || 0;
    if (location.pathname === path) { route(); return; }
    history[replace ? "replaceState" : "pushState"]({ i: replace ? idx() : idx() + 1 }, "", path); route();
    // Sayfa geçişinde yumuşak kaydırma kullanılmaz (mobilde dokunuşla çakışıp yenileme hareketini tetikleyebiliyordu).
    var de = document.documentElement, a = area(from), keep = a && a === area(path);
    de.style.scrollBehavior = "auto"; window.scrollTo(0, keep ? y : 0); de.style.scrollBehavior = "";
    if (keep) requestAnimationFrame(function () {
      var c = document.querySelector(".pcontent, .fo-main"), top = document.querySelector(".top");
      if (!c) return;
      var off = (top ? top.getBoundingClientRect().height : 0) + 12, r = c.getBoundingClientRect();
      if (r.top < off) { de.style.scrollBehavior = "auto"; window.scrollTo(0, Math.max(0, (window.pageYOffset || 0) + r.top - off)); de.style.scrollBehavior = ""; }
    });
  }
  AVF.go = go;

  // ---------- kabuk ----------
  function langSwitch() {
    // TR | EN yan yana; seçili dilin altında kayan bir kapsül. Sayfa yenilenmez (AVF.setLang).
    var wrap = h("div", { class: "lang", role: "group", "aria-label": "Dil seçimi", "data-notr": "", "data-on": AVF.lang });
    ["tr", "en"].forEach(function (l) {
      wrap.appendChild(h("button", { type: "button", lang: l, "aria-pressed": AVF.lang === l ? "true" : "false", title: l === "tr" ? "Türkçe" : "English",
        onclick: function () { if (AVF.lang === l) return; wrap.setAttribute("data-on", l); setTimeout(function () { AVF.setLang(l); }, 220); } }, l.toUpperCase()));
    });
    wrap.insertBefore(h("span", { class: "lang-pill", "aria-hidden": "true" }), wrap.firstChild);
    return wrap;
  }
  AVF.onLangChange = AVF.onLangChange || [];
  AVF.onLangChange.push(function () {
    // yeni dildeki içerik yumuşakça belirir (sayfa karartılmaz, yerleşim zıplamaz)
    // Kullanıcı panelinde görünüm yeniden çizilmez: metinler yerinde çevrilir, girilen veriler ve açık bölümler kaybolmaz.
    renderFooter();
    if (location.pathname.indexOf("/panel") === 0 && AVF.session.user) renderChrome(); else route(true);
    document.body.classList.remove("lang-in"); void document.body.offsetWidth; document.body.classList.add("lang-in");
    setTimeout(function () { document.body.classList.remove("lang-in"); }, 600);
  });
  var footEl;
  if (AVF.pwa) AVF.pwa.onChange(function () { if (footEl) renderFooter(); });
  function buildShell() {
    var root = document.getElementById("app");
    nav = h("nav", { class: "nav", "aria-label": "Ana menü" });
    tools = h("div", { class: "tools" });
    drawer = h("div", { class: "drawer", onclick: function (e) { if (e.target === drawer) drawer.classList.remove("open"); } });
    view = h("main", { id: "main", tabindex: "-1" });
    footEl = h("footer", { class: "foot" });
    AVF.mount(root,
      h("a", { class: "sr", href: "#main" }, "İçeriğe geç"),
      h("header", { class: "top" }, h("div", { class: "wrap" },
        h("button", { class: "ibtn plain backbtn", id: "backbtn", type: "button", "aria-label": "Geri", title: "Geri", hidden: "", onclick: function () { AVF.back(); } }, AVF.icon("back")),
        h("button", { class: "ibtn plain burger", type: "button", "aria-label": "Menüyü aç", onclick: function () { drawer.classList.add("open"); } }, AVF.icon("menu")),
        link("/", AVF.logo(false), { class: "logolink", "aria-label": "AlpveFit ana sayfa" }), nav, tools)),
      drawer, view, footEl,
      h("button", { class: "totop", id: "totop", type: "button", "aria-label": "Yukarı çık", title: "Yukarı çık", onclick: function () { window.scrollTo({ top: 0, behavior: "smooth" }); } }, AVF.icon("up")));
    renderFooter();
    var topEl = document.querySelector(".top"), tt = document.getElementById("totop");
    function onScroll() { var y = window.scrollY || 0; topEl.classList.toggle("scrolled", y > 8); tt.classList.toggle("show", y > 600); }
    window.addEventListener("scroll", onScroll, { passive: true }); onScroll();
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[data-link]"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault(); drawer.classList.remove("open"); go(a.getAttribute("href"));
    });
    window.addEventListener("popstate", function () { if (stale) { location.reload(); return; } route(); });
    // Geri / ileri tuşuyla tarayıcı önbelleğinden (bfcache) dönülünce: oturum yeniden doğrulanır, plan önbelleği atılır, görünüm tazelenir.
    window.addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      var was = AVF.session.user ? AVF.session.user.id : null;
      kindsAt = 0; if (AVF.dropPlanCache) AVF.dropPlanCache();
      AVF.api("GET", "/auth/me").then(function (u) { return u; }, function () { return null; }).then(function (u) {
        if ((u ? u.id : null) !== was) { location.reload(); return; }
        AVF.session.user = u; route(true);
      });
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkBuild(); });
    if (!history.state) { try { history.replaceState({ i: 0 }, "", location.href); } catch (e) { /* yok say */ } }
  }
  var NAV = [["/", "home", "Ana Sayfa"], ["/hakkimizda", "users", "Hakkımızda"], ["/sss", "help", "SSS"], ["/paketler", "tag", "Paketler"], ["/araclar", "wrench", "Araçlar"], ["/forum", "msg", "Forum"]];
  var LEGAL_ICONS = { kvkk: "shield", "kullanim-kosullari": "file", "gizlilik-cerez": "lock" };
  AVF.openTicket = function () {
    if (AVF.session.user) return go("/panel/destek/yeni");
    AVF.toast("Destek talebi oluşturmak için giriş yapın.");
    AVF.afterLogin = { path: "/panel/destek/yeni", at: Date.now() }; AVF.auth.open("login");
  };
  var SOCIAL = [["youtube", "https://www.youtube.com/@alpvefit", "YouTube"], ["instagram", "https://www.instagram.com/alpvefit/", "Instagram"], ["tiktok", "https://www.tiktok.com/@alpvefit", "TikTok"]];
  function renderFooter() {
    function col(icon, title, rows) {
      return h("div", { class: "fcol" }, h("h4", {}, AVF.icon(icon), h("span", { text: title })), h("ul", {}, rows.map(function (r) { return h("li", {}, r); })));
    }
    function fl(href, icon, text) { return link(href, [AVF.icon(icon), h("span", { text: text })]); }
    AVF.mount(footEl, h("div", { class: "wrap" },
      h("div", { class: "ftgrid" },
        h("div", { class: "fbrand" }, AVF.logo(true), h("p", { text: "Uzaktan eğitim ve birebir koçluk platformumuzda, tüm programlar tarafımızca tamamen size özel olarak sıfırdan hazırlanmaktadır." }),
          h("div", { class: "fsocial" },
            h("div", { class: "fs-icons" }, SOCIAL.map(function (x) {
              return h("a", { class: "fs-i", href: x[1], target: "_blank", rel: "noopener noreferrer", "aria-label": x[2], title: x[2] }, AVF.icon(x[0]));
            })))),
        col("building", "Kurumsal", [fl("/", "home", "Ana Sayfa"), fl("/hakkimizda", "users", "Hakkımızda"), fl("/sss", "help", "SSS")]),
        col("compass", "Keşfet", [fl("/paketler", "tag", "Paketler"), fl("/blog", "book", "Blog"), fl("/forum", "msg", "Forum"), fl("/araclar", "wrench", "Araçlar")]),
        col("scale", "Yasal", AVF.LEGAL_LINKS.map(function (l) { return fl("/yasal/" + l[0], LEGAL_ICONS[l[0]] || "file", l[1]); }).concat([h("a", { href: "#", class: "f-ck", onclick: function (e) { e.preventDefault(); AVF.cookiePrefs(); } }, AVF.icon("cookie"), h("span", { text: "Çerez tercihleri" }))])),
        col("headset", "İletişim", [h("a", { href: "mailto:destek@alpvefit.com" }, AVF.icon("mail"), h("span", { text: "destek@alpvefit.com" })),
          h("a", { href: "/panel/destek/yeni", onclick: function (e) { e.preventDefault(); AVF.openTicket(); } }, AVF.icon("ticket"), h("span", { text: "Ticket gönder" })),
          AVF.pwa && AVF.pwa.available() ? h("a", { href: "#", class: "f-app", onclick: function (e) { e.preventDefault(); AVF.pwa.install(); } }, AVF.icon("phone"), h("span", { text: "Uygulamayı indir" })) : null].filter(Boolean))),
      h("div", { class: "fbottom" }, h("span", { "data-notr": "" }, "© " + new Date().getFullYear() + " AlpveFit"), h("span", { text: "Uzaktan eğitim ve koçluk platformu" }))));
  }
  function renderChrome() {
    var u = AVF.session.user, path = location.pathname;
    function active(href) { return href === "/" ? path === "/" : path === href || path.indexOf(href + "/") === 0; }
    function item(i) {
      if (i[0] === "/panel" && !u) {
        return h("a", { href: "/giris", onclick: function (e) { e.preventDefault(); drawer.classList.remove("open"); AVF.auth.open("login"); } }, AVF.icon(i[1]), h("span", { text: i[2] }));
      }
      var a = link(i[0], [AVF.icon(i[1]), h("span", { text: i[2] })]);
      if (active(i[0])) a.setAttribute("aria-current", "page"); return a;
    }
    AVF.mount(nav, NAV.map(item));
    AVF.mount(drawer, h("nav", null, h("div", { class: "dhead" }, AVF.logo(false), h("button", { class: "ibtn", type: "button", "aria-label": "Menüyü kapat", onclick: function () { drawer.classList.remove("open"); } }, AVF.icon("x"))),
      NAV.filter(function (i) { return i[0] !== "/forum"; }).map(item),
      h("div", { class: "dsep" }),
      link("/blog", [AVF.icon("book"), h("span", { text: "Blog" })]),
      item(NAV.filter(function (i) { return i[0] === "/forum"; })[0]),
      AVF.pwa && AVF.pwa.available() ? h("a", { href: "#", class: "d-app", onclick: function (e) { e.preventDefault(); drawer.classList.remove("open"); AVF.pwa.install(); } },
        h("span", { class: "d-app-i" }, AVF.icon("phone")), h("span", { class: "d-app-t" }, h("b", { text: "Uygulamayı indir" }), h("small", { text: "Ana ekrana ekle, tam ekran ve hızlı aç" })), AVF.icon("arrow")) : null,
      u ? h("a", { href: "#", onclick: function (e) { e.preventDefault(); logout(); } }, AVF.icon("out"), h("span", { text: "Güvenli Çıkış Yap" })) : null,
      h("div", { class: "dlang" }, langSwitch())));
    // Sade üst çubuk: dil seçimi, (mobilde) forum, (üyeyse) bildirimler ve tek bir şeffaf hesap ikonu.
    AVF.mount(tools,
      langSwitch(),
      link("/forum", AVF.icon("msg"), { class: "ibtn plain mob-only", "aria-label": "Forum", title: "Forum" }),
      AVF.themeButton ? AVF.themeButton() : null,
      u ? bellMenu() : null,
      u ? userMenu(u)
        : h("button", { class: "ibtn plain acct", type: "button", "aria-label": "Giriş yap / Kayıt ol", title: "Giriş yap / Kayıt ol", onclick: function () { AVF.auth.open("login"); } }, AVF.icon("user")));
  }
  function notifTarget(n) {
    var d = n.data || {};
    if (n.type === "plan_published" && d.kind && AVF.KIND[d.kind]) return "/panel/" + AVF.KIND[d.kind].slug;
    if (n.type === "plan_updated") return d.kinds && d.kinds.length === 1 && AVF.KIND[d.kinds[0]] ? "/panel/" + AVF.KIND[d.kinds[0]].slug : "/panel";
    if (n.type === "forum" && d.kind === "badge") return AVF.session.user && AVF.session.user.username ? "/forum/uye/" + AVF.session.user.username : "/forum";
    if (n.type === "forum" && d.topicId) return "/forum/konu/" + d.topicId + (d.postId ? "?m=" + d.postId : "");
    if (n.type === "level_up" || n.type === "forum") return n.type === "forum" && d.kind === "moderation" && !d.topicId ? "/forum" : "/panel/forum-ayarlari/seviye";
    if (n.type === "friend") return "/panel/arkadaslar";
    if (n.type === "coaching") return "/panel";
    if (n.type === "checkin" || n.type === "checkin_due") return "/panel/haftalik-kontrol";
    if (n.type === "renewal") return "/paketler";
    if (n.type === "renewal_admin") return "/uzman";
    if (n.type === "ticket" && d.ticketId) return "/panel/destek/" + d.ticketId;
    if ((n.type === "order_paid" || n.type === "order_payment") && n.order_id) return "/panel/siparis/" + n.order_id;
    if (n.type === "security") return "/panel/hesap";
    if (n.type === "plan_due") return "/uzman";
    return "/panel/bildirimler";
  }
  function notifIcon(n) { return n.type === "plan_due" ? "clock" : n.type === "security" ? "shield" : n.type === "ticket" ? "ticket" : n.type.indexOf("order") === 0 ? "card" : n.type === "level_up" ? "award" : n.type === "friend" ? "users" : n.type === "forum" ? "msg" : n.type === "coaching" ? "spark" : n.type === "checkin" || n.type === "checkin_due" ? "clipboard" : n.type === "renewal" || n.type === "renewal_admin" ? "calendar" : "list"; }
  // Bildirimler iki gruptadır: "Koçluk ve Sistem" (plan, sipariş, destek, güvenlik) ve "Forum" (forum, seviye, arkadaşlık).
  var NGROUPS = [["coach", "Koçluk ve Sistem", "list"], ["forum", "Forum", "msg"]];
  function ngroup(n) { return n.group || (n.type === "forum" || n.type === "level_up" || n.type === "friend" ? "forum" : "coach"); }
  function nTab() { try { var t = localStorage.getItem("avf_ntab"); return t === "forum" ? "forum" : "coach"; } catch (e) { return "coach"; } }
  function setNTab(t) { try { localStorage.setItem("avf_ntab", t); } catch (e) { /* yok say */ } }
  /** Grup sekmeleri: her sekmede kendi okunmamış sayısı. */
  function nTabs(rows, cur, onPick, cls) {
    return h("div", { class: "ntabs " + (cls || ""), role: "tablist", "aria-label": "Bildirim türü" }, NGROUPS.map(function (g) {
      var n = rows.filter(function (r) { return ngroup(r) === g[0] && !r.read_at; }).length;
      return h("button", { type: "button", role: "tab", class: "ntab" + (cur === g[0] ? " on" : ""), "aria-selected": cur === g[0] ? "true" : "false", onclick: function () { onPick(g[0]); } },
        AVF.icon(g[2], "bico"), h("span", { text: g[1] }), n ? h("b", { class: "ntab-n", text: cnt(n) }) : null);
    }));
  }
  // v28: sayaçlar 9'dan büyükse "9+" gösterilir
  function cnt(n) { return n > 9 ? "9+" : String(n); }
  AVF.badgeCount = cnt;
  function bellMenu() {
    var wrap = h("div", { class: "bell" });
    var pop = h("div", { class: "bell-pop", role: "menu", hidden: "" });
    // v28: üst çubuktaki sayı tek bir toplamdır — koçluk/sistem ve forum bildirimleri + okunmamış mesajlar, ayrım yapılmadan
    var total = unread + (AVF.dmUnread || 0);
    var btn = h("button", { class: "ibtn plain", type: "button", "aria-label": total ? AVF.t("Bildirimler") + " — " + total + " " + AVF.t("okunmamış") : "Bildirimler", title: "Bildirimler", "aria-haspopup": "true", "aria-expanded": "false" },
      AVF.icon("bell"), total ? h("span", { class: "badge", "aria-hidden": "true", "data-notr": "", text: cnt(total) }) : null);
    function close() { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", away, true); document.removeEventListener("keydown", esc, true); }
    function away(e) { if (!wrap.contains(e.target)) close(); }
    function esc(e) { if (e.key === "Escape") { close(); btn.focus(); } }
    function paint(rows, tab) {
      var mine = rows.filter(function (r) { return ngroup(r) === tab; }), top = mine.slice(0, 6), un = mine.filter(function (r) { return !r.read_at; }).length;
      AVF.mount(pop, h("div", { class: "bp-head" }, h("b", { text: "Bildirimler" }), un ? h("span", { class: "bp-n", text: un + " yeni" }) : null,
          mine.length ? h("button", { class: "bp-clr", type: "button", onclick: function () { close(); clearAllNotifs(tab); } }, AVF.icon("trash", "bico"), h("span", { text: "Temizle" })) : null),
        nTabs(rows, tab, function (t) { setNTab(t); paint(rows, t); }, "bp-tabs"),
        AVF.dmUnread ? h("a", { class: "bp-dm", href: "/panel/arkadaslar", onclick: function (e) { e.preventDefault(); close(); go("/panel/arkadaslar"); } }, AVF.icon("users", "bico"),
          h("span", { text: AVF.dmUnread + " " + AVF.t("okunmamış mesaj") }), h("b", { class: "ntab-n", text: cnt(AVF.dmUnread) })) : null,
        top.length ? h("div", { class: "bp-list" }, top.map(function (n) {
          return h("a", { class: "bp-item" + (n.read_at ? "" : " new"), href: notifTarget(n), role: "menuitem", onclick: function (e) {
            e.preventDefault(); close();
            if (!n.read_at) AVF.api("POST", "/notifications/" + n.id + "/read", {}).then(function () { refreshUnread(); }, function () {});
            go(notifTarget(n));
          } }, h("span", { class: "tile" + (n.type === "security" ? " teal" : "") }, AVF.icon(notifIcon(n))),
            h("span", { class: "bp-t" }, notifText(n), h("small", { text: AVF.fmtDateTime(n.created_at) })));
        })) : h("div", { class: "bp-empty" }, AVF.icon(tab === "forum" ? "msg" : "bell"), h("span", { text: tab === "forum" ? "Forumdan yeni bildirim yok." : "Koçluk ve sistemden yeni bildirim yok." })),
        h("a", { class: "bp-all", href: "/panel/bildirimler", onclick: function (e) { e.preventDefault(); close(); go("/panel/bildirimler"); } }, "Tüm bildirimleri gör"));
    }
    btn.addEventListener("click", function () {
      if (!pop.hidden) return close();
      pop.hidden = false; btn.setAttribute("aria-expanded", "true");
      document.addEventListener("click", away, true); document.addEventListener("keydown", esc, true);
      AVF.mount(pop, h("div", { class: "bp-head" }, h("b", { text: "Bildirimler" })), AVF.skeleton(2));
      AVF.api("GET", "/notifications").then(function (rows) {
        unread = rows.filter(function (r) { return !r.read_at; }).length;
        var tab = nTab();
        // seçili sekme boş, diğerinde okunmamış varsa oraya geçilir
        if (!rows.some(function (r) { return ngroup(r) === tab && !r.read_at; }) && rows.some(function (r) { return ngroup(r) !== tab && !r.read_at; })) tab = tab === "forum" ? "coach" : "forum";
        paint(rows, tab);
      }, function () { AVF.mount(pop, h("div", { class: "bp-empty" }, "Bildirimler yüklenemedi.")); });
    });
    wrap.appendChild(btn); wrap.appendChild(pop); return wrap;
  }
  /** Hesap simgesine tıklayınca açılan kısa menü: yalnız en çok kullanılanlar (tamamı panel menüsündedir). */
  function userMenu(u) {
    var wrap = h("div", { class: "umenu" });
    var btn = h("button", { class: "ibtn plain acct", type: "button", "aria-label": "Hesabım", title: "Hesabım", "aria-haspopup": "true", "aria-expanded": "false" },
      AVF.myAvatar ? AVF.myAvatar() : AVF.icon("user"), AVF.dmUnread ? h("span", { class: "badge dot", "aria-label": AVF.dmUnread + " okunmamış mesaj" }) : null);
    var pop = h("div", { class: "um-pop", role: "menu", hidden: "" });
    function close() { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); document.removeEventListener("click", away, true); document.removeEventListener("keydown", esc, true); }
    function away(e) { if (!wrap.contains(e.target)) close(); }
    function esc(e) { if (e.key === "Escape") { close(); btn.focus(); } }
    function it(href, icon, label, extra) { return h("a", { class: "um-i", href: href, role: "menuitem", onclick: function (e) { e.preventDefault(); close(); go(href); } }, AVF.icon(icon), h("span", { text: label }), extra || null); }
    btn.addEventListener("click", function () {
      if (!pop.hidden) return close();
      pop.hidden = false; btn.setAttribute("aria-expanded", "true");
      document.addEventListener("click", away, true); document.addEventListener("keydown", esc, true);
      AVF.mount(pop,
        h("div", { class: "um-h" }, h("b", { "data-notr": "", text: AVF.maskName(u.full_name) }), u.username ? h("small", { "data-notr": "", text: "@" + u.username }) : null),
        it("/panel", "list", "Planlarım"),
        it("/panel/arkadaslar", "users", "Arkadaşlar ve Mesajlar", AVF.dmUnread ? h("span", { class: "badge", text: cnt(AVF.dmUnread) }) : null),
        it("/forum", "chat", "Forum"),
        it("/panel/forum-ayarlari", "msg", "Forum Ayarları"),
        it("/panel/destek", "ticket", "Destek Taleplerim"),
        it("/panel/hesap", "cog", "Hesap Ayarları"),
        h("div", { class: "um-sep" }),
        AVF.themeRow ? AVF.themeRow() : null,
        AVF.pwa && AVF.pwa.available() ? h("button", { class: "um-i", type: "button", role: "menuitem", onclick: function () { close(); AVF.pwa.install(); } }, AVF.icon("phone"), h("span", { text: "Uygulamayı indir" })) : null,
        h("button", { class: "um-i out", type: "button", role: "menuitem", onclick: function () { close(); logout(); } }, AVF.icon("out"), h("span", { text: "Güvenli Çıkış Yap" })));
      var first = pop.querySelector(".um-i"); if (first) first.focus({ preventScroll: true });
    });
    wrap.appendChild(btn); wrap.appendChild(pop); return wrap;
  }
  function refreshUnread() {
    if (!AVF.session.user) { unread = 0; AVF.dmUnread = 0; return renderChrome(); }
    AVF.api("GET", "/notifications").then(function (rows) {
      unread = rows.filter(function (r) { return !r.read_at; }).length; renderChrome();
      // forum seviyesi yükseldiyse (etkinlikle veya atamayla) kısa bir kutlama gösterilir — bir kez
      var lv = rows.filter(function (r) { return r.type === "level_up" && !r.read_at && r.data && r.data.popup; })[0];
      if (lv && AVF.celebrateLevel) AVF.celebrateLevel(lv);
    }, function () { /* sessiz */ });
    AVF.api("GET", "/friends/summary").then(function (s) { if (AVF.dmUnread !== s.dmUnread) { AVF.dmUnread = s.dmUnread; renderChrome(); } }, function () {});
  }
  AVF.renderChrome = function () { renderChrome(); };
  AVF.refreshUnread = function () { refreshUnread(); };

  // ---------- anlık olaylar (SSE): yeni mesaj, okundu, yazıyor, bildirim ----------
  // Oturum açıkken tek bağlantı; sekme arka plandayken de açık kalır (tarayıcı kendiliğinden yeniden bağlanır).
  var live = { es: null, fns: {}, ok: false };
  AVF.live = {
    on: function (ev, fn) { (live.fns[ev] = live.fns[ev] || []).push(fn); return function () { live.fns[ev] = (live.fns[ev] || []).filter(function (f) { return f !== fn; }); }; },
    connected: function () { return live.ok; },
  };
  function liveFire(ev, d) { (live.fns[ev] || []).slice().forEach(function (f) { try { f(d); } catch (e) { /* yok say */ } }); }
  var refreshT = null;
  function refreshSoon() { clearTimeout(refreshT); refreshT = setTimeout(refreshUnread, 250); }
  function liveStart() {
    if (live.es || !AVF.session.user || !window.EventSource) return;
    var es = live.es = new EventSource("/api/live");
    es.addEventListener("hello", function () { live.ok = true; });
    es.addEventListener("notif", function (e) { refreshSoon(); kindsAt = 0; if (AVF.dropPlanCache) AVF.dropPlanCache(); liveFire("notif", JSON.parse(e.data || "{}")); });   // plan / erişim değişikliği: sonraki geçişte taze veri
    es.addEventListener("dm", function (e) {
      var d = JSON.parse(e.data || "{}"); liveFire("dm", d);
      if (!d.mine) {
        refreshSoon();
        // açık sohbet bu kişiyle değilse kısa bir uyarı
        if (location.pathname !== "/panel/arkadaslar/" + d.from) AVF.toast(AVF.t("Yeni bir mesajın var."), null, { href: "/panel/arkadaslar/" + d.from });
      }
    });
    es.addEventListener("read", function (e) { liveFire("read", JSON.parse(e.data || "{}")); });
    es.addEventListener("typing", function (e) { liveFire("typing", JSON.parse(e.data || "{}")); });
    es.onerror = function () { live.ok = false; if (!AVF.session.user) liveStop(); };
  }
  function liveStop() { if (live.es) { try { live.es.close(); } catch (e) { /* yok say */ } } live.es = null; live.ok = false; }
  AVF.liveStart = liveStart; AVF.liveStop = liveStop;
  function logout() {
    AVF.confirmDialog({ icon: "out", title: "Çıkış yapmak istediğinize emin misiniz?", text: "Güvenli çıkış yaptığınızda oturumunuz bu cihazda kapatılır.", confirm: "Evet, çıkış yap", cancel: "Vazgeç" }).then(function (ok) {
      if (!ok) return;
      // çıkışta bu cihazın bildirim aboneliği kaldırılır: oturumu kapalı cihaza bildirim gitmez
      (AVF.push ? AVF.push.disable().then(null, function () {}) : Promise.resolve()).then(function () { return AVF.api("POST", "/account/logout", {}); }).then(null, function () { /* oturum zaten kapalı olabilir */ }).then(function () { sessionGone(); AVF.toast("Çıkış yapıldı."); });
    });
  }
  function sessionGone(why, data) {
    liveStop(); hint(false); AVF.session.user = null; kinds = null; unread = 0; if (why !== "expired" && AVF.clearDrafts) AVF.clearDrafts(); renderChrome();
    if (why === "locked") { go("/"); AVF.auth.locked(data); return; }
    if (why === "expired") AVF.toast("Oturumunuz sona erdi. Lütfen yeniden giriş yapın.", "err");
    if (location.pathname.indexOf("/panel") === 0) go("/"); else route();
  }
  AVF.onSessionEnd = sessionGone;
  AVF.onLogin = function () {
    kinds = null; hint(true); renderChrome(); refreshUnread(); liveStart();
    var next = AVF.afterLogin; AVF.afterLogin = null;
    if (next && next.path === "/admin") { location.replace("/admin"); return; }   // yönetim alanı sunucuda ayrıca doğrulanır
    if (next && Date.now() - next.at < 10 * 60000) return go(next.path, true);
    if (location.pathname === "/" || location.pathname === "/giris" || location.pathname === "/kayit") go("/panel", true); else route();
  };

  // ---------- yönlendirme ----------
  // ---------- geri: üst çubukta düğme (ana sayfa dışında) + uygulama modunda sol kenardan kaydırma ----------
  // Uygulama içinde gelinen bir sayfa varsa tarayıcı geçmişinde bir adım geri gidilir; yoksa (bağlantıyla doğrudan açılmış sayfa) bir üst sayfaya.
  // Her uygulama içi geçiş geçmiş kaydına sırasını yazar (i); i > 0 ise önceki sayfa bu sitedendir.
  function idx() { var st = history.state; return st && typeof st.i === "number" ? st.i : 0; }
  function parentOf(p) {
    var m;
    if ((m = /^\/forum\/(konu|k|uye|etiket|yeni|ara)\b/.exec(p))) return "/forum";
    if (p.indexOf("/panel/") === 0) return "/panel";
    if ((m = /^(\/[^/]+)\/.+/.exec(p))) return m[1];
    return "/";
  }
  AVF.back = function () {
    var p = location.pathname.replace(/\/+$/, "") || "/";
    if (idx() > 0) history.back();
    else go(parentOf(p), true);
  };
  function paintBack(p) { var b = document.getElementById("backbtn"); if (!b) return; var on = p !== "/"; if (on) b.removeAttribute("hidden"); else b.setAttribute("hidden", ""); document.body.classList.toggle("can-back", on); }
  (function edgeSwipe() {
    var sa = false; try { sa = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { /* yok say */ }
    if (!sa || !("ontouchstart" in window)) return;
    var x0 = 0, y0 = 0, on = false, hint = null;
    document.addEventListener("touchstart", function (e) { var t = e.touches[0]; on = e.touches.length === 1 && t.clientX < 24 && (location.pathname !== "/"); x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      if (!on) return; var t = e.touches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
      if (dy > 40 && dy > dx) { on = false; if (hint) { hint.remove(); hint = null; } return; }
      if (!hint && dx > 12) { hint = h("div", { class: "swipe-back", "aria-hidden": "true" }, AVF.icon("back")); document.body.appendChild(hint); }
      if (hint) { var k = Math.min(1, dx / 90); hint.style.transform = "translate(" + (-44 + k * 56) + "px,-50%)"; hint.style.opacity = String(k); hint.classList.toggle("go", dx > 90); }
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      if (!on) return; on = false; var t = e.changedTouches[0], dx = t.clientX - x0, dy = Math.abs(t.clientY - y0);
      if (hint) { hint.remove(); hint = null; }
      if (dx > 90 && dy < 60) AVF.back();
    }, { passive: true });
  })();

  function route(rerender) {
    var p = location.pathname.replace(/\/+$/, "") || "/";
    if (!rerender) trackStart(p);
    paintBack(p);
    if (AVF.langLock && AVF.langLock(p === "/forum" || p.indexOf("/forum/") === 0)) renderFooter();   // forum: yalnız Türkçe, dil seçici yok
    renderChrome(); document.title = "AlpveFit";
    if (!rerender) document.body.classList.remove("lang-swap");
    if (p === "/giris" || p === "/kayit" || p === "/sifremi-unuttum") { if (AVF.session.user) return go("/panel", true); homePage(); return AVF.auth.open(p === "/kayit" ? "register" : "login"); }
    if (p === "/") return homePage();
    if (p === "/admin") { if (AVF.session.user) { location.replace("/admin"); return; } homePage(); AVF.afterLogin = { path: "/admin", at: Date.now() }; return AVF.auth.open("login"); }
    if (p === "/paketler") return AVF.packagesPage(view);
    if (p === "/sss") return AVF.pages.faq(view);
    if (p === "/hakkimizda") return AVF.pages.about(view);
    if (p === "/forum" || p.indexOf("/forum/") === 0) return AVF.pages.forum(view, p.slice(7));
    if (p === "/blog") return AVF.pages.blog(view);
    if (p.indexOf("/blog/") === 0) return AVF.pages.post(view, p.slice(6));
    if (p === "/araclar") return AVF.pages.tools(view);
    if (p.indexOf("/araclar/") === 0) return AVF.pages.tools(view, p.slice(9));
    if (p.indexOf("/yasal/") === 0 && AVF.legalPage(view, p.slice(7))) return;
    if (p === "/panel" || p.indexOf("/panel/") === 0) return panelPage(p.slice(7));
    notFound();
  }
  function notFound() {
    document.title = "Sayfa bulunamadı — AlpveFit";
    AVF.mount(view, h("section", { class: "nf" }, h("div", { class: "wrap nf-in" },
      h("div", { class: "nf-code", "aria-hidden": "true" }, h("span", { text: "4" }), h("span", { class: "nf-m" }, AVF.mascotLost ? AVF.mascotLost() : null), h("span", { text: "4" })),
      h("h1", { text: "Sayfa bulunamadı" }),
      h("p", { text: "Bu patika bir yere çıkmıyor. Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir; mantarımız bile haritayı ters tutuyor." }),
      h("div", { class: "nf-act" }, link("/", "Ana sayfaya dön", { class: "btn" }), link("/paketler", "Paketleri incele", { class: "btn ghost" })))));
  }

  // ---------- ana sayfa ----------
  function homePage() {
    var u = AVF.session.user;
    // Maskot tek örnektir: masaüstünde sağ sütundaki sahnede, mobilde başlığın yanındaki yuvada durur (metinle çakışmaz).
    var stage = h("div", { class: "stage" }), mslot = h("div", { class: "mslot", "aria-hidden": "true" }), m = AVF.mascot();
    var mq = window.matchMedia("(max-width: 900px)");
    function place() { var host = mq.matches ? mslot : stage; if (m.parentNode !== host) host.appendChild(m); }
    place(); if (mq.addEventListener) mq.addEventListener("change", place); else if (mq.addListener) mq.addListener(place);
    AVF.mount(view,
      h("section", { class: "hero hero-split home" }, h("div", { class: "wrap" },
        h("div", { class: "hero-copy" },
          h("div", { class: "titlerow" }, h("h1", { text: "Size özel program, uzman koçluk." }), mslot),
          h("p", { text: "Beslenme, antrenman ve takviye programlarınız tarafımızca size özel hazırlanır; tek bir yerde, yalnızca sizin hesabınızda yayınlanır." }),
          h("div", { class: "cta" }, link("/paketler", "Paketleri incele", { class: "btn" }), u ? link("/panel", "Panelime git", { class: "btn ghost" }) : h("button", { class: "btn ghost", type: "button", onclick: function () { AVF.auth.open("register"); } }, "Kayıt ol")),
          h("ul", { class: "heroTicks" },
            h("li", {}, h("span", { class: "tk" }, AVF.icon("clock")), h("span", { text: "Ödemeden sonra 24 saat içinde programınız hazır!" })),
            h("li", {}, h("span", { class: "tk" }, AVF.icon("card")), h("span", { text: "Kredi / banka kartı ile güvenli ödeme" })),
            h("li", {}, h("span", { class: "tk" }, AVF.icon("lock")), h("span", { text: "Planlarınız kişisel ve yalnızca size aittir" })))),
        h("div", { class: "stagewrap" }, stage))),
      h("section", { class: "section" }, h("div", { class: "wrap" },
        h("div", { class: "shead center" }, h("span", { class: "kicker" }, AVF.icon("help"), h("span", { text: "Neden AlpveFit" })), h("h2", { class: "sec", text: "Eğitim sürecinizin tamamı tek hesapta" }), h("p", { text: "Size özel hazırlanan, yalnızca sizin görebileceğiniz ve 24 saat içinde teslim edilen planlar." })),
        h("div", { class: "grid3" },
          feat("globe", "Uzaktan Eğitim ve Koçluk", "Dünyanın neresinde olursanız olun, değişimi birlikte yakalıyoruz. Size sıradan programlar değil, gerçek zaman ve birebir ilgi sunuyoruz."),
          feat("target", "Kişiye Özel Planlar", "Hedeflerinize, bütçenize ve yaşam tarzınıza göre tamamen sıfırdan tasarlanır. Otomatik şablonlara yer vermez, sürecinizi yakından takip ederiz."),
          feat("clock", "24 Saatte Teslim", "Ödemenizin ardından yapılan detaylı analizle, programınız en geç 24 saat içinde sadece size özel kullanıcı panelinize yüklenir.")))),
      h("section", { class: "section dark pkgband" }, h("div", { class: "wrap" },
        h("div", { class: "shead center" }, h("span", { class: "kicker" }, AVF.icon("layers"), "Paketler"), h("h2", { class: "sec", text: "Kişiye Özel Program" }),
          h("p", { text: "Hazırlanan tüm programlar; hedefleriniz, yaşam tarzınız ve sağlık durumunuz titizlikle analiz edilerek, tamamen size özel olarak tasarlanır. Süreçte hiçbir şekilde otomatik üretilen şablonlar veya standart şablonlar kullanılmaz." })),
        AVF.pkgGrid({ compact: true }),
        h("div", { class: "center", style: "margin-top:34px" }, link("/paketler", "Paketleri incele", { class: "btn light lg" }))))
    );
    AVF.mascotPlay(m);
  }
  function feat(icon, title, text) {
    return h("div", { class: "card feat" }, h("span", { class: "tile" }, AVF.icon(icon)), h("h3", { text: title }), h("p", { text: text }));
  }

  // ---------- panel ----------
  function panelHero(title, sub) {
    return h("section", { class: "hero pagehero" }, h("div", { class: "wrap" }, h("div", { class: "eyebrow", text: "Hesabım" }), h("h1", { text: title }), h("p", { text: sub })));
  }
  var ACC_ITEMS = [["profil", "id", "Kişisel Bilgiler"], ["siparisler", "card", "Siparişlerim"], ["destek", "ticket", "Destek Taleplerim"], ["forum-ayarlari", "msg", "Forum Ayarları"], ["hesap", "cog", "Hesap Ayarları"]];
  function panelPage(sub) {
    var u = AVF.session.user;
    if (!u) {
      AVF.mount(view, panelHero("Kullanıcı Paneli", "Hesabınızla ilgili işlemleri buradan yönetebilirsiniz."), h("div", { class: "wrap section" }, AVF.state("lock", "Giriş yapmanız gerekiyor", "Planlarınızı görmek için hesabınıza giriş yapın.", h("button", { class: "btn", type: "button", onclick: function () { AVF.auth.open("login"); } }, "Giriş yap"))));
      return AVF.auth.open("login");
    }
    document.title = "Kullanıcı Paneli — AlpveFit";
    var content = h("div", { class: "pcontent", "aria-live": "polite" });
    var menuEl = h("nav", { class: "card menu", "aria-label": "Panel menüsü" });
    AVF.mount(view, panelHero("Kullanıcı Paneli", "Planlarınızı ve hesabınızı buradan yönetebilirsiniz."),
      h("div", { class: "wrap pbody" },
        h("aside", { class: "side" },
          h("div", { class: "card ucard" }, h("span", { class: "tile" }, AVF.icon("shield")), h("div", null, h("b", { text: AVF.maskName(u.full_name) }), h("small", { text: u.email }), h("span", { class: "ok" }, "✓ E-posta doğrulandı"))), menuEl),
        content));
    // Menü sırası: Planlarım (açılır), Forum Ayarları, Siparişlerim, Destek Taleplerim, Kişisel Bilgiler, Bildirimler, Hesap Ayarları, Güvenli Çıkış Yap.
    // Planlarım varsayılan olarak KAPALIDIR; üye açarsa tercihi hatırlanır. Masaüstünde alt başlıklar kendi kartının içinde,
    // mobilde yatay kaydırılan menünün altında ikinci bir satır olarak açılır.
    var mqMob = window.matchMedia("(max-width: 900px)");
    function isOpen(k) { try { return localStorage.getItem("avf_pm_" + k) === "1"; } catch (e) { return false; } }
    function setOpen(k, v) { try { localStorage.setItem("avf_pm_" + k, v ? "1" : "0"); } catch (e) { /* depolama yok */ } }
    // Açılır menü grubu (Planlarım, Forum Ayarları): alt başlıklar masaüstünde kartın içinde, mobilde menünün altında ikinci satırda açılır.
    // Gruptaki bir sayfadayken açık ve sabit kalır; başka bir sekmeye geçince kendiliğinden kapanır.
    var groups = [];
    function collapsible(key, href, icon, label, items, onHere, onMain) {
      if (onHere) setOpen(key, true); else if (!onMain) setOpen(key, false);
      var open = onHere || (onMain && isOpen(key));
      var gid = "pm-" + key;
      var group = h("div", { class: "pm-group", id: gid, role: "group", "aria-label": label }, items.map(function (it) {
        var a = link(it.href, [AVF.icon(it.icon), h("span", { text: it.label }), it.locked ? AVF.icon("lock", "pm-lock") : null], { class: "pm-sub" });
        if (it.current) a.setAttribute("aria-current", "page"); return a;
      }));
      var chev = h("button", { class: "pm-chev", type: "button", "aria-controls": gid, "aria-expanded": open ? "true" : "false", "aria-label": AVF.t(label) + " — " + AVF.t("aç/kapat") }, AVF.icon("chev"));
      var main = link(href, [AVF.icon(icon), h("span", { text: label })], { class: "pm-main" });
      if (onMain) main.setAttribute("aria-current", "page");
      var head = h("div", { class: "pm-plans pm-k-" + key + (open ? " open" : "") + (onMain ? " cur" : "") }, main, chev);
      var wrapG = h("div", { class: "pm-gwrap still" + (open ? " open" : "") }, h("div", { class: "pm-gin" }, group));
      function toggle(v) {
        open = v; setOpen(key, v); head.classList.toggle("open", v); wrapG.classList.toggle("open", v); chev.setAttribute("aria-expanded", v ? "true" : "false");
        // aynı anda tek açılır grup: biri açılınca diğeri kapanır (alt alta iki uzun liste kalabalık yapmasın)
        if (v) groups.forEach(function (g) { if (g.key !== key && g.isOpen()) g.toggle(false); });
      }
      chev.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); toggle(!open); });
      main.addEventListener("click", function () { if (!open) toggle(true); });
      var api = { key: key, head: head, wrap: wrapG, group: group, toggle: toggle, isOpen: function () { return open; } };
      groups.push(api); return api;
    }
    function paintMenu() {
      groups = [];
      var granted = (kinds || []).map(function (k) { return k.kind; });
      // v41: menü dört başlıkta — Bugün · Planlarım · Gelişimim · (Arkadaşlar, Bildirimler) · Hesabım
      var onKind = Object.keys(AVF.KIND).some(function (k) { return AVF.KIND[k].slug === sub; }) || sub === "asistan" || sub === "hatirlatmalar" || sub === "planlarim";
      var planItems = Object.keys(AVF.KIND).map(function (k) { return { href: "/panel/" + AVF.KIND[k].slug, icon: AVF.KIND[k].icon, label: AVF.KIND[k].label, locked: kinds && granted.indexOf(k) < 0, current: sub === AVF.KIND[k].slug }; });
      planItems.push({ href: "/panel/hatirlatmalar", icon: "bell", label: "Saat Hatırlatmaları", locked: kinds && granted.indexOf("nutrition") < 0 && granted.indexOf("supplement") < 0, current: sub === "hatirlatmalar" });   // v33
      if (AVF.overview && AVF.overview.assistant) planItems.push({ href: "/panel/asistan", icon: "spark", label: "Koç Asistanı", current: sub === "asistan" });
      var P = collapsible("plans", "/panel/planlarim", "list", "Planlarım", planItems, onKind, sub === "planlarim");
      var onGrow = sub === "gelisimim" || sub === "gelisim" || sub === "antrenman-kaydi" || sub === "haftalik-kontrol";
      var G = collapsible("grow", "/panel/gelisimim", "chart", "Gelişimim", [
        { href: "/panel/gelisim", icon: "pulse", label: "Gelişim Günlüğüm", current: sub === "gelisim" },
        { href: "/panel/antrenman-kaydi", icon: "pen", label: "Antrenman Kaydı", locked: kinds && granted.indexOf("training") < 0, current: sub === "antrenman-kaydi" },   // v32
        { href: "/panel/haftalik-kontrol", icon: "clipboard", label: "Haftalık Kontrol", locked: kinds && !granted.length, current: sub === "haftalik-kontrol" }], onGrow, sub === "gelisimim");   // v31
      var fsub = sub.indexOf("forum-ayarlari") === 0 ? sub.slice(15) || "profil" : null;
      var onAcc = sub === "hesabim" || sub === "profil" || sub === "siparisler" || sub.indexOf("siparis/") === 0 || sub === "destek" || sub.indexOf("destek/") === 0 || !!fsub || sub === "hesap";
      var H = collapsible("acc", "/panel/hesabim", "id", "Hesabım", ACC_ITEMS.map(function (i) {
        return { href: "/panel/" + i[0], icon: i[1], label: i[2], current: i[0] === sub || sub.indexOf(i[0] + "/") === 0 || (i[0] === "siparisler" && sub.indexOf("siparis/") === 0) || (i[0] === "forum-ayarlari" && !!fsub) };
      }), onAcc, sub === "hesabim");
      var F = { wrap: null };
      function item(i) {
        var a = link(i[0] ? "/panel/" + i[0] : "/panel", [AVF.icon(i[1]), h("span", { text: i[2] }), i[0] === "bildirimler" && unread ? h("span", { class: "badge", text: cnt(unread) }) : null, i[0] === "arkadaslar" && AVF.dmUnread ? h("span", { class: "badge", text: cnt(AVF.dmUnread) }) : null]);
        if (i[0] === sub || (i[0] && sub.indexOf(i[0] + "/") === 0)) a.setAttribute("aria-current", "page"); return a;
      }
      var row = h("div", { class: "pm-row" }, item(["", "sun", "Bugün"]), P.head, G.head, [["arkadaslar", "users", "Arkadaşlar ve Mesajlar"], ["bildirimler", "bell", "Bildirimler"]].map(item), H.head,
        h("button", { class: "pm-out", type: "button", onclick: logout }, AVF.icon("out"), h("span", { text: "Güvenli Çıkış Yap" })));
      var GR = [P, G, H];
      function place() {
        if (mqMob.matches) GR.forEach(function (g) { menuEl.appendChild(g.wrap); });
        else GR.forEach(function (g) { row.insertBefore(g.wrap, g.head.nextSibling); });
      }
      AVF.mount(menuEl, AVF.stripArrows ? AVF.stripArrows(row) : row); place();   // v34: mobilde ‹ › ile de geçilir
      requestAnimationFrame(function () { requestAnimationFrame(function () { GR.forEach(function (g) { g.wrap.classList.remove("still"); }); }); });   // ilk çizimde açılma animasyonu oynamaz
      if (!menuEl._mq) { menuEl._mq = true; var pl = function () { paintMenu(); }; if (mqMob.addEventListener) mqMob.addEventListener("change", pl); else if (mqMob.addListener) mqMob.addListener(pl); }
      // mobilde etkin sekme görünür alana kaydırılır
      if (mqMob.matches) {
        var cur = row.querySelector(":scope > a[aria-current]") ? ":scope > a[aria-current]" : onKind ? ".pm-k-plans" : onGrow ? ".pm-k-grow" : onAcc ? ".pm-k-acc" : null;
        if (cur) AVF.stripCenter(row, "pm-row", cur);
        AVF.stripCenter(P.group, "pm-plans"); AVF.stripCenter(G.group, "pm-grow"); AVF.stripCenter(H.group, "pm-acc");
      }
    }
    function draw() {
      // v40: "Ağırlık Takibi" Antrenman Kaydı ile birleşti (eski kayıtlar taşındı); eski bağlantı yeni sayfaya yönlenir
      if (sub === "agirlik-takibi") { history.replaceState(null, "", "/panel/antrenman-kaydi"); sub = "antrenman-kaydi"; }
      paintMenu();
      if (sub === "hesap") return accountView(content, u);
      if (sub.indexOf("forum-ayarlari") === 0) return AVF.forumSettingsView(content, sub.slice(15) || "profil");
      if (sub === "arkadaslar" || sub.indexOf("arkadaslar/") === 0) return AVF.friendsView(content, sub.slice(11));
      if (sub === "gelisim") return AVF.journalView(content);
      if (sub === "gelisimim") return AVF.growthView ? AVF.growthView(content) : null;   // v41
      if (sub === "planlarim") return overviewView(content, true);
      if (sub === "hesabim") return accHub(content);
      if (sub === "haftalik-kontrol") return AVF.checkinView ? AVF.checkinView(content) : null;
      if (sub === "antrenman-kaydi") return AVF.workoutView ? AVF.workoutView(content) : null;
      if (sub === "hatirlatmalar") return AVF.reminderView ? AVF.reminderView(content) : null;
      if (sub === "asistan") return AVF.assistantView ? AVF.assistantView(content) : null;
      if (sub === "bildirimler") return notificationsView(content);
      if (sub === "siparisler") return AVF.ordersView(content);
      if (sub === "profil") return AVF.profileView(content);
      if (sub === "destek" || sub.indexOf("destek/") === 0) return AVF.ticketsView(content, sub.slice(7));
      if (sub.indexOf("siparis/") === 0) return AVF.orderView(content, sub.slice(8));
      var kind = Object.keys(AVF.KIND).filter(function (k) { return AVF.KIND[k].slug === sub; })[0];
      if (kind) return planKindView(content, kind);
      if (sub === "") return overviewView(content);
      AVF.mount(content, AVF.state("alert", "Sayfa bulunamadı", "", link("/panel", "Panele dön", { class: "btn" })));
    }
    // v25: önbellekteki bölüm listesi hemen çizilir; 30 sn'den eskiyse arka planda tazelenir, değiştiyse (yeni erişim, yeni plan) yeniden çizilir.
    if (kinds) {
      draw();
      if (Date.now() - kindsAt > 30000) AVF.api("GET", "/plans/overview").then(function (o) {
        var changed = JSON.stringify(o) !== JSON.stringify(AVF.overview); kinds = o.kinds; AVF.overview = o; kindsAt = Date.now();
        if (changed && content.isConnected) { if (AVF.dropPlanCache) AVF.dropPlanCache(); draw(); }
      }, function () {});
      return;
    }
    paintMenu(); AVF.mount(content, AVF.skeleton(3));
    AVF.take("/plans/overview").then(function (o) { kinds = o.kinds; AVF.overview = o; kindsAt = Date.now(); draw(); }, function (e) {
      AVF.mount(content, AVF.state("alert", "Planlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: function () { panelPage(sub); } }, "Tekrar dene")));
    });
  }

  /** v41: Hesabım — hesapla ilgili bölümlere kartlarla geçiş */
  function accHub(el) {
    AVF.mount(el, h("h2", { class: "ptitle", text: "Hesabım" }), h("div", { class: "hub-cards" }, ACC_ITEMS.map(function (i) {
      return link("/panel/" + i[0], [h("span", { class: "tile" }, AVF.icon(i[1])), h("b", { text: i[2] }), AVF.icon("arrow", "bico")], { class: "card hub-card" });
    })));
  }
  function overviewView(el, plansOnly) {
    var o = AVF.overview || { kinds: [], coaches: [] };
    var todayBox = h("div", { class: "td-wrap" });
    AVF.mount(el, plansOnly ? null : todayBox, h("h2", { class: "ptitle", text: "Planlarım" }), AVF.packageStatusCard());
    if (!plansOnly) todayBlock(todayBox, o);
    if (o.coaches.length) el.appendChild(h("div", { class: "note" }, "Koçunuz: ", h("span", { "data-notr": "", text: o.coaches.map(function (c) { return c.name; }).join(", ") })));
    if (!o.kinds.length) el.appendChild(h("div", { class: "note" }, "Bir paket satın aldığınızda ve ödemeniz onaylandığında plan bölümleriniz açılır. ", link("/paketler", "Paketleri incele", { style: "font-weight:700" })));
    el.appendChild(h("div", { class: "stack" }, Object.keys(AVF.KIND).map(function (key) {
      var m = AVF.KIND[key], k = o.kinds.filter(function (x) { return x.kind === key; })[0];
      return link("/panel/" + m.slug, [h("span", { class: "tile" }, AVF.icon(m.icon)),
        h("span", { class: "t", style: "flex:1;min-width:0" }, h("b", { style: "display:block;font-size:16px", text: m.label }), h("small", { style: "color:var(--muted)", text: !k ? "Hesabınız için henüz etkin değil" : k.count ? k.count + " yayınlanmış plan" + (k.lastPublishedAt ? " · son: " + AVF.fmtDate(k.lastPublishedAt) : "") : "Henüz yayınlanmış plan yok" })), AVF.icon(k ? "chev" : "lock", k ? "chev" : "pm-lock")],
        { class: "card ovk" + (k ? "" : " off"), style: "display:flex;align-items:center;gap:14px;padding:16px 18px;text-decoration:none" });
    })));
    if (o.assistant) el.appendChild(link("/panel/asistan", [h("span", { class: "tile" }, AVF.icon("spark")),
      h("span", { class: "t", style: "flex:1;min-width:0" }, h("b", { style: "display:block;font-size:16px", text: "Koç Asistanı" }), h("small", { style: "color:var(--muted)", text: "Kalori, antrenman programın ve kilo takibin hakkında hemen soru sor" })), AVF.icon("chev", "chev")],
      { class: "card ovk asst-ov", style: "display:flex;align-items:center;gap:14px;padding:16px 18px;text-decoration:none;margin-top:12px" }));
    allPlansColumn(el, o);
  }
  /** v41: "Bugün" — günün beslenmesi, antrenmanı (canlı antrenman modu), supplementleri ve haftalık kontrol durumu */
  function todayBlock(box, o) {
    var has = function (k) { return o.kinds.some(function (x) { return x.kind === k && x.count; }); };
    var granted = o.kinds.map(function (x) { return x.kind; });
    if (!has("nutrition") && !has("training") && !has("supplement") || !AVF.todayView) return;
    AVF.mount(box, AVF.skeleton(1));
    function latest(k) { return has(k) ? fetchPlans(k).then(function (r) { return r[0] && r[0].data || null; }, function () { return null; }) : Promise.resolve(null); }
    var wkP = granted.indexOf("training") >= 0 ? AVF.api("GET", "/workouts").catch(function () { return null; }) : Promise.resolve(null);
    var ckP = granted.length ? AVF.api("GET", "/checkins").then(function (c) { return c.editable || c.current ? c : null; }, function () { return null; }) : Promise.resolve(null);
    Promise.all([latest("nutrition"), latest("training"), latest("supplement"), wkP, ckP, AVF.planCatalog ? AVF.planCatalog(false).catch(function () { return null; }) : null]).then(function (r) {
      if (!box.isConnected) return;
      var data = { nut: r[0], tr: r[1], sp: r[2], wk: r[3], ck: r[4], onStart: function (day) { if (AVF.liveWorkout) AVF.liveWorkout(day, { onClose: refresh }); }, onLogged: function () { refresh(); } };
      function refresh() { AVF.api("GET", "/workouts").then(function (w) { data.wk = w; paint(); }, paint); }
      function paint() { if (!box.isConnected) return; var v = AVF.todayView(data, paint); AVF.mount(box, v); }
      paint();
    });
  }
  /** v25: tüm güncel planlar tek sütunda — beslenme, antrenman, supplement, farmakoloji ve notlar alt alta; üstte bölümlere atlama. */
  function allPlansColumn(el, o) {
    var live = Object.keys(AVF.KIND).filter(function (key) { return o.kinds.some(function (x) { return x.kind === key && x.count; }); });
    if (!live.length || !AVF.planDataView) return;
    var body = h("div", { class: "stack ovc-b" }, AVF.skeleton(2));
    var jump = h("nav", { class: "ovc-j", "aria-label": "Planlarda bölüme atla" }, live.map(function (key) {
      return h("a", { href: "#plan-" + AVF.KIND[key].slug, class: "ktab", onclick: function (e) { var t = document.getElementById("plan-" + AVF.KIND[key].slug); if (t) { e.preventDefault(); t.scrollIntoView({ behavior: "smooth", block: "start" }); } } }, AVF.icon(AVF.KIND[key].icon), h("span", { text: AVF.KIND[key].label }));
    }));
    el.appendChild(h("section", { class: "ovc" }, h("div", { class: "ovc-h" }, h("h3", { text: "Güncel planlarım" }), h("small", { class: "hint", text: "Tüm bölümlerin en güncel planı tek sayfada, alt alta." })), jump, body));
    Promise.all([Promise.all(live.map(function (k) { return fetchPlans(k).catch(function () { return []; }); })), AVF.planCatalog ? AVF.planCatalog(false).catch(function () { return null; }) : null]).then(function (r) {
      if (!body.isConnected) return;
      var rows = {}; live.forEach(function (k, i) { rows[k] = r[0][i] || []; });
      var ctx = { supp: rows.supplement && rows.supplement[0] && rows.supplement[0].data, meals: AVF.mealCount(rows.nutrition && rows.nutrition[0] && rows.nutrition[0].data), fast: !!(rows.nutrition && rows.nutrition[0] && rows.nutrition[0].data && rows.nutrition[0].data.fast), log: true };
      AVF.mount(body, live.map(function (key) {
        var m = AVF.KIND[key], p = rows[key][0];
        if (!p) return null;
        return h("section", { class: "card ovc-s", id: "plan-" + m.slug },
          h("div", { class: "ovc-sh" }, h("span", { class: "tile" }, AVF.icon(m.icon)), h("div", { style: "flex:1;min-width:0" }, h("b", { text: m.label }), h("small", { "data-notr": "", text: p.title + " · " + AVF.fmtDate(p.updated_at || p.published_at) })),
            link("/panel/" + m.slug, rows[key].length > 1 ? "Tümü (" + rows[key].length + ")" : "Bölüme git", { class: "btn ghost sm" })),
          changeBox(p), p.data ? AVF.planDataView(key, p.data, ctx) : null, p.body ? h("div", { class: "plan-body", text: p.body }) : null);
      }));
    });
  }

  // Plan önbelleği: bölümler arası geçiş anında açılır (önbellekten çizilir, arka planda tazelenir).
  var planCache = {};
  function fetchPlans(kind) {
    var c = planCache[kind];
    if (c && c.p) return c.p;
    var p = AVF.api("GET", "/plans?kind=" + kind).then(function (rows) { planCache[kind] = { rows: rows, at: Date.now() }; return rows; }, function (e) { delete planCache[kind]; throw e; });
    planCache[kind] = { rows: c && c.rows, at: c && c.at, p: p };
    return p;
  }
  function prefetchPlans() { (kinds || []).forEach(function (k) { if (!planCache[k.kind]) fetchPlans(k.kind).catch(function () {}); }); if (AVF.planCatalog) AVF.planCatalog(false).catch(function () {}); }
  AVF.dropPlanCache = function () { planCache = {}; };
  function kindList(kind) {
    var granted = (kinds || []).map(function (k) { return k.kind; });
    var list = Object.keys(AVF.KIND).filter(function (k) { return granted.indexOf(k) >= 0; }).map(function (k) { return [AVF.KIND[k].slug, AVF.KIND[k].icon, AVF.KIND[k].label, k === kind]; });
    if (granted.indexOf("training") >= 0) list.push(["antrenman-kaydi", "chart", "Antrenman Kaydı", kind === "progress"]);
    if (AVF.overview && AVF.overview.assistant) list.push(["asistan", "spark", "Koç Asistanı", kind === "assistant"]);
    return list;
  }
  function kindTabs(kind) {
    var list = kindList(kind);
    if (!list.length) return null;
    // v28: başta "Tüm planlar" (genel bakış) — bölümler arasında ve genel bakışa tek dokunuşla geçiş
    list = [["", "list", "Tüm planlar", false]].concat(list);
    var nav = h("nav", { class: "ktabs", "aria-label": "Plan bölümleri arasında geçiş" }, list.map(function (x) {
      var a = link(x[0] ? "/panel/" + x[0] : "/panel", [AVF.icon(x[1]), h("span", { text: x[2] })], { class: "ktab" + (x[0] ? "" : " kt-all") });
      if (x[3]) a.setAttribute("aria-current", "page"); return a;
    }));
    setTimeout(function () { var c = nav.querySelector("[aria-current]"); if (c && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, c.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft - 16); }, 0);
    return nav;
  }
  AVF.kindTabs = kindTabs;
  /** v28: bölüm sayfasının altında önceki / sonraki bölüm geçişi ve genel bakışa dönüş (mobilde üst sekmeler gizli olduğundan özellikle yararlı). */
  function kindPager(kind) {
    var list = kindList(kind), i = list.map(function (x) { return x[3]; }).indexOf(true);
    if (i < 0) return null;
    var prev = list[i - 1], next = list[i + 1];
    function card(x, dir) {
      return link("/panel/" + x[0], [dir === "prev" ? AVF.icon("arrow", "kp-ch flip") : null, h("span", { class: "tile sm" }, AVF.icon(x[1])),
        h("span", { class: "kp-t" }, h("small", { text: dir === "prev" ? "Önceki bölüm" : "Sonraki bölüm" }), h("b", { text: x[2] })), dir === "next" ? AVF.icon("arrow", "kp-ch") : null], { class: "card kp-c kp-" + dir });
    }
    return h("nav", { class: "kpager", "aria-label": "Plan bölümleri: önceki ve sonraki" },
      prev ? card(prev, "prev") : link("/panel", [AVF.icon("arrow", "kp-ch flip"), h("span", { class: "tile sm" }, AVF.icon("list")), h("span", { class: "kp-t" }, h("small", { text: "Genel bakış" }), h("b", { text: "Tüm planlar" }))], { class: "card kp-c kp-prev" }),
      next ? card(next, "next") : link("/panel", [h("span", { class: "tile sm" }, AVF.icon("list")), h("span", { class: "kp-t" }, h("small", { text: "Genel bakış" }), h("b", { text: "Tüm planlar" })), AVF.icon("arrow", "kp-ch")], { class: "card kp-c kp-next" }));
  }
  AVF.kindPager = kindPager;
  // v33: koçun "bu hafta ne değişti" notu — son 21 gün içinde yazıldıysa planın üstünde
  function changeBox(p) {
    if (!p.change_note || !p.change_note_at || Date.now() - Date.parse(p.change_note_at) > 21 * 864e5) return null;
    return h("div", { class: "pl-chg", role: "note" }, h("span", { class: "tile sm" }, AVF.icon("spark")), h("div", null,
      h("b", null, h("span", { text: "Bu güncellemede ne değişti?" }), h("small", { "data-notr": "", text: " · " + AVF.fmtDate(p.change_note_at) })),
      h("p", { "data-notr": "", text: p.change_note })));
  }
  function planKindView(el, kind) {
    var m = AVF.KIND[kind], ok = (kinds || []).some(function (k) { return k.kind === kind; });
    AVF.mount(el, kindTabs(kind), h("h2", { class: "ptitle", text: m.label }));
    if (!ok) return el.appendChild(AVF.state("lock", "Bu bölüm hesabınız için etkin değil", "Erişim izni tarafımızca tanımlanır.", link("/panel", "Planlarıma dön", { class: "btn" })));
    var list = h("div", { class: "stack" }), hasSupp = kind === "nutrition" && (kinds || []).some(function (k) { return k.kind === "supplement"; });
    var hasNut = kind === "supplement" && (kinds || []).some(function (k) { return k.kind === "nutrition"; });   // v36: supplement öğünleri beslenme planının öğün sayısıyla
    el.appendChild(list);
    var pg = kindPager(kind); if (pg) el.appendChild(pg);
    function paint(rows, suppRows, nutRows) {
      if (!rows.length) return AVF.mount(list, AVF.state(m.icon, "Henüz plan yok", "Koçunuz planınızı eklediğinde burada görünür ve size bildirim gelir."));
      var ctx = { supp: suppRows && suppRows[0] && suppRows[0].data, meals: AVF.mealCount(nutRows && nutRows[0] && nutRows[0].data), fast: !!(nutRows && nutRows[0] && nutRows[0].data && nutRows[0].data.fast), log: true };
      AVF.mount(list, rows.map(function (p, i) {
        var when = p.starts_on || p.ends_on ? [p.starts_on ? AVF.fmtDate(p.starts_on) : "…", p.ends_on ? AVF.fmtDate(p.ends_on) : "…"].join(" – ") : "";
        return AVF.accordion({ icon: m.icon, open: i === 0, title: p.title, sub: "Hazırlayan: " + p.author_name + " · " + AVF.fmtDate(p.updated_at || p.published_at),
          content: [h("div", { class: "meta" }, h("span", null, "Hazırlayan: ", h("b", { text: p.author_name })), h("span", null, "Eklenme: " + AVF.fmtDate(p.published_at)),
            p.updated_at && new Date(p.updated_at) - new Date(p.published_at) > 60000 ? h("span", null, "Son güncelleme: " + AVF.fmtDate(p.updated_at)) : null, when ? h("span", null, "Dönem: " + when) : null),
            changeBox(p),
            p.data && AVF.planDataView ? AVF.planDataView(kind, p.data, ctx) : null, p.body ? h("div", { class: "plan-body", text: p.body }) : null,
            AVF.printPlan ? h("div", { class: "row pr-row" }, AVF.printButton(function () { AVF.printPlan({ kind: kind, plan: p, ctx: ctx }); }),
              (kind === "nutrition" || kind === "training") && p.data && p.data.days && p.data.days.length > 1 ? h("small", { class: "hint pr-hint" }, AVF.icon("info"), h("span", { text: "PDF'te içeriği aynı olan günler tek sayfada birleşir (ör. Pazartesi – Cuma); farklı günler ayrı sayfalarda yer alır." })) : null) : null] });
      }));
    }
    function load() {
      var c = planCache[kind], cs = planCache.supplement, cn = planCache.nutrition, cached = c && c.rows && AVF.planCatalog && window.AVF_CAT_READY;
      if (cached) paint(c.rows, cs && cs.rows, cn && cn.rows); else AVF.mount(list, AVF.skeleton(2));
      if (c && c.p && Date.now() - (c.at || 0) > 20000) c.p = null;   // 20 sn'den eski önbellek arka planda tazelenir
      Promise.all([fetchPlans(kind), AVF.planCatalog ? AVF.planCatalog(false).then(function (x) { window.AVF_CAT_READY = true; return x; }, function () { return null; }) : null, hasSupp ? fetchPlans("supplement").catch(function () { return []; }) : null, hasNut ? fetchPlans("nutrition").catch(function () { return []; }) : null]).then(function (r) {
        if (!el.isConnected) return;
        paint(r[0], r[2], r[3]);
      }, function (e) { if (!cached) AVF.mount(list, AVF.state("alert", "Planlar yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: function () { delete planCache[kind]; load(); } }, "Tekrar dene"))); });
    }
    load();
    setTimeout(prefetchPlans, 300);
  }

  function notifText(n) {
    var d = n.data || {};
    if (n.type === "ticket") return h("div", { text: n.text });
    if (n.type === "plan_published" && d.kind && AVF.KIND[d.kind]) return h("div", {}, h("span", {}, "Yeni plan yayınlandı: "), h("span", {}, AVF.KIND[d.kind].label), h("span", {}, " — "), h("span", { "data-notr": "", text: d.title || "" }));
    if (n.type === "plan_updated") return h("div", {}, h("span", { text: "Planlarınız güncellendi" }), d.kinds && d.kinds.length ? h("small", { class: "nk", text: d.kinds.filter(function (k) { return AVF.KIND[k]; }).map(function (k) { return AVF.t(AVF.KIND[k].label); }).join(" · ") }) : null,
      d.note ? h("small", { class: "nk nnote", "data-notr": "", text: "“" + String(d.note).slice(0, 160) + (String(d.note).length > 160 ? "…" : "") + "”" }) : null);
    if (n.type === "plan_due") return h("div", {}, h("span", { text: d.stage === "overdue" ? "Plan teslim zamanı geçti" : "Plan teslim zamanı yaklaşıyor" }),
      h("small", { class: "nk", "data-notr": "", text: [d.orderNumber, d.memberName].filter(Boolean).join(" · ") }));
    if (n.type === "level_up" && d.name) return h("div", {}, h("span", { text: "Tebrikler! Forum seviyeniz yükseldi: " }), h("b", { text: d.name }));
    if (n.type === "friend") return h("div", { text: n.text });
    // v32: hatırlatmalar — metin dile göre data alanından üretilir
    if (n.type === "checkin_due") return h("div", { text: "Haftalık kontrol formunuzu doldurma zamanı. Koçunuz bu haftaki gelişiminizi bekliyor." });
    if (n.type === "renewal" && d.days) return h("div", {}, h("span", { "data-notr": "", text: AVF.lang === "en" ? "Your coaching period ends in " + d.days + " days." : "Koçluk döneminiz " + d.days + " gün içinde sona eriyor." }),
      d.endsAt ? h("small", { class: "nk", "data-notr": "", text: (AVF.lang === "en" ? "Ends: " : "Bitiş: ") + AVF.fmtDate(d.endsAt) }) : null);
    if (n.type === "renewal_admin" && d.days) return h("div", {}, h("span", { "data-notr": "", text: n.text }), d.endsAt ? h("small", { class: "nk", "data-notr": "", text: (AVF.lang === "en" ? "Ends: " : "Bitiş: ") + AVF.fmtDate(d.endsAt) }) : null);
    // forum bildirimi: konu başlığı kullanıcı içeriğidir (çevrilmez); moderasyon gerekçesi ve toplu sayı ayrıca gösterilir
    if (n.type === "forum") return h("div", { "data-notr": "" }, h("span", { text: n.text }), d.count > 1 ? h("small", { class: "nk", text: d.count + " yeni" }) : null, d.reason ? h("small", { class: "nk", text: "Gerekçe: " + d.reason }) : null);
    return h("div", { text: n.text });
  }
  /** Bir gruptaki (ya da tüm) bildirimleri temizle — onay sorulur (okundu işaretlemede sorulmaz). */
  function clearAllNotifs(group, done) {
    var lbl = group === "forum" ? "Forum bildirimleri" : group === "coach" ? "Koçluk ve sistem bildirimleri" : "Tüm bildirimler";
    AVF.confirmDialog({ icon: "trash", danger: true, title: lbl + " silinsin mi?", text: "Bu işlem geri alınamaz.", confirm: "Evet, sil", cancel: "Vazgeç" }).then(function (y) {
      if (!y) return;
      AVF.api("DELETE", "/notifications" + (group ? "?group=" + group : "")).then(function () { refreshUnread(); if (done) done(); AVF.toast(AVF.t(lbl + " silindi.")); }, function (e) { AVF.toast(AVF.errText(e)); });
    });
  }
  function notificationsView(el, tabArg) {
    var tab = tabArg || nTab(), rows = [];
    var tools = h("div", { class: "row" }), tabsBox = h("div"), list = h("div", { class: "stack" }, AVF.skeleton(3));
    AVF.mount(el, h("div", { class: "row between nhead" }, h("h2", { class: "ptitle", style: "margin:0", text: "Bildirimler" }), tools), tabsBox, list);
    function mine() { return rows.filter(function (r) { return ngroup(r) === tab; }); }
    function empty() {
      AVF.mount(list, tab === "forum" ? AVF.state("msg", "Forum bildirimi yok", "Yanıtlar, alıntılar, @anmalar, seviye ve arkadaşlık bildirimleri burada görünür.")
        : AVF.state("bell", "Bildirim yok", "Yeni planlar, siparişler, destek yanıtları ve güvenlik uyarıları burada görünür."));
    }
    // Düğmeler yalnız bu sekmede bildirim varken görünür (boş listede silme/okundu işlemi sunulmaz).
    function paintTools() {
      var m = mine(), un = m.filter(function (r) { return !r.read_at; }).length;
      AVF.mount(tools, un ? h("button", { class: "btn ghost sm", type: "button", onclick: function () {
          AVF.api("POST", "/notifications/read-all?group=" + tab, {}).then(function () { m.forEach(function (r) { r.read_at = r.read_at || new Date().toISOString(); }); refreshUnread(); paintAll(); }); } }, AVF.icon("check", "bico"), "Tümünü okundu işaretle") : null,
        m.length ? h("button", { class: "btn ghost sm", type: "button", onclick: function () { clearAllNotifs(tab, function () { rows = rows.filter(function (r) { return ngroup(r) !== tab; }); paintAll(); }); } }, AVF.icon("trash", "bico"), "Temizle") : null);
      AVF.mount(tabsBox, nTabs(rows, tab, function (t) { tab = t; setNTab(t); paintAll(); }, "np-tabs"));
    }
    function paintAll() {
      paintTools();
      var m = mine();
      if (!m.length) return empty();
      AVF.mount(list, m.map(function (n) {
        var card = h("div", { class: "card ncard" + (n.read_at ? "" : " new") }, h("span", { class: "tile" + (n.type === "security" ? " teal" : "") }, AVF.icon(notifIcon(n))),
          h("a", { class: "nbody", href: notifTarget(n), onclick: function (e) { e.preventDefault(); go(notifTarget(n)); } }, notifText(n), h("small", { text: AVF.fmtDateTime(n.created_at) })),
          h("button", { class: "ibtn", type: "button", "aria-label": AVF.t("Bildirimi sil"), title: AVF.t("Bildirimi sil"), onclick: function () {
            // anında kaldırılır (bekleme yok); sunucu hata verirse geri gelir
            card.classList.add("gone");
            rows = rows.filter(function (r) { return r !== n; });
            setTimeout(function () { if (card.parentNode) card.parentNode.removeChild(card); if (!mine().length) empty(); paintTools(); }, 180);
            if (!n.read_at && unread) { unread--; renderChrome(); }
            AVF.api("DELETE", "/notifications/" + n.id).then(null, function (e) { AVF.toast(AVF.errText(e)); notificationsView(el, tab); });
          } }, AVF.icon("trash")));
        return card;
      }));
      if (m.some(function (r) { return !r.read_at; })) setTimeout(function () { /* görüntülenince okundu */
        if (!el.isConnected) return;
        AVF.api("POST", "/notifications/read-all?group=" + tab, {}).then(function () { refreshUnread(); }, function () {});
      }, 2500);
    }
    AVF.api("GET", "/notifications").then(function (r) {
      rows = r; unread = rows.filter(function (x) { return !x.read_at; }).length; renderChrome();
      if (!tabArg && !mine().some(function (x) { return !x.read_at; }) && rows.some(function (x) { return !x.read_at; })) tab = tab === "forum" ? "coach" : "forum";
      paintAll();
    }, function (e) { AVF.mount(tools, null); AVF.mount(list, AVF.state("alert", "Bildirimler yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: function () { notificationsView(el, tab); } }, "Tekrar dene"))); });
  }

  function accountView(el, u) {
    AVF.mount(el, h("h2", { class: "ptitle", text: "Hesap Ayarları" }), h("div", { class: "stack" }, AVF.skeleton(2)));
    AVF.api("GET", "/auth/me").then(function (me) {
      Object.keys(me).forEach(function (k) { u[k] = me[k]; });
      AVF.mount(el, h("h2", { class: "ptitle", text: "Hesap Ayarları" }), h("div", { class: "stack" }, AVF.accountSections(u, function () {}, function () { sessionGone(); })));
    }, function (e) { AVF.mount(el, AVF.state("alert", "Hesap bilgileri yüklenemedi", AVF.errText(e), h("button", { class: "btn", type: "button", onclick: function () { accountView(el, u); } }, "Tekrar dene"))); });
  }

  // ---------- çerez bildirimi (v25, 2. sürüm): "Yalnız gerekli" ya da "Kabul et" (birinci taraf sayfa süresi ölçümü) ----------
  // Eski (1. sürüm) onay ölçüme izin sayılmaz; bildirim bir kez yeniden gösterilir. Tercih alt bilgideki "Çerez tercihleri" ile değişir.
  var CK_VER = 2;
  function ckRead() { try { var c = JSON.parse(localStorage.getItem("avf_cookie") || "null"); return c && c.v === CK_VER ? c : null; } catch (e) { return null; } }
  AVF.analyticsOk = function () { var c = ckRead(); return !!(c && c.c === "all"); };
  function cookieBanner(force) {
    if (!force && ckRead()) return;
    var old = document.querySelector(".ck"); if (old) old.parentNode.removeChild(old);
    function set(v) { try { localStorage.setItem("avf_cookie", JSON.stringify({ c: v, v: CK_VER, t: Date.now() })); } catch (e) { /* yok say */ } if (b.parentNode) b.parentNode.removeChild(b); if (v === "all") { TRK.path = null; trackStart(curPath(), true); } }   // izin öncesi süre gönderilmez
    var b = h("div", { class: "ck", role: "region", "aria-label": "Çerez bildirimi" }, h("b", null, h("span", { class: "tile" }, AVF.icon("cookie")), "Çerezler ve ölçüm"),
      h("p", { text: "Oturumunuzu açık tutmak ve siteyi korumak için gerekli çerezleri kullanırız. İzin verirseniz hangi sayfada ne kadar süre geçirildiğini yalnız kendi sunucumuzda ölçeriz; reklam ve üçüncü taraf izleme yoktur, IP kaydı tutulmaz." }),
      h("div", { class: "ck-row" }, h("button", { class: "btn ghost ck-ess", type: "button", onclick: function () { set("ess"); } }, "Yalnız gerekli"), h("button", { class: "btn ck-yes", type: "button", onclick: function () { set("all"); } }, "Kabul et")));
    document.body.appendChild(b);
  }
  AVF.cookiePrefs = function () { cookieBanner(true); };

  // ---------- sayfa süresi ölçümü (yalnız "Kabul et" ile; sekme görünürken geçen süre) ----------
  var TRK = { path: null, acc: 0, t0: 0, ref: "direct", sent: false, entry: null, mem: null };
  function curPath() { return location.pathname.replace(/\/+$/, "") || "/"; }
  function trkSid() {
    function rnd() { var a = new Uint8Array(16); (window.crypto || window.msCrypto).getRandomValues(a); return [].map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
    try { var v = sessionStorage.getItem("avf_sid"); if (!/^[a-f0-9]{32}$/.test(v || "")) { v = rnd(); sessionStorage.setItem("avf_sid", v); } return v; } catch (e) { return TRK.mem || (TRK.mem = rnd()); }
  }
  function refOf(r) {
    if (!r) return "direct";
    try { var u = new URL(r); if (u.host === location.host) return "internal"; var hh = u.hostname;
      if (/(^|\.)(google|bing|yandex|duckduckgo|yahoo|ecosia|brave)\./i.test(hh)) return "search";
      if (/(^|\.)(instagram|facebook|fb|t|twitter|x|youtube|tiktok|whatsapp|telegram|reddit|linkedin|pinterest)\.(com|co|me|org)$/i.test(hh)) return "social";
      return "other"; } catch (e) { return "other"; }
  }
  function trkSend(path, ms) {
    if (!AVF.analyticsOk() || ms < 300) return;
    var body = JSON.stringify({ sid: trkSid(), path: path, ms: Math.round(ms), device: window.matchMedia && window.matchMedia("(max-width: 760px)").matches ? "mobile" : "desktop", ref: TRK.ref, lang: AVF.lang === "en" ? "en" : "tr" });
    TRK.sent = true;
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/analytics/hit", new Blob([body], { type: "text/plain" }))) return; } catch (e) { /* aşağıda */ }
    try { fetch("/api/analytics/hit", { method: "POST", body: body, headers: { "Content-Type": "text/plain" }, credentials: "same-origin", keepalive: true }).catch(function () {}); } catch (e) { /* yok say */ }
  }
  // Paket → satın alma hunisi adımı: yalnız ölçüm izniyle, oturumda her adım bir kez (sayfa ölçümüyle aynı oturum kimliği).
  AVF.trackEvent = function (name) {
    if (!AVF.analyticsOk()) return;
    try { if (sessionStorage.getItem("avf_ev_" + name)) return; sessionStorage.setItem("avf_ev_" + name, "1"); } catch (e) { /* yok say */ }
    var body = JSON.stringify({ sid: trkSid(), event: name });
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/analytics/event", new Blob([body], { type: "text/plain" }))) return; } catch (e) { /* aşağıda */ }
    try { fetch("/api/analytics/event", { method: "POST", body: body, headers: { "Content-Type": "text/plain" }, credentials: "same-origin", keepalive: true }).catch(function () {}); } catch (e) { /* yok say */ }
  };
  function trackFlush() {
    if (!TRK.path) return;
    var ms = TRK.acc + (TRK.t0 ? Date.now() - TRK.t0 : 0), p = TRK.path;
    TRK.path = null; TRK.acc = 0; TRK.t0 = 0;
    trkSend(p, ms);
  }
  function trackStart(path, force) {
    if (!force && path === TRK.path) return;
    trackFlush();
    if (TRK.entry === null) TRK.entry = refOf(document.referrer);
    TRK.ref = TRK.sent ? "internal" : TRK.entry;   // oturumun ilk ölçülen sayfası giriş kaynağını taşır
    TRK.path = path; TRK.acc = 0; TRK.t0 = document.visibilityState === "hidden" ? 0 : Date.now();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") { if (TRK.path) { var p = TRK.path; trackFlush(); TRK.path = p; TRK.ref = "internal"; } }   // arka plandaki süre sayılmaz
    else if (TRK.path && !TRK.t0) TRK.t0 = Date.now();
  });
  window.addEventListener("pagehide", function () { trackFlush(); });

  // ---------- açılış ----------
  // Hız: oturum ipucu (yalnız "1", kişisel veri yok). Misafir genel sayfaları oturum yanıtını beklemeden hemen görür;
  // oturumu olan üyenin panel/forum verisi, oturum sorgusuyla AYNI ANDA istenir (bir gidiş-dönüş tasarrufu).
  function hint(v) { try { if (v === undefined) return localStorage.getItem("avf_s") === "1"; if (v) localStorage.setItem("avf_s", "1"); else localStorage.removeItem("avf_s"); } catch (e) { return false; } }
  AVF._pre = {};
  AVF.take = function (path) { var p = AVF._pre[path]; delete AVF._pre[path]; return p || AVF.api("GET", path); };
  function boot() {
    buildShell();
    var p0 = location.pathname, priv = /^\/(panel|forum|giris|kayit|sifremi-unuttum|admin)(\/|$)/.test(p0), had = hint(), early = !priv && !had;
    if (early) route();   // misafir: sayfa anında
    else if (had) {
      if (/^\/panel(\/|$)/.test(p0)) AVF._pre["/plans/overview"] = AVF.api("GET", "/plans/overview");
      if (/^\/forum(\/|$)/.test(p0)) AVF._pre["/board/home"] = AVF.api("GET", "/board/home");
      Object.keys(AVF._pre).forEach(function (k) { AVF._pre[k].catch(function () { /* asıl istek yeniden dener */ }); });
      AVF.mount(view, h("div", { class: "wrap section" }, AVF.skeleton(3)));
    }
    AVF.api("GET", "/auth/me").then(function (u) { AVF.session.user = u; hint(true); }, function () { AVF.session.user = null; hint(false); AVF._pre = {}; }).then(function () {
      if (!early || AVF.session.user) route(); else renderChrome();
      refreshUnread(); liveStart(); AVF.auth.checkResetLink();
      // Bildirim ve mesaj sayacı: sekme görünürken 60 sn'de bir, sekmeye dönünce hemen tazelenir.
      setInterval(function () { if (!document.hidden && AVF.session.user && !live.ok) refreshUnread(); }, 60000);   // anlık bağlantı varken yoklama gereksiz
      document.addEventListener("visibilitychange", function () { if (!document.hidden && AVF.session.user) refreshUnread(); }); if (AVF.auth.restore) AVF.auth.restore(); cookieBanner();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

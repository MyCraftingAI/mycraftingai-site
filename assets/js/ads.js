/*
 * Ad places on the download page (get.html) and the unlock page (unlock.html).
 *
 *  - Every place shows a sponsor banner bought on /advertise (sponsors.js) when
 *    one is live; any place left over shows a labelled MyCraftingAI notice.
 *  - No third-party ad network, no ad cookies, no tracking scripts: banners are
 *    served from our own server and counted there without storing who saw them.
 *  - Nobody is ever asked to click anything. The unlock page grants its reward
 *    for keeping the page open in front for a few seconds, never for a click.
 */
(function () {
  "use strict";

  var HOUSE = [
    { title: "Builder: no more unlocks", text: "Texture Studio, Build & Run with the game test and 2,000 Coins a month (3,000 in your first) for $5.63 a month.", href: "index.html#pricing", cta: "See plans" },
    { title: "Think deeper with Pro", text: "High thinking mode plans big systems and checks every file twice. Particles and the Version Converter come with it.", href: "index.html#pricing", cta: "Compare plans" },
    { title: "Paint textures with AI", text: "Describe a sword, a block or a machine's screen and the pixel-art AI draws it.", href: "index.html#tour", cta: "See how" },
    { title: "Advertise here", text: "Put your Minecraft server, mod or tool in front of mod makers. Self-serve banners with live stats.", href: "advertise.html", cta: "Advertise" }
  ];
  if ((window.MCA_CONFIG || {}).sponsorsOpen === false) HOUSE = HOUSE.filter(function (h) { return h.href !== "advertise.html"; });
  var houseIndex = 0;

  function house(box) {
    var item = HOUSE[houseIndex++ % HOUSE.length];
    box.classList.remove("ad-sponsor");
    box.classList.add("ad-house");
    box.innerHTML =
      '<span class="ad-label">From MyCraftingAI</span>' +
      '<div class="ad-house-body"><b>' + item.title + "</b><p>" + item.text + "</p>" +
      '<a class="btn btn-ghost btn-sm" href="' + item.href + '">' + item.cta + "</a></div>";
  }

  /**
   * Fill every [data-ad-slot] on the page: sponsors first, our own notices in the
   * rest. Resolves {sponsored, total} so a page can tell whether sponsors showed.
   */
  function display() {
    var boxes = Array.prototype.slice.call(document.querySelectorAll("[data-ad-slot]"));
    var place = document.body.getAttribute("data-sponsor-place");
    var total = boxes.length;
    function finish(left) {
      left.forEach(house);
      return { sponsored: total - left.length, total: total };
    }
    if (place && window.MCA && window.MCA.sponsor) {
      var sponsorable = boxes.filter(function (b) { return b.hasAttribute("data-sponsor-shape"); });
      var rest = boxes.filter(function (b) { return !b.hasAttribute("data-sponsor-shape"); });
      return window.MCA.sponsor.fill(place, sponsorable).then(function (left) { return finish(rest.concat(left)); },
        function () { return finish(boxes); });
    }
    return Promise.resolve(finish(boxes));
  }

  /**
   * Is the visitor actually looking at this page? False when the tab is in the
   * background, the window is minimised, or another program / browser window has
   * focus. Timers on the download and unlock pages only advance while this is true.
   */
  var listeners = [];
  var lastActive = null;
  function active() {
    return !document.hidden && (typeof document.hasFocus !== "function" || document.hasFocus());
  }
  function notify() {
    var now = active();
    if (now === lastActive) return;
    lastActive = now;
    listeners.forEach(function (fn) { try { fn(now); } catch (e) { /* keep others running */ } });
  }
  ["visibilitychange", "focus", "blur", "pageshow", "pagehide"].forEach(function (name) {
    (name === "visibilitychange" ? document : window).addEventListener(name, function () { setTimeout(notify, 0); });
  });
  setInterval(notify, 300);

  window.MCA = window.MCA || {};
  window.MCA.attention = {
    active: active,
    onChange: function (fn) { listeners.push(fn); fn(active()); }
  };
  window.MCA.ads = { display: display };
})();

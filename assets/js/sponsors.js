/*
 * Sponsor banners (direct sponsorships bought on /advertise).
 *
 *   MCA.sponsor.render(box, banner, {preview})  draw one banner into a box
 *   MCA.sponsor.fill(place, boxes)              fetch banners for "download" or "rewarded",
 *                                               fill the boxes that fit, resolve the unused boxes
 *
 * Each box says which shape fits it with data-sponsor-shape="wide" or "rect".
 * The server picks and shuffles the banners; nothing here weighs them.
 * An impression counts once the banner is at least half on screen for a second
 * while the visitor is looking at the page; the server also drops repeats.
 * Clicks go through the server's /r/<id> redirect, which counts them.
 */
(function () {
  "use strict";

  window.MCA = window.MCA || {};

  function esc(text) {
    return String(text == null ? "" : text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function api() { return window.MCA.api && window.MCA.api.sponsors; }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (e) { reject(e); }
      area.remove();
    });
  }

  /** Draw a banner. With {preview: true} nothing is counted and the link goes nowhere. */
  function render(box, banner, opts) {
    opts = opts || {};
    box.classList.remove("ad-house", "ad-live");
    box.classList.add("ad-sponsor");
    var href = opts.preview ? "#" : banner.href;
    box.innerHTML =
      '<span class="ad-label">Sponsored</span>' +
      '<div class="sp-banner">' +
      '<a class="sp-img" href="' + esc(href) + '" target="_blank" rel="sponsored noopener" title="' + esc(banner.title) + '">' +
      '<img src="' + esc(banner.image) + '" alt="' + esc(banner.title) + '" width="' + (banner.width || "") +
      '" height="' + (banner.height || "") + '" loading="lazy" decoding="async"></a>' +
      (banner.serverIp
        ? '<div class="sp-meta"><span>Server IP</span><span class="sp-ip"><span>' + esc(banner.serverIp) +
          '</span><button type="button" data-copy-ip>Copy IP</button></span></div>'
        : "") +
      "</div>";
    if (opts.preview) box.querySelector(".sp-img").addEventListener("click", function (e) { e.preventDefault(); });
    var copy = box.querySelector("[data-copy-ip]");
    if (copy) {
      copy.addEventListener("click", function () {
        if (!opts.preview && api()) api().copied(banner.id);  // the server counts one per visitor
        copyText(banner.serverIp).then(function () {
          copy.textContent = "Copied"; copy.classList.add("done");
          setTimeout(function () { copy.textContent = "Copy IP"; copy.classList.remove("done"); }, 1800);
        }, function () {
          var sel = window.getSelection(), range = document.createRange();  // clipboard blocked: select it instead
          range.selectNodeContents(copy.previousElementSibling); sel.removeAllRanges(); sel.addRange(range);
        });
      });
    }
    if (!opts.preview) watch(box, banner.id);
  }

  // -- impressions -------------------------------------------------------------------------
  var queue = [], flushTimer = 0, counted = {};
  function queueSeen(id) {
    if (counted[id]) return;
    counted[id] = true;
    queue.push(id);
    clearTimeout(flushTimer);
    flushTimer = setTimeout(function () {
      var ids = queue.splice(0, 6);
      if (ids.length && api()) api().seen(ids);
    }, 400);
  }
  function looking() {
    var a = window.MCA.attention;
    return a ? a.active() : !document.hidden;
  }
  function watch(box, id) {
    if (typeof IntersectionObserver !== "function") { if (looking()) queueSeen(id); return; }
    var timer = 0;
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        clearTimeout(timer);
        if (entry.intersectionRatio < 0.5) return;
        timer = setTimeout(function check() {
          if (looking()) { queueSeen(id); seen.disconnect(); }
          else timer = setTimeout(check, 1000);
        }, 1000);
      });
    }, { threshold: [0, 0.5] });
    seen.observe(box);
  }

  /** Fill the boxes that fit; resolves the boxes left empty (for the normal ads). */
  function fill(place, boxes) {
    boxes = Array.prototype.slice.call(boxes || []);
    if (!boxes.length || !api() || !api().live) return Promise.resolve(boxes);
    return api().serve(place, Math.min(6, boxes.length)).then(function (data) {
      var banners = (data && data.banners) || [];
      var left = [];
      boxes.forEach(function (box) {
        var shape = box.getAttribute("data-sponsor-shape") || "wide";
        var pick = -1;
        for (var i = 0; i < banners.length; i++) { if (banners[i].shape === shape) { pick = i; break; } }
        if (pick < 0) { left.push(box); return; }
        render(box, banners.splice(pick, 1)[0]);
      });
      return left;
    }, function () { return boxes; });
  }

  window.MCA.sponsor = { render: render, fill: fill, copyText: copyText, esc: esc };
})();

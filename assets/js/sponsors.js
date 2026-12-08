/*
 * Sponsor banners (direct sponsorships bought on /advertise).
 *
 *   MCA.sponsor.render(box, banner, {preview})  draw one banner into a box
 *   MCA.sponsor.fill(place, boxes)              fetch banners for "download" or "rewarded" (unlock page),
 *                                               fill the boxes that fit, resolve the unused boxes
 *
 * Each box says which shape fits it with data-sponsor-shape="wide" or "rect".
 * The server picks and shuffles the banners; nothing here weighs them.
 * An impression counts once the banner is at least half on screen for a second
 * while the visitor is looking at the page; the server also drops repeats.
 * Clicks go through the server's /r/<id> redirect, which counts them.
 *
 * Video banners (short, wide, muted MP4 / WebM) loop silently and play only while at
 * least half on screen and the tab is visible; with "reduce motion" on they wait for a
 * click on their play button.  Every video has a pause button, and if it can't be played
 * the banner falls back to its name as a plain link.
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

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /** On-page size in CSS pixels: sharp 2x files (1456x180, 600x500) show at the standard size. */
  function shown(banner) {
    var w = banner.width || 0, h = banner.height || 0, sharp = w > 900 || h > 300;
    return { w: sharp ? Math.round(w / 2) : w, h: sharp ? Math.round(h / 2) : h };
  }

  /** The picture or video inside the banner link. */
  function media(banner) {
    var d = shown(banner), size = d.w ? ' width="' + d.w + '" height="' + d.h + '"' : "";
    if (banner.media !== "video") {
      return '<img src="' + esc(banner.image) + '" alt="' + esc(banner.title) + '"' + size + ' loading="lazy" decoding="async">';
    }
    return '<video muted loop playsinline disablepictureinpicture disableremoteplayback preload="metadata"' + size +
      ' aria-label="' + esc(banner.title) + '"><source src="' + esc(banner.image) + '"' +
      (banner.type ? ' type="' + esc(banner.type) + '"' : "") + "></video>";
  }

  /** Muted loop that plays only while it can be seen; a button pauses it for good. */
  function wireVideo(box, banner) {
    var video = box.querySelector("video"), btn = box.querySelector("[data-sp-play]");
    if (!video) return;
    video.muted = true;  // some browsers ignore the attribute when set through innerHTML
    var held = reducedMotion(), visible = false;
    function label() {
      var playing = !video.paused;
      btn.setAttribute("aria-label", playing ? "Pause video" : "Play video");
      btn.setAttribute("title", playing ? "Pause" : "Play");
      btn.classList.toggle("paused", !playing);
    }
    function sync() {
      if (!video.isConnected) { document.removeEventListener("visibilitychange", sync); return; }
      if (visible && !held && !document.hidden) {
        var p = video.play();
        if (p && p.catch) p.catch(function () { held = true; label(); });  // autoplay refused: wait for a click
      } else if (!video.paused) video.pause();
    }
    btn.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      held = !video.paused;
      if (!held) visible = true;
      sync();
    });
    video.addEventListener("play", label);
    video.addEventListener("pause", label);
    video.querySelector("source").addEventListener("error", function () {  // can't be played here: show the name instead
      var link = box.querySelector(".sp-img");
      link.classList.add("sp-fallback");
      link.innerHTML = "<span>" + esc(banner.title) + "</span>";
      btn.remove();
    });
    if (typeof IntersectionObserver === "function") {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].intersectionRatio >= 0.5; sync();
      }, { threshold: [0, 0.5] }).observe(video);
    } else visible = true;
    document.addEventListener("visibilitychange", sync);
    label(); sync();
  }

  /** Draw a banner. With {preview: true} nothing is counted and the link goes nowhere. */
  function render(box, banner, opts) {
    opts = opts || {};
    box.classList.remove("ad-house", "ad-live");
    box.classList.add("ad-sponsor");
    var href = opts.preview ? "#" : banner.href, video = banner.media === "video";
    var d = shown(banner);
    box.innerHTML =
      '<div class="sp-banner">' +
      '<div class="sp-unit"' + (d.w ? ' style="width:' + d.w + 'px"' : "") + '>' +
      '<span class="ad-label">Sponsored</span>' +
      '<div class="sp-media' + (video ? " is-video" : "") + '">' +
      '<a class="sp-img" href="' + esc(href) + '" target="_blank" rel="sponsored noopener" title="' + esc(banner.title) + '">' +
      media(banner) + "</a>" +
      (video ? '<button type="button" class="sp-play" data-sp-play aria-label="Pause video"><i></i></button>' : "") +
      "</div></div>" +
      (banner.serverIp
        ? '<div class="sp-meta"><span>Server IP</span><span class="sp-ip"><span>' + esc(banner.serverIp) +
          '</span><button type="button" data-copy-ip>Copy IP</button></span></div>'
        : "") +
      "</div>";
    if (opts.preview) box.querySelector(".sp-img").addEventListener("click", function (e) { e.preventDefault(); });
    if (video) wireVideo(box, banner);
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
    return api().serve(place, 6).then(function (data) {  // a mix of shapes, so every box can find one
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

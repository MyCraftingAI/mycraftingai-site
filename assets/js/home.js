/* Home page interactions: pixel workbench, example runs, app tour, Coin calculator, pricing. */
(function () {
  "use strict";

  var DATA = window.MCA_PLANS || { plans: [], features: {} };
  var cfg = window.MCA_CONFIG || {};
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return window.MCA.formatTokens(n); }

  /* ================================================== pixel workbench */
  /* Workbench sprites (16 x 16, "." = transparent). The active theme from the
     admin panel picks one; Classic shows the MyCraftingAI app icon. */
  var SEASON_ART = {
    classic: {
      file: "mycraftingai.png",
      colors: { B: "#4f63f5", L: "#6376ff", H: "#8aa0ff", D: "#3342c2", k: "#1a1f5c", W: "#ffffff", e: "#dfe4ff", c: "#a9b6ff" },
      art: [
        "..kkkkkkkkkkkk..",
        ".kHHHHHHHHHHHHk.",
        "kLBBBBBBBBBBBBDk",
        "kLBBBBBWWBBBBBDk",
        "kLBBBBBWeBBBBBDk",
        "kLBBBBBWWBBBBBDk",
        "kLBBBBBWeBBBBBDk",
        "kLBWWWWccWWWWBDk",
        "kLBWeWeccWeWeBDk",
        "kLBBBBBWWBBBBBDk",
        "kLBBBBBWeBBBBBDk",
        "kLBBBBBWWBBBBBDk",
        "kLBBBBBWeBBBBBDk",
        "kLBBBBBBBBBBBBDk",
        ".kDDDDDDDDDDDDk.",
        "..kkkkkkkkkkkk.."
      ]
    },
    halloween: {
      file: "jack_o_lantern.png",
      colors: { s: "#3e7a2a", S: "#2a5a1c", o: "#ff8a1a", O: "#e0650a", d: "#a8440a", D: "#6e2a06", y: "#ffd23f", Y: "#fff1a8", k: "#1a0d05" },
      art: [
        "................",
        ".......SS.......",
        "........sS......",
        "....DOOssOOD....",
        "..DOOooOOooOOD..",
        ".DOooooOOoooooD.",
        ".OooyooOOooyooO.",
        "DOoyyyoOOoyyyooD",
        "DOyYYYyOOyYYYyoD",
        "DOoooooOOoooooOD",
        "DOoyoyyyyyyoyooD",
        "DOoyyyYYYYyyyooD",
        ".DOooyykkyyooOD.",
        ".DdOoooOOooooOd.",
        "..DdOOOOOOOOdD..",
        "....DDDDDDDD...."
      ]
    },
    black_friday: {
      file: "sale_tag.png",
      colors: { k: "#2a2008", g: "#e8b92f", G: "#b8891a", l: "#ffe27a", w: "#ffffff", d: "#111111", s: "#8a8a8a" },
      art: [
        "................",
        "................",
        "................",
        "...ss...........",
        "..s.kkkkkkkkkkk.",
        ".s.kglllllllllk.",
        ".skggggddggdggk.",
        ".ksggggddgdgggk.",
        "kggkgggggdggggk.",
        ".ksgggggdgddggk.",
        "..kggggdggddggk.",
        "...kgGGGGGGGGGk.",
        "....kkkkkkkkkkk.",
        "................",
        "................",
        "................"
      ]
    },
    cyber_monday: {
      file: "power_bolt.png",
      colors: { c: "#14c8e0", C: "#0b8ea1", l: "#a6f3fb", w: "#ffffff", p: "#ec4899", P: "#9d174d", k: "#06222a" },
      art: [
        ".........kkkkk..",
        "........kclwck..",
        ".......kcllck...",
        "......kcllck....",
        ".....kcllck.....",
        "....kcllcCkkkk..",
        "...kcllllllwck..",
        "..kclllllllck...",
        "..kkkkCcllck....",
        "......kcllk..p..",
        ".....kcllk..ppp.",
        "....kclck....p..",
        "...kclck..p.....",
        "..kcCk...ppp....",
        "..kkk.....p.....",
        "................"
      ]
    },
    autumn: {
      file: "maple_leaf.png",
      colors: { r: "#d9622b", R: "#a8401a", o: "#f0a23a", y: "#ffd27a", b: "#6e3a14", k: "#3a1a08" },
      art: [
        ".......k........",
        "......kok.......",
        "..k...kok...k...",
        "..kok.krok.kok..",
        "...kokrrrokok...",
        ".kkkorrbrrook...",
        "kooorrrbrrrrok..",
        ".korrrrbrrrrook.",
        "..korRrbrRrrk...",
        "...kRRrbrRRk....",
        "..kRRRrbrRRRk...",
        ".kkkkkRbRkkkk...",
        "......kbk.......",
        ".......bk.......",
        ".......b........",
        "................"
      ]
    },
    christmas: {
      file: "snowy_tree.png",
      colors: { y: "#ffd23f", Y: "#fff1a8", g: "#2fae66", G: "#1f6b34", w: "#f4f8ff", W: "#cfe3ff", r: "#d93a3a", b: "#4da3e8", t: "#7a4a24", T: "#5a3418" },
      art: [
        ".......Yy.......",
        "......yYYy......",
        ".......yy.......",
        ".......Gg.......",
        "......wwwg......",
        ".....GggrgG.....",
        "....wwwwwwgG....",
        "....GgbgggggG...",
        "...wwwwwwwwgG...",
        "...GggggrggbgG..",
        "..wwwwwwwwwwwgG.",
        "..GgrggbgggrgggG",
        ".......tT.......",
        ".W.....tT....W..",
        "wwwWwwwwwwwwWwww",
        "WWWWWWWWWWWWWWWW"
      ]
    },
    winter: {
      file: "snowman.png",
      colors: { w: "#f4f8ff", W: "#b8cfe8", k: "#1c2433", o: "#f08a24", r: "#d93a3a", R: "#9e2626", h: "#2a2f3a", b: "#7a4a24", f: "#9ccbf3" },
      art: [
        "..f.....hhh...f.",
        "......hhhhh.....",
        ".....hhhhhhh....",
        "......wwwww...f.",
        ".f...wkwwkW.....",
        ".....wwoowW.....",
        "......wwwW......",
        ".....RrrrrrR....",
        "....wwwRwwwWb...",
        "..b.wwwrkwwWb.f.",
        "...bwwwwwwwWb...",
        ".f..wwwwkwwW....",
        "...wwwwwwwwwW...",
        "...wwwwwkwwwW...",
        "....WwwwwwwW....",
        "..WWWWWWWWWWWW.."
      ]
    },
    new_year: {
      file: "firework.png",
      colors: { p: "#9b5cf6", P: "#c9a9ff", y: "#e8b92f", Y: "#fff1a8", w: "#ffffff", c: "#14c8e0", r: "#e64a86" },
      art: [
        ".......y........",
        "..p....y....c...",
        "...p...Y...c....",
        "....P..y..c.....",
        ".y...P.Y.c...r..",
        "..y...PwPc..r...",
        "...yYYwwwYYrr...",
        "yyyYYwwYwwYYyyy.",
        "...rrYwwwYYyy...",
        "..r...cwPP..y...",
        ".r...c.Y.P...y..",
        "....c..y..P.....",
        "...c...Y...p....",
        "..c....y....p...",
        ".......y........",
        "................"
      ]
    },
    valentines: {
      file: "heart.png",
      colors: { k: "#4a0e24", r: "#e64a86", R: "#b8305e", p: "#f59bbe", w: "#ffffff" },
      art: [
        "................",
        "................",
        "..kkkk....kkkk..",
        ".krrrrk..krrrrk.",
        "krwprrrkkrrrrrRk",
        "krpprrrrrrrrrrRk",
        "krprrrrrrrrrrrRk",
        "krrrrrrrrrrrrrRk",
        ".krrrrrrrrrrrRk.",
        "..krrrrrrrrrRk..",
        "...krrrrrrrRk...",
        "....krrrrrRk....",
        ".....krrrRk.....",
        "......krRk......",
        ".......kk.......",
        "................"
      ]
    },
    spring: {
      file: "tulip.png",
      colors: { p: "#f48fb1", P: "#d6457c", l: "#ffd0e0", g: "#3fbf7f", G: "#2a8a5a", y: "#ffd23f", k: "#4a1a2c" },
      art: [
        "................",
        ".....k.kk.k.....",
        "....kpkllkpk....",
        "....kplplppk....",
        "....kppplppk....",
        "....kPpppppk....",
        ".....kPPPPk.....",
        "......kGgk......",
        "..kk...gG...kk..",
        "..kgk..gG..kgk..",
        "...kgk.gG.kgk...",
        "....kgkgGkgk....",
        ".....kgggGk.....",
        "......kgGk......",
        ".......gG.......",
        "................"
      ]
    },
    easter: {
      file: "easter_egg.png",
      colors: { k: "#3a2a5a", v: "#a78bfa", V: "#7458d6", y: "#fde047", Y: "#e0b800", w: "#ffffff", p: "#f59bbe", g: "#8fe0b5" },
      art: [
        "................",
        "......kkkk......",
        ".....kwvvvk.....",
        "....kwvvvvVk....",
        "....kvvvvvVk....",
        "...kyyyyyyyYk...",
        "...kpypypypYk...",
        "...kvvvvvvvVk...",
        "...kggggggggk...",
        "...kvgvvgvvVk...",
        "...kvvvvvvvVk...",
        "...kyyyyyyyYk...",
        "....kvvvvvVk....",
        "....kVvvvVVk....",
        ".....kkkkkk.....",
        "................"
      ]
    },
    summer: {
      file: "watermelon.png",
      colors: { r: "#f25c6b", R: "#c93a4a", k: "#2a1418", g: "#3fbf7f", G: "#2a8a5a", w: "#e8f8e0", d: "#1a0a0e", y: "#ffd27a" },
      art: [
        "................",
        "................",
        "................",
        "kkkkkkkkkkkkkkkk",
        "krrrrrrrrrrrrrRk",
        ".krrdrrrrrdrrRk.",
        ".krrrrrrdrrrrRk.",
        "..krrdrrrrrdRk..",
        "..krrrrrrrrrRk..",
        "...krrrdrrrRk...",
        "...kwwwwwwwwk...",
        "....kgggggGk....",
        ".....kGGGGk.....",
        "......kkkk......",
        "................",
        "................"
      ]
    }
  };

  function workbench() {
    var grid = $("#pixel-grid");
    if (!grid) return;
    var SIZE = 16;
    // Extra swatches when a sprite uses fewer than ten colours.
    var EXTRA_COLOURS = ["#ffffff", "#1a1a22", "#5e5e5e", "#9c6b3c", "#3dd68c", "#8aa0ff", "#f2555a", "#f5b74a", "#4f63f5", "#b79cff"];
    var PALETTE = EXTRA_COLOURS;
    var pixels = [];
    var colour = PALETTE[0];
    var season = "";      // theme whose sprite is on the canvas
    var dirty = false;    // the visitor painted: don't swap their drawing away
    var tool = "pencil";
    var mirror = false;
    var painting = false;
    var erasing = false;

    function activeTheme() {
      var theme = document.documentElement.getAttribute("data-theme") || "classic";
      return SEASON_ART[theme] ? theme : "classic";
    }

    /** The sprite for the active theme (the MyCraftingAI icon for Classic). */
    function sprite() {
      var spec = SEASON_ART[activeTheme()];
      var used = [], art = [];
      spec.art.forEach(function (row) {
        for (var x = 0; x < SIZE; x++) {
          var c = row.charAt(x) === "." ? null : spec.colors[row.charAt(x)];
          art.push(c || null);
          if (c && used.indexOf(c) < 0) used.push(c);
        }
      });
      // Swatches: the sprite's own colours, most-used first, topped up to ten.
      used.sort(function (a, b) {
        return art.filter(function (c) { return c === b; }).length - art.filter(function (c) { return c === a; }).length;
      });
      PALETTE = used.concat(EXTRA_COLOURS.filter(function (c) { return used.indexOf(c) < 0; })).slice(0, 10);
      return art;
    }

    function fileName() {
      var spec = SEASON_ART[activeTheme()];
      return spec.file;
    }

    for (var i = 0; i < SIZE * SIZE; i++) {
      var cell = document.createElement("div");
      cell.className = "px";
      cell.dataset.i = i;
      grid.appendChild(cell);
    }
    var cells = $$(".px", grid);

    function render() {
      cells.forEach(function (cell, index) { cell.style.background = pixels[index] || ""; });
      ["#preview-hand", "#preview-1x", "#preview-2x", "#preview-4x"].forEach(function (id) {
        var canvas = $(id);
        if (!canvas) return;
        var ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, SIZE, SIZE);
        pixels.forEach(function (c, index) {
          if (!c) return;
          ctx.fillStyle = c;
          ctx.fillRect(index % SIZE, Math.floor(index / SIZE), 1, 1);
        });
      });
    }

    function put(index, value) {
      pixels[index] = value;
      if (mirror) {
        var x = index % SIZE, y = Math.floor(index / SIZE);
        pixels[y * SIZE + (SIZE - 1 - x)] = value;
      }
    }

    function flood(index, value) {
      var target = pixels[index] || null;
      if (target === value) return;
      var stack = [index];
      while (stack.length) {
        var at = stack.pop();
        if ((pixels[at] || null) !== target) continue;
        pixels[at] = value;
        var x = at % SIZE, y = Math.floor(at / SIZE);
        if (x > 0) stack.push(at - 1);
        if (x < SIZE - 1) stack.push(at + 1);
        if (y > 0) stack.push(at - SIZE);
        if (y < SIZE - 1) stack.push(at + SIZE);
      }
    }

    function apply(target) {
      if (!target || !target.classList.contains("px")) return;
      var index = Number(target.dataset.i);
      var value = erasing || tool === "eraser" ? null : colour;
      if (tool === "fill" && !erasing) flood(index, value);
      else put(index, value);
      dirty = true;
      render();
    }

    grid.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    var held = null;  // a finger's first pixel waits: a swipe up or down scrolls the page instead
    grid.addEventListener("pointerdown", function (e) {
      painting = true;
      erasing = e.button === 2;
      grid.setPointerCapture(e.pointerId);
      var first = document.elementFromPoint(e.clientX, e.clientY);
      if (e.pointerType === "touch") held = { pixel: first, x: e.clientX, y: e.clientY };
      else apply(first);
    });
    grid.addEventListener("pointermove", function (e) {
      if (!painting || tool === "fill") return;
      if (held) {
        if (Math.abs(e.clientX - held.x) <= Math.abs(e.clientY - held.y)) return;
        apply(held.pixel);
        held = null;
      }
      apply(document.elementFromPoint(e.clientX, e.clientY));
    });
    ["pointerup", "pointercancel"].forEach(function (ev) {
      grid.addEventListener(ev, function () {
        if (held && ev === "pointerup") apply(held.pixel);
        held = null;
        painting = false;
        erasing = false;
      });
    });

    function setTool(name) {
      if (name === "mirror") {
        mirror = !mirror;
        $('[data-tool="mirror"]').setAttribute("aria-pressed", String(mirror));
        return;
      }
      tool = name;
      $$("[data-tool]").forEach(function (b) {
        if (b.dataset.tool !== "mirror") b.setAttribute("aria-pressed", String(b.dataset.tool === name));
      });
    }
    $$("[data-tool]").forEach(function (b) { b.addEventListener("click", function () { setTool(b.dataset.tool); }); });
    $('[data-action="reset"]').addEventListener("click", function () { load(); });

    var palette = $("#palette");
    function buildPalette() {
      $$(".swatch", palette).forEach(function (s) { s.remove(); });
      PALETTE.slice().reverse().forEach(function (c) {
        var sw = document.createElement("button");
        sw.type = "button";
        sw.className = "swatch";
        sw.style.background = c;
        sw.title = c;
        sw.setAttribute("aria-label", "Colour " + c);
        sw.setAttribute("aria-pressed", String(c === colour));
        sw.addEventListener("click", function () {
          colour = c;
          if (tool === "eraser") setTool("pencil");
          $$(".swatch", palette).forEach(function (s) { s.setAttribute("aria-pressed", String(s === sw)); });
        });
        palette.insertBefore(sw, palette.firstChild);
      });
    }

    /** Put the active theme's sprite on the canvas (file name and swatches too). */
    function load() {
      season = activeTheme();
      pixels = sprite();
      colour = PALETTE[0];
      dirty = false;
      var title = $(".bench-title b");
      if (title) title.textContent = fileName();
      grid.setAttribute("aria-label", "16 by 16 pixel canvas: " + fileName().replace(/\.png$/, "").replace(/_/g, " "));
      buildPalette();
      render();
    }

    // The admin switched the theme (or the fresh answer differs from the cache).
    document.addEventListener("mca:look", function () {
      if (activeTheme() !== season && !dirty) load();
    });

    document.addEventListener("keydown", function (e) {
      if (/input|textarea|select/i.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
      var map = { p: "pencil", e: "eraser", f: "fill", m: "mirror" };
      var name = map[e.key.toLowerCase()];
      if (name && grid.getBoundingClientRect().top < innerHeight) setTool(name);
    });

    load();
  }

  var STILL = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ======================================================= game test */
  /* Four points, three short films of the app's own test game. A point gets its
     tick at the moment the film shows it working; then the next film starts, until
     the visitor picks a point - that one repeats. */
  function gameTest() {
    var host = $("#play");
    if (!host) return;
    var screen = $(".play-screen", host), video = $("video", screen), still = $("img", screen);
    var points = $$(".play-point", host), toggle = $(".play-toggle", host), count = $("#play-count");
    var FILMS = "assets/game/";
    var index = 0, picked = false, seen = false, paused = STILL, raf = 0, wanted = "";

    function num(point, name) { return Number(point.dataset[name]); }
    function tally() {
      var done = points.filter(function (p) { return p.classList.contains("done"); }).length;
      count.textContent = done ? done + " of " + points.length + (done === 1 ? " works" : " work") : "playing now";
      count.classList.toggle("all", done === points.length);
    }
    function button() {
      toggle.classList.toggle("paused", paused);
      toggle.setAttribute("aria-label", paused ? "Play the film" : "Pause the film");
    }
    function play() {
      if (paused || !seen || document.hidden) return;
      var going = video.play();
      if (going && going.catch) going.catch(function (e) { if (e && e.name === "NotAllowedError") { paused = true; button(); } });
    }
    function open(i) {
      index = i;
      var point = points[i], film = point.dataset.film;
      points.forEach(function (p) {
        if (p === point) p.setAttribute("aria-current", "true"); else p.removeAttribute("aria-current");
        $(".play-time", p).style.setProperty("--p", 0);
      });
      still.alt = "In the test game: " + $("b", point).textContent;
      if (wanted !== film) {  // another film: its first picture stays under it until it runs
        wanted = film;
        video.classList.remove("on");
        still.src = FILMS + film + ".webp";
        video.src = FILMS + film + ".mp4";
      }
      function start() {
        if (points[index] !== point) return;
        if (Math.abs(video.currentTime - num(point, "from")) > 0.05) video.currentTime = num(point, "from");
        play();
      }
      if (video.readyState >= 1) start();
      else video.addEventListener("loadedmetadata", start, { once: true });
      if (seen && !paused) video.load();
    }
    function tick() {
      raf = 0;
      var point = points[index], from = num(point, "from"), to = Math.min(num(point, "to"), video.duration || 1e9);
      var t = video.currentTime;
      if (t >= from - 0.1 && wanted === point.dataset.film) {
        $(".play-time", point).style.setProperty("--p", Math.max(0, Math.min(1, (t - from) / (to - from))).toFixed(4));
        if (t >= num(point, "at") && !point.classList.contains("done")) { point.classList.add("done"); tally(); }
        if (t >= to - 0.06 || video.ended) {
          if (picked) { video.currentTime = from; play(); }
          else open((index + 1) % points.length);
        }
      }
      if (!video.paused || video.ended) raf = requestAnimationFrame(tick);
    }
    video.addEventListener("playing", function () {
      video.classList.add("on");
      if (!raf) raf = requestAnimationFrame(tick);
    });
    video.addEventListener("ended", function () { if (!raf) raf = requestAnimationFrame(tick); });
    video.addEventListener("error", function () { video.classList.remove("on"); });

    points.forEach(function (point, i) {
      point.addEventListener("click", function () {
        picked = true;
        paused = false;
        button();
        open(i);
        if (video.readyState >= 1) play();
      });
    });
    toggle.addEventListener("click", function () {
      paused = !paused;
      button();
      if (paused) video.pause();
      else if (!wanted) open(index);
      else play();
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden) video.pause(); else play(); });
    button();
    if (STILL || !("IntersectionObserver" in window)) return;  // pictures and ticks as they are; the button still plays

    var begun = false;
    new IntersectionObserver(function (entries) {
      seen = entries[entries.length - 1].isIntersecting;
      if (!seen) { video.pause(); return; }
      if (!begun) {
        begun = true;
        points.forEach(function (p) { p.classList.remove("done"); });
        tally();
        open(0);
      } else play();
    }, { threshold: 0.35 }).observe(screen);
  }

  /* ======================================= Try GUI next to the game */
  function peek() {
    var box = $("#peek");
    if (!box) return;
    var input = $("input", box);
    function set(value) { box.style.setProperty("--pos", value + "%"); }
    input.addEventListener("input", function () { set(input.value); });
    set(input.value);
    if (STILL || !("IntersectionObserver" in window)) return;
    // Once, when it comes into view: a short swing shows that the line can be dragged.
    var touched = false;
    ["pointerdown", "keydown"].forEach(function (name) { input.addEventListener(name, function () { touched = true; }); });
    var watch = new IntersectionObserver(function (entries) {
      if (!entries[entries.length - 1].isIntersecting) return;
      watch.disconnect();
      var begin = performance.now() + 350, LENGTH = 1700;
      requestAnimationFrame(function step(now) {
        if (touched) return;
        var t = Math.max(0, Math.min(1, (now - begin) / LENGTH));
        var value = 50 + Math.sin(t * Math.PI * 2) * 17 * (1 - t * 0.35);
        input.value = String(value);
        set(value);
        if (t < 1) requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    watch.observe(box);
  }

  /* ============================================================ tour */
  function tour() {
    var img = $("#tour-img");
    if (!img) return;
    var tabs = $$(".tour-tab"), notes = $$(".tour-note"), panel = $("#tour-panel");
    var loaded = {};
    function preload(tab) {
      var url = tab && tab.dataset.shot;
      if (!url || loaded[url]) return;
      loaded[url] = true;
      new Image().src = url;
    }
    function select(tab, focus) {
      if (tab.getAttribute("aria-selected") === "true") return;
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
      });
      var name = tab.id.replace("tab-", "");
      notes.forEach(function (n) { n.hidden = n.dataset.note !== name; });
      panel.setAttribute("aria-labelledby", tab.id);
      if (focus) tab.focus({ preventScroll: true });
      // Only the row of names moves (phones), never the page.
      var row = tab.parentNode, left = tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
      row.scrollTo({ left: left, behavior: STILL ? "auto" : "smooth" });
      var next = new Image();
      img.style.opacity = "0";
      next.onload = next.onerror = function () {
        if (tab.getAttribute("aria-selected") !== "true") return;
        img.src = tab.dataset.shot;
        img.alt = tab.dataset.alt;
        img.style.opacity = "1";
      };
      window.setTimeout(function () { next.src = tab.dataset.shot; }, STILL ? 0 : 130);
      preload(tabs[(tabs.indexOf(tab) + 1) % tabs.length]);
    }
    var row = tabs[0].parentNode;
    function edges() {
      row.classList.toggle("more-before", row.scrollLeft > 6);
      row.classList.toggle("more-after", row.scrollWidth - row.clientWidth - row.scrollLeft > 6);
    }
    row.addEventListener("scroll", edges, { passive: true });
    window.addEventListener("resize", edges);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(edges);
    edges();
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab); });
      tab.addEventListener("pointerenter", function () { preload(tab); });
      tab.addEventListener("keydown", function (e) {
        var to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        select(tabs[(to + tabs.length) % tabs.length], true);
      });
    });
  }

  /* ======================================================= versions */
  /* data/versions.json comes from the app itself (scripts/export_versions.py), so
     this table is exactly what the New project page offers. */
  function versionTable() {
    var host = $("#version-table");
    if (!host || !window.fetch) return;
    fetch("data/versions.json?" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (data) {
      var order = ["neoforge", "forge", "fabric"];
      var loaders = order.map(function (id) {
        return (data.loaders || []).filter(function (l) { return l.id === id && l.count; })[0];
      }).filter(Boolean);
      var all = [];
      loaders.forEach(function (l) { l.versions.forEach(function (v) { if (all.indexOf(v.minecraft) < 0) all.push(v.minecraft); }); });
      if (!loaders.length || !all.length) return;
      function parts(v) { return v.split(".").map(Number); }
      all.sort(function (a, b) {
        var x = parts(a), y = parts(b);
        for (var i = 0; i < 3; i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
        return 0;
      });
      var tickSvg = '<svg aria-hidden="true"><use href="#tick"/></svg>';
      host.innerHTML = '<table class="vx"><caption class="sr-only">Minecraft versions each loader can be used with</caption>' +
        '<colgroup><col class="name">' + all.map(function () { return "<col>"; }).join("") + "</colgroup><thead><tr><td></td>" +
        all.map(function (v, i) { return '<th scope="col" data-v="' + i + '"><span>' + esc(v) + "</span></th>"; }).join("") + "</tr></thead><tbody>" +
        loaders.map(function (l) {
          var has = l.versions.map(function (v) { return v.minecraft; });
          return '<tr><th scope="row">' + esc(l.label) + "</th>" + all.map(function (v, i) {
            var on = has.indexOf(v) >= 0;
            return "<td" + (on ? ' class="on"' : "") + ' data-v="' + i + '" title="' + esc(l.label + " " + v + (on ? "" : ": not available")) + '"><span class="slot">' +
              (on ? tickSvg : "") + '</span><span class="sr-only">' + (on ? "yes" : "no") + "</span></td>";
          }).join("") + "</tr>";
        }).join("") + "</tbody></table>";
      host.parentNode.classList.add("has-table");
      var short = $("#version-short");
      if (short) {
        short.innerHTML = loaders.map(function (l) {
          return "<div><dt>" + esc(l.label) + "</dt><dd>" + esc(l.oldest) + " &ndash; " + esc(l.newest) + "</dd></div>";
        }).join("");
      }
      var hot = null;
      host.addEventListener("pointerover", function (e) {
        var cell = e.target.closest("[data-v]");
        var next = cell ? $('thead [data-v="' + cell.dataset.v + '"]', host) : null;
        if (next === hot) return;
        if (hot) hot.classList.remove("hot");
        if (next) next.classList.add("hot");
        hot = next;
      });
    }).catch(function () { /* offline: the short list below stays */ });
  }

  /* ================================================= live catalogue */
  /* plans.js is the built-in copy; the live catalogue (admin panel "Plans &
     pricing") replaces it as soon as /v1/public/pricing answers. */
  function normalise(data) {
    var features = data.features || {};
    if (!Array.isArray(features)) {
      features = Object.keys(features).map(function (id) { return { id: id, label: features[id] }; });
    }
    return { plans: data.plans || [], features: features, topup: data.topup || {}, yearly: data.yearly || null,
             coins: data.coins || null };
  }
  DATA = normalise(DATA);
  function planById(id) { return DATA.plans.filter(function (p) { return p.id === id; })[0]; }
  function money(cents) { return "$" + (Math.round(cents) / 100).toFixed(2); }
  function esc(text) { return window.MCA.escapeHtml(String(text == null ? "" : text)); }
  function monthlyOf(plan) { return plan.period === "month" ? plan.monthlyCoins : null; }
  function dollars(value) { return "$" + Number(value).toFixed(2); }
  /** ``2,000`` / ``26,400`` / ``12.5`` - an amount of Coins. */
  function coinsFmt(n) { return Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 }); }

  /* ================================================== yearly billing */
  /* Yearly = monthly price x 12, minus the yearly discount (10%), with the 12
     months of Coins plus a bonus (10%). The live catalogue sends the server's
     own terms per plan (``plan.yearly``, null when it's off); the built-in
     plans.js copy is priced here with the same rule. */
  var BILLING = "month";
  try {
    if (/[?&]billing=year/.test(location.search) || localStorage.getItem("mca.billing") === "year") BILLING = "year";
  } catch (e) { /* storage blocked: monthly */ }

  function yearlyConfig() {
    var y = DATA.yearly || {};
    return { enabled: y.enabled !== false,
             discountPercent: y.discountPercent != null ? Number(y.discountPercent) : 10,
             bonusCoinsPercent: y.bonusCoinsPercent != null ? Number(y.bonusCoinsPercent) : 10 };
  }
  function yearlyOf(plan) {
    if (!plan || plan.period !== "month" || !plan.price) return null;
    if (plan.yearly !== undefined) return plan.yearly;
    var y = yearlyConfig();
    if (!y.enabled) return null;
    var fullCents = Math.round(plan.price * 100) * 12;
    var priceCents = Math.round(fullCents * (100 - y.discountPercent) / 100);
    var baseCoins = plan.monthlyCoins * 12;
    var coins = Math.round(baseCoins * (100 + y.bonusCoinsPercent) / 100);
    return { price: priceCents / 100, priceCents: priceCents, fullPriceCents: fullCents,
             savingsCents: fullCents - priceCents, discountPercent: y.discountPercent,
             perMonthCents: Math.round(priceCents / 12), coins: coins, baseCoins: baseCoins,
             bonusCoins: coins - baseCoins, bonusCoinsPercent: y.bonusCoinsPercent };
  }
  function yearlyAvailable() { return DATA.plans.some(function (p) { return !!yearlyOf(p); }); }
  /** The billing period the visitor is looking at: "month" or "year". */
  function billing() { return BILLING === "year" && yearlyAvailable() ? "year" : "month"; }
  /** The plan's yearly terms while yearly billing is shown, else null. */
  function shownYearly(plan) { return billing() === "year" ? yearlyOf(plan) : null; }
  function pct(n) { return String(Math.round(Number(n) * 10) / 10); }

  function syncBillingToggle() {
    var box = $("#billing-toggle");
    var current = billing();
    if (box) {
      box.hidden = !yearlyAvailable();
      $$("[data-billing]", box).forEach(function (b) {
        var on = b.dataset.billing === current;
        b.setAttribute("aria-checked", on ? "true" : "false");
        b.tabIndex = on ? 0 : -1;
      });
      var first = DATA.plans.map(yearlyOf).filter(Boolean)[0];
      var save = $("#billing-save");
      if (save && first) save.textContent = "Save " + pct(first.discountPercent) + "%";
    }
    $$("#billing-facts [data-for]").forEach(function (el) { el.hidden = el.dataset.for !== current; });
  }
  function setBilling(value) {
    BILLING = value === "year" ? "year" : "month";
    try { localStorage.setItem("mca.billing", BILLING); } catch (e) { /* not remembered */ }
    renderPlans();
    renderCompare();
    applyPromo();
    if (calcUpdate) calcUpdate();
  }
  function billingToggle() {
    var box = $("#billing-toggle");
    if (!box) return;
    box.addEventListener("click", function (e) {
      var button = e.target.closest("[data-billing]");
      if (button) setBilling(button.dataset.billing);
    });
    box.addEventListener("keydown", function (e) {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(e.key) < 0) return;
      e.preventDefault();
      setBilling(billing() === "year" ? "month" : "year");
      var on = $('[aria-checked="true"]', box);
      if (on) on.focus();
    });
  }

  /** Customer price that leaves ``priceCents`` after Dodo's fee: (base + fixed) / (1 - percent), half-up. */
  function grossCents(priceCents, t) {
    if (priceCents <= 0) return 0;
    var keep = 1 - Number(t.feePercent) / 100;
    // Work in hundredths of a cent first so 562.5 rounds up like the server's Decimal maths.
    var exact = (priceCents + Math.round(Number(t.feeFixed) * 100)) / keep;
    return Math.floor(Math.round(exact * 100) / 100 + 0.5);
  }

  /** Same formula as the server (app/core/plans.py quote): pack price if it matches, else the base rate. */
  function quote(coins) {
    var t = DATA.topup;
    var baseCents = Math.round(coins / 1000 * Math.round(t.pricePer1000Coins * 100));
    var pack = (t.packs || []).filter(function (p) { return Number(p.coins) === coins; })[0];
    if (pack && pack.totalCents != null) {  // the live catalogue sends the server's own quote
      return { coins: coins, baseCents: pack.baseCents, priceCents: pack.priceCents, feeCents: pack.feeCents,
               totalCents: pack.totalCents, discount: pack.discountPercent || 0, promo: pack.promoPercent || 0 };
    }
    var priceCents = pack ? (pack.priceCents != null ? pack.priceCents : Math.round(pack.price * 100)) : baseCents;
    var promo = Number(t.promoPercent) || 0;  // a running top-up promotion (Live settings)
    if (promo) priceCents = Math.max(1, Math.round(priceCents * (100 - promo) / 100));
    var feeCents = grossCents(priceCents, t) - priceCents;
    var saved = Math.max(0, baseCents - priceCents);
    return { coins: coins, baseCents: baseCents, priceCents: priceCents, feeCents: feeCents,
             totalCents: priceCents + feeCents, discount: baseCents && saved ? Math.round(saved * 100 / baseCents) : 0,
             promo: promo };
  }

  /* ====================================================== calculator */
  /* What a request really cost in our own test projects, in Coins (the page says the
     same numbers next to the sliders). A bigger request is several AI calls: writing, checking every point,
     looking at the game's pictures. */
  var COST = { small: 70, medium: 300, big: 800, texture: 75 };
  var calcUpdate = null;
  function calculator() {
    var inputs = ["small", "medium", "big", "textures"].map(function (id) { return $("#c-" + id); });
    if (!inputs[0]) return;
    var textures = inputs[3];
    var each = [COST.small, COST.medium, COST.big, COST.texture];

    function update() {
      var month = 0;
      inputs.forEach(function (input, i) {
        var value = Number(input.value);
        $('output[for="' + input.id + '"]').textContent = value;
        input.style.setProperty("--fill", value / Number(input.max) * 100 + "%");
        month += value * each[i];
      });
      $("#c-total").textContent = coinsFmt(month);
      var painting = Number(textures.value) > 0;
      var free = planById("free");
      var paid = DATA.plans.filter(function (p) { return p.period === "month" && p.price; })
        .sort(function (a, b) { return a.price - b.price; });
      var meter = $("#c-meter"), fit = null, share = 0, label = "";
      if (free && free.starterCoins && !painting && month <= free.starterCoins) {
        fit = free;
        share = month / free.starterCoins * 100;
        label = "Covered once by the " + coinsFmt(free.starterCoins) + " Coins every new account gets. They don't refill.";
      } else {
        fit = paid.filter(function (p) {
          return monthlyOf(p) >= month && (!painting || p.features.indexOf("textures") !== -1);
        })[0] || null;
        if (fit) {
          share = month / monthlyOf(fit) * 100;
          label = Math.round(share) + "% of the " + coinsFmt(monthlyOf(fit)) + " Coins " + fit.name + " gets every month" +
            (fit.firstMonthCoins ? ", " + coinsFmt(fit.firstMonthCoins) + " in the first one." : ".");
        }
      }
      if (fit) {
        share = Math.max(2, Math.min(100, share));
        meter.style.width = share + "%";
        meter.style.background = share > 92 ? "var(--amber)" : "var(--accent)";
        $("#c-meter-label").textContent = label;
        var fitYear = shownYearly(fit);
        $("#c-plan").textContent = fit.name + (fitYear ? ", " + dollars(fitYear.price) + " a year"
          : fit.price ? ", " + dollars(fit.price) + " a month" : "");
        $("#c-cta").textContent = fit.price ? "See " + fit.name : "Start free";
        $("#c-cta").href = fit.price ? "#plan-" + fit.id : "signup.html";
      } else {
        var biggest = paid[paid.length - 1];
        meter.style.width = "100%";
        meter.style.background = "var(--ruby)";
        $("#c-meter-label").textContent = biggest ? "More than " + biggest.name + "'s " + coinsFmt(monthlyOf(biggest)) +
          " Coins a month. Add Coins when you need them, or talk to us." : "";
        $("#c-plan").textContent = biggest ? biggest.name + " with a top-up" : "Enterprise";
        $("#c-cta").textContent = "See top-ups";
        $("#c-cta").href = "#topup";
      }
    }
    inputs.forEach(function (input) { input.addEventListener("input", update); });
    calcUpdate = update;
    update();
  }

  /* ===================================================== promotions */
  /** The admin's running promotion for ``planId`` (Live settings), or null. */
  function activePromo(planId, yearly) {
    var promo = window.MCA && window.MCA.look && window.MCA.look.promotion;
    if (!promo || !promo.plans) return null;
    if (yearly && promo.yearly === false) return null;  // this sale is for monthly billing only
    var spec = Array.isArray(promo.plans)  // older one-discount shape
      ? (promo.plans.indexOf(planId) >= 0 && promo.code ? { percent: promo.percent, code: promo.code } : null)
      : promo.plans[planId];
    if (!spec || !spec.percent) return null;
    return { percent: spec.percent, code: spec.code || "", label: promo.label || "Sale", terms: promo.terms || "",
             months: promo.months || null };
  }
  function salePrice(price, promo) { return Math.round(price * (100 - promo.percent)) / 100; }

  /** Show sale prices on the cards and in the table (or restore normal prices) for the shown billing period. */
  function applyPromo() {
    syncBillingToggle();
    DATA.plans.forEach(function (plan) {
      var card = document.getElementById("plan-" + plan.id);
      if (!card || !plan.price) return;
      var year = shownYearly(plan);
      var price = year ? year.price : plan.price, unit = year ? "/ year" : "/ month";
      var promo = activePromo(plan.id, !!year);
      var priceBox = card.querySelector(".price");
      var badge = card.querySelector(".sale"), note = card.querySelector(".promo-note");
      if (badge) badge.remove();
      if (note) note.remove();
      if (!promo) {
        priceBox.innerHTML = "<b>" + dollars(price) + "</b><span>" + unit + "</span>";
        return;
      }
      priceBox.innerHTML = "<s>" + dollars(price) + "</s><b>" + dollars(salePrice(price, promo)) + "</b><span>" + unit + "</span>";
      badge = document.createElement("span");
      badge.className = "sale";
      badge.textContent = promo.percent + "% off";
      card.appendChild(badge);
      note = document.createElement("p");
      note.className = "promo-note";
      var span = year ? (promo.months ? "your first year" : "")
        : promo.months ? (promo.months === 1 ? "your first month" : "your first " + promo.months + " months") : "";
      var said = window.MCA.promoSaysMonths && window.MCA.promoSaysMonths(promo);
      note.innerHTML = esc(promo.label) + ": " + promo.percent + "% off" + (span ? " " + esc(span) : "") +
        ", taken off at checkout." + (promo.terms && !said ? " " + esc(promo.terms) : "");
      card.querySelector(".tokens").insertAdjacentElement("afterend", note);
    });
    $$("[data-compare-price]").forEach(function (td) {
      var plan = planById(td.dataset.comparePrice);
      if (!plan || !plan.price) return;
      var year = shownYearly(plan);
      var price = year ? year.price : plan.price, unit = year ? "/yr" : "/mo";
      var promo = activePromo(plan.id, !!year);
      td.innerHTML = promo ? "<s>" + dollars(price) + "</s> " + dollars(salePrice(price, promo)) + unit
        : dollars(price) + unit;
    });
  }
  document.addEventListener("mca:look", applyPromo);

  /* ========================================================= pricing */
  function tokenLine(plan) {
    var year = shownYearly(plan);
    if (year) {
      return "<b>" + coinsFmt(year.coins) + "</b> Coins for the year<br><span class=\"bonus\">" +
        coinsFmt(year.bonusCoins) + " of them on top</span>";
    }
    if (plan.period === "month") {
      return "<b>" + coinsFmt(plan.monthlyCoins) + "</b> Coins a month" +
        (plan.firstMonthCoins > plan.monthlyCoins ? "<br><b>" + coinsFmt(plan.firstMonthCoins) + "</b> in your first" : "");
    }
    if (plan.period === "day" && plan.dailyCoins) return "<b>" + coinsFmt(plan.dailyCoins) + "</b> Coins / day";
    if (plan.starterCoins) {
      return "<b>" + coinsFmt(plan.starterCoins) + "</b> Coins to start<br>valid for " + validFor(plan);
    }
    if (plan.period === "day") return "Coins from top-ups";
    return "Coin allowances set with you";
  }
  /** "12 months" / "90 days": how long Free's starter Coins stay usable. */
  function validFor(plan) {
    var days = Number(plan.starterDays || 365), months = Math.round(days / 30.4);
    return days >= 60 ? months + " months" : days + " days";
  }
  /** Free's starter Coins (given once) in a compare-table cell. */
  function starterCell(p, text) {
    return p.starterCoins ? '<td class="mono">' + coinsFmt(p.starterCoins) + " " + text + "</td>" : NO;
  }

  /* The amount is already in large type above the list, so these lines would say it twice. */
  var COIN_LINE = /^([\d,]+ (free )?Coins (to start|in your first month|every month)|Custom Coin allowances$)/i;

  /** "Most picked" stands on one card only; a second highlighted plan that has every tool says that. */
  function planTag(plan) {
    if (!plan.popular) return "";
    var first = DATA.plans.filter(function (p) { return p.popular; })[0];
    var text = plan === first ? "Most picked" : plan.features.length >= DATA.features.length ? "Every tool" : "";
    return text ? '<span class="tag">' + text + "</span>" : "";
  }

  function renderPlans() {
    var host = $("#pricing-cards");
    if (!host) return;
    host.innerHTML = DATA.plans.map(function (plan) {
      var year = shownYearly(plan);
      var price = plan.price === null || plan.price === undefined ? "<b>Custom</b>"
        : year ? "<b>" + dollars(year.price) + "</b><span>/ year</span>"
        : "<b>$" + (plan.price ? plan.price.toFixed(2) : "0") + "</b><span>/ month</span>";
      var billed = year ? '<div class="billed">' + money(year.perMonthCents) + ' a month, billed once a year<br><span class="saving">You save ' +
        money(year.savingsCents) + " (" + pct(year.discountPercent) + "%)</span></div>" : "";
      var cta;
      if (plan.id === "free") cta = '<a class="btn btn-block" href="signup.html">Start free</a>';
      else if (plan.contact || plan.price === null) cta = '<a class="btn btn-block" href="#" data-contact>Contact sales</a>';
      else cta = '<button class="btn btn-block ' + (plan.popular ? "btn-primary" : "") + '" type="button" data-checkout="' +
        esc(plan.id) + '" data-interval="' + (year ? "year" : "month") + '">Choose ' + esc(plan.name) +
        (year ? " yearly" : "") + "</button>";
      var highlights = (plan.highlights || []).filter(function (h) {
        // The monthly allowance lines don't apply to a year: one allowance for the whole of it.
        return !COIN_LINE.test(h) && !(year && /\b(first month|every month|per month|a month)\b/i.test(h));
      });
      var items = highlights.map(function (h) {
        var no = /\b(locked|not included)\b/i.test(h);
        return "<li" + (no ? ' class="no"' : "") + ">" + esc(h) + "</li>";
      }).join("");
      return '<article class="plan reveal' + (plan.popular ? " popular" : "") + '" id="plan-' + esc(plan.id) + '">' +
        planTag(plan) +
        "<h3>" + esc(plan.name) + '</h3><p class="tagline">' + esc(plan.tagline) + "</p>" +
        '<div class="price">' + price + "</div>" +
        // Prices are tax-exclusive: VAT / sales tax is added at checkout from the buyer's country.
        (plan.price ? '<div class="vat">excl. VAT / sales tax</div>' : "") +
        billed + '<div class="tokens">' + tokenLine(plan) + "</div>" +
        "<ul>" + items + "</ul>" + cta + "</article>";
    }).join("");
    $$(".plan.reveal", host).forEach(function (el, i) { setTimeout(function () { el.classList.add("in"); }, 80 * i); });
    markCurrentPlan();
  }

  /** Signed in: the visitor's own plan says so, and Free never offers "Start free" again. */
  function markCurrentPlan() {
    var me = window.MCA && window.MCA.session;
    var host = $("#pricing-cards");
    if (!me || !host) return;
    var current = me.plan && me.plan.id;
    $$(".plan", host).forEach(function (card) {
      var id = card.id.replace(/^plan-/, "");
      var cta = card.querySelector(".btn");
      if (!cta) return;
      if (id === current) {
        card.classList.add("current");
        cta.outerHTML = '<a class="btn btn-block" href="account.html">Your current plan</a>';
      } else if (id === "free") {
        cta.outerHTML = '<a class="btn btn-block" href="account.html">Go to your account</a>';
      }
    });
  }
  document.addEventListener("mca:session", markCurrentPlan);

  var YES = '<td class="yes"><span aria-hidden="true">&#10003;</span><span class="sr">Included</span></td>';
  var NO = '<td class="nope"><span aria-hidden="true">&mdash;</span><span class="sr">Not included</span></td>';

  function renderCompare() {
    var compare = $("#compare");
    if (!compare) return;
    var plans = DATA.plans;
    var THINK = { none: "None", low: "Low", normal: "Normal", high: "High" };
    function row(label, cells, hint) {
      return "<tr><th scope=\"row\">" + esc(label) + (hint ? '<small>' + esc(hint) + "</small>" : "") + "</th>" +
        cells.join("") + "</tr>";
    }
    function group(title) { return '<tr class="grp"><th colspan="' + (plans.length + 1) + '" scope="colgroup">' + esc(title) + "</th></tr>"; }
    var yearly = billing() === "year";
    var head = "<thead><tr><th scope=\"col\"><span class=\"sr\">Feature</span></th>" + plans.map(function (p) {
      var year = shownYearly(p);
      var price = p.price === null || p.price === undefined ? "Custom"
        : year ? dollars(year.price) + "/yr" : (p.price ? "$" + p.price.toFixed(2) + "/mo" : "Free");
      return '<th scope="col"' + (p.popular ? ' class="pop"' : "") + "><b>" + esc(p.name) + "</b><span" +
        (p.price ? ' data-compare-price="' + esc(p.id) + '"' : "") + ">" + price + "</span></th>";
    }).join("") + "</tr></thead>";

    var body = group("Coins");
    if (yearly) {
      var bonus = (DATA.plans.map(yearlyOf).filter(Boolean)[0] || {}).bonusCoinsPercent;
      body += row("Coins for 12 months", plans.map(function (p) {
        var year = yearlyOf(p);
        if (year) return '<td class="mono">' + coinsFmt(year.coins) + "</td>";
        if (p.period === "day") return p.dailyCoins ? '<td class="mono">' + coinsFmt(p.dailyCoins) + " / day</td>" : starterCell(p, "to start");
        return "<td>Custom</td>";
      }), "Ready from day one");
      body += row("Yearly bonus", plans.map(function (p) {
        var year = yearlyOf(p);
        return year ? '<td class="mono">+' + coinsFmt(year.bonusCoins) + "</td>" : NO;
      }), bonus != null ? "+" + pct(bonus) + "% on top of 12 months" : "");
    } else {
      body += row("Coins in your first month", plans.map(function (p) {
        if (p.period === "month") return '<td class="mono">' + coinsFmt(p.firstMonthCoins) + "</td>";
        if (p.period === "day") return p.dailyCoins ? '<td class="mono">' + coinsFmt(p.dailyCoins) + " / day</td>" : starterCell(p, "to start");
        return "<td>Custom</td>";
      }), "Once per account");
      body += row("Coins every month after", plans.map(function (p) {
        if (p.period === "month") return '<td class="mono">' + coinsFmt(p.monthlyCoins) + "</td>";
        if (p.period === "day") return p.dailyCoins ? '<td class="mono">' + coinsFmt(p.dailyCoins) + " / day</td>" : NO;
        return "<td>Custom</td>";
      }));
    }
    body += row("Allowance renews", plans.map(function (p) {
      var monthly = yearly && yearlyOf(p) ? "Yearly, on your billing date" : "Monthly, on your billing date";
      var free = p.dailyCoins ? "Daily, 00:00 UTC" : "Doesn't refill" + (p.starterCoins ? " (valid " + validFor(p) + ")" : "");
      return "<td>" + (p.period === "month" ? monthly : p.period === "day" ? free : "As agreed") + "</td>";
    }));
    body += row("Pay only for what the AI uses", plans.map(function () { return YES; }),
      "Cached project context costs a fraction of new input");
    body += row("Unused Coins roll over", plans.map(function () { return NO; }));
    body += row("Coin top-ups", plans.map(function () { return DATA.topup.enabled === false ? NO : YES; }), "Never expire with the month");

    body += group("AI");
    body += row("Thinking modes", plans.map(function (p) {
      var levels = p.thinking || ["none", "low", "normal", "high"];
      return "<td>" + (levels.length === 4 ? "All four" : levels.map(function (l) { return THINK[l]; }).join(", ")) + "</td>";
    }));
    body += row("High thinking", plans.map(function (p) { return (p.thinking || []).indexOf("high") !== -1 ? YES : NO; }),
      "For big systems and stubborn bugs");

    body += group("Tools");
    DATA.features.forEach(function (f) {
      body += row(f.label, plans.map(function (p) {
        if (p.features.indexOf(f.id) !== -1) return YES;
        if ((p.rewarded || []).indexOf(f.id) !== -1) return '<td title="Keep our sponsored unlock page open for a few seconds">With a sponsored unlock</td>';
        return NO;
      }));
    });
    body += row("Ads", plans.map(function (p) { return "<td>" + ((p.rewarded || []).length ? "Optional, for unlocks" : "None") + "</td>"; }));
    compare.innerHTML = "<table>" + head + "<tbody>" + body + "</tbody></table>";
    comparePick(compare, plans);
  }

  /** Phones have room for one plan of the table: these buttons choose which one (site.css hides them elsewhere). */
  function comparePick(compare, plans) {
    var pick = $("#compare-pick"), phone = window.matchMedia("(max-width: 700px)");
    /** The heading rows span the columns that show: two on a phone, all of them elsewhere. */
    function span() { $$("tr.grp th", compare).forEach(function (th) { th.colSpan = phone.matches ? 2 : DATA.plans.length + 1; }); }
    function show(col) {
      compare.dataset.col = col;
      $$("tr:not(.grp)", compare).forEach(function (tr) {
        for (var i = 1; i < tr.cells.length; i++) tr.cells[i].classList.toggle("on", i === col);
      });
      $$("button", pick).forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.dataset.col) === col)); });
    }
    if (!pick) {
      pick = document.createElement("div");
      pick.id = "compare-pick";
      pick.className = "cmp-pick";
      pick.setAttribute("role", "group");
      pick.setAttribute("aria-label", "Plan shown in the table");
      pick.addEventListener("click", function (e) {
        var button = e.target.closest("button");
        if (button) show(Number(button.dataset.col));
      });
      compare.parentNode.insertBefore(pick, compare);
      if (phone.addEventListener) phone.addEventListener("change", span);
    }
    span();
    pick.innerHTML = plans.map(function (p, i) { return '<button type="button" data-col="' + (i + 1) + '">' + esc(p.name) + "</button>"; }).join("");
    var popular = plans.map(function (p) { return !!p.popular; }).indexOf(true) + 1;
    show(Number(compare.dataset.col) || popular || 2);
  }

  function pricing() {
    var host = $("#pricing-cards");
    if (!host) return;
    renderPlans();
    renderCompare();
    // Dodo Payments checkout, opened in an overlay on this page (assets/js/checkout.js).
    // The server makes the session (price, any running promotion code) - never the browser.
    host.addEventListener("click", function (e) {
      var button = e.target.closest("[data-checkout]");
      if (!button) return;
      var id = button.dataset.checkout;
      var plan = planById(id);
      var interval = button.dataset.interval === "year" ? "year" : "month";
      if (!window.MCA.checkout) return;
      window.MCA.checkout.plan(id, { label: plan ? plan.name + (interval === "year" ? " (yearly)" : "") : "",
                                     back: "index.html#plan-" + id, interval: interval });
    });
    billingToggle();
    applyPromo();  // a promotion that was already known before the cards existed
  }

  /* ======================================================== top-ups */
  var topupRender = null;
  function topups() {
    var packsHost = $("#topup-packs");
    if (!packsHost) return;
    var amount = $("#topup-amount"), range = $("#topup-range"), buyButton = $("#topup-buy");

    function limits() {
      var t = DATA.topup;
      return { min: t.minCoins || 500, max: t.maxCoins || 100000, step: t.stepCoins || 100 };
    }
    function coinsFromInput() {
      var l = limits();
      var value = Number(String(amount.value).replace(/[,\s]/g, ""));
      if (!isFinite(value) || value <= 0) value = l.min;
      value = Math.min(l.max, Math.max(l.min, Math.round(value / l.step) * l.step));
      return Math.round(value);
    }
    function renderBill() {
      var coins = coinsFromInput();
      var q = quote(coins);
      var t = DATA.topup;
      $("#topup-tokens").textContent = coinsFmt(coins);
      range.style.setProperty("--fill", (Number(range.value) - Number(range.min)) / (Number(range.max) - Number(range.min)) * 100 + "%");
      $("#topup-rate").textContent = q.promo ? "Sale price (" + q.discount + "% off)"
        : q.discount ? "Package price (" + q.discount + "% off)" : "Price (" + money(t.pricePer1000Coins * 100) + " per 1,000 Coins)";
      $("#topup-price").textContent = money(q.priceCents);
      $("#topup-fee").textContent = money(q.feeCents);
      $("#topup-total").textContent = money(q.totalCents);
      buyButton.textContent = "Buy " + coinsFmt(coins) + " Coins";
      var scale = $("#topup-for");
      if (scale) {
        var small = Math.floor(coins / COST.small), medium = Math.floor(coins / COST.medium);
        scale.innerHTML = "Enough for about <b>" + coinsFmt(small) + " small requests</b>, or <b>" + coinsFmt(medium) +
          (medium === 1 ? " machine or mob" : " machines or mobs") + "</b>, or <b>" + coinsFmt(Math.floor(coins / COST.texture)) + " AI textures</b>.";
      }
      buyButton.dataset.coins = String(coins);
      $("#topup-note").textContent = "Valid for " + (t.validityDays % 365 === 0 ? (t.validityDays / 365 === 1 ? "12 months" : t.validityDays / 365 + " years") : t.validityDays + " days") +
        ". Added to your account as soon as the payment goes through.";
    }
    function render() {
      var t = DATA.topup;
      var section = $("#topup");
      if (section) section.hidden = t.enabled === false;
      var l = limits();
      amount.min = range.min = l.min; amount.max = range.max = l.max; amount.step = range.step = l.step;
      $("#topup-hint").textContent = "Any amount from " + coinsFmt(l.min) + " to " + coinsFmt(l.max) +
        " Coins, in steps of " + coinsFmt(l.step) + ".";
      if (Number(amount.value) < l.min || Number(amount.value) > l.max) { amount.value = range.value = String(Math.max(l.min, 1000)); }
      saleNote(Number(t.promoPercent) || 0);
      packsHost.innerHTML = (t.packs || []).map(function (p) {
        var q = quote(Number(p.coins));
        return '<article class="pack reveal in">' + (q.discount ? '<span class="save">Save ' + q.discount + "%</span>" : "") +
          '<div class="pack-tokens">' + coinsFmt(q.coins) + "<span>Coins</span></div>" +
          '<div class="pack-price">' + (q.discount ? "<s>" + money(q.baseCents) + "</s>" : "") + money(q.priceCents) + "</div>" +
          '<div class="pack-fee">+ ' + money(q.feeCents) + " processing fee <b>" + money(q.totalCents) + " total</b></div>" +
          '<button class="btn btn-block" type="button" data-topup="' + q.coins + '">Buy</button></article>';
      }).join("");
      renderBill();
    }

    amount.addEventListener("input", function () { range.value = amount.value; renderBill(); });
    amount.addEventListener("change", function () { amount.value = String(coinsFromInput()); range.value = amount.value; renderBill(); });
    range.addEventListener("input", function () { amount.value = range.value; renderBill(); });

    function buy(coins) {
      // Checkout opens in an overlay on this page; the server prices the Coins.
      if (window.MCA.checkout) window.MCA.checkout.coins(coins, { back: "index.html#topup" });
    }
    buyButton.addEventListener("click", function () { buy(Number(buyButton.dataset.coins)); });
    packsHost.addEventListener("click", function (e) {
      var button = e.target.closest("[data-topup]");
      if (button) buy(Number(button.dataset.topup));
    });
    topupRender = render;
    render();
    document.addEventListener("mca:look", function () { if (topupRender) saleNote(Number(DATA.topup.promoPercent) || 0); });
  }

  /** "Christmas sale: 25% off Coins" above the packs while a top-up promotion runs. */
  function saleNote(percent) {
    var host = $("#topup-packs");
    if (!host) return;
    var note = $("#topup-sale");
    if (!percent) { if (note) note.remove(); return; }
    if (!note) {
      note = document.createElement("p");
      note.id = "topup-sale";
      note.className = "topup-sale";
      host.parentNode.insertBefore(note, host);
    }
    var promo = (window.MCA && window.MCA.look && window.MCA.look.promotion) || {};
    note.innerHTML = '<span class="chip"><span class="dot"></span>' + esc(promo.label || "Sale") + ": " + percent +
      "% off every pack and any amount, taken off at checkout</span>";
  }

  /** Swap the built-in plans.js for the live catalogue the admin manages. */
  function loadLivePricing() {
    var api = window.MCA && window.MCA.api;
    if (!api || !api.pricing) return;
    api.pricing().then(function (data) {
      if (!data || !data.plans || !data.plans.length) return;
      DATA = normalise(data);
      renderPlans();
      renderCompare();
      applyPromo();
      if (topupRender) topupRender();
      if (calcUpdate) calcUpdate();
    }, function () { /* offline or preview: keep the built-in table */ });
  }

  /* ================================================== themes slideshow (above the FAQ) */
  function themesShow() {
    var frame = $(".themes-frame");
    if (!frame) return;
    var slides = $$("img", frame);
    var chips = $$(".theme-chip");
    var name = $("#themes-name");
    var count = $("#themes-count");
    var index = 0;
    var timer = null;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function show(i) {
      index = (i + slides.length) % slides.length;
      slides.forEach(function (img, k) { img.classList.toggle("on", k === index); });
      chips.forEach(function (chip, k) {
        chip.classList.toggle("on", k === index);
        chip.setAttribute("aria-pressed", k === index ? "true" : "false");
      });
      if (name) name.textContent = chips[index] ? chips[index].textContent : "";
      if (count) count.textContent = (index + 1) + " / " + slides.length;
    }
    function play() {
      if (still || timer) return;
      timer = window.setInterval(function () { show(index + 1); }, 2800);
    }
    function pause() { if (timer) { window.clearInterval(timer); timer = null; } }
    chips.forEach(function (chip, k) {
      chip.addEventListener("click", function () { pause(); show(k); });
    });
    var section = $("#themes");
    if (section) {
      section.addEventListener("mouseenter", pause);
      section.addEventListener("mouseleave", play);
      section.addEventListener("focusin", pause);
    }
    show(0);
    // Only run while the strip is on screen.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { if (entry.isIntersecting) play(); else pause(); });
      }, { threshold: 0.3 }).observe(frame);
    } else {
      play();
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    themesShow();
    workbench();
    gameTest();
    peek();
    tour();
    versionTable();
    calculator();
    pricing();
    topups();
    loadLivePricing();
  });
})();

/* Shared page chrome: header, footer, mobile menu, scroll reveal, account chip, modal. */
(function () {
  "use strict";

  var cfg = window.MCA_CONFIG || {};
  var LOGO =
    '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#4F63F5"/>' +
    '<g fill="#fff"><rect x="14" y="6" width="4" height="4"/><rect x="14" y="10" width="4" height="4"/>' +
    '<rect x="6" y="14" width="4" height="4"/><rect x="10" y="14" width="4" height="4"/>' +
    '<rect x="18" y="14" width="4" height="4"/><rect x="22" y="14" width="4" height="4"/>' +
    '<rect x="14" y="18" width="4" height="4"/><rect x="14" y="22" width="4" height="4"/></g>' +
    '<rect x="14" y="14" width="4" height="4" fill="#fff" opacity=".5"/></svg>';

  /* The Discord mark (official logo shape), used for the community server link. */
  var DISCORD_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.1.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>';
  var DISCORD_URL = cfg.discordUrl || "https://discord.gg/yrsSey6AX9";
  function discordLink(cls, label) {
    return '<a class="' + cls + '" href="' + DISCORD_URL + '" target="_blank" rel="noopener" aria-label="Join our Discord server" title="Join the MyCraftingAI Discord">' +
      DISCORD_SVG + (label ? "<span>" + label + "</span>" : "") + "</a>";
  }

  function onHome() {
    var name = location.pathname.split("/").pop();
    return name === "" || name === "index.html";
  }
  function link(hash) { return (onHome() ? "" : "index.html") + hash; }

  function header() {
    var host = document.querySelector("[data-site-header]");
    if (!host) return;
    host.className = "site-header";
    host.innerHTML =
      '<div class="wrap">' +
      '<a class="brand" href="index.html" aria-label="MyCraftingAI home">' + LOGO + "MyCraftingAI</a>" +
      '<nav class="nav" aria-label="Main">' +
      '<a href="' + link("#tour") + '">Features</a>' +
      '<a href="' + link("#pricing") + '">Pricing</a>' +
      '<a href="download.html">Download</a>' +
      '<a href="community.html">Community</a>' +
      '<a href="' + link("#faq") + '">FAQ</a>' +
      '<a href="about.html">About</a>' +
      "</nav>" +
      '<div class="header-actions">' + discordLink("header-discord") +
      '<div class="header-account" data-account-slot>' +
      '<a class="btn btn-ghost" href="login.html">Sign in</a>' +
      '<a class="btn btn-primary" href="download.html">Download</a>' +
      "</div></div>" +
      '<button class="menu-toggle" type="button" aria-label="Open menu" aria-expanded="false"><span></span><span></span><span></span></button>' +
      "</div>";
    var toggle = host.querySelector(".menu-toggle");
    toggle.addEventListener("click", function () {
      var open = !host.classList.contains("menu-open");
      host.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    host.querySelectorAll(".nav a").forEach(function (a) {
      a.addEventListener("click", function () { host.classList.remove("menu-open"); });
    });
    var onScroll = function () { host.classList.toggle("scrolled", window.scrollY > 8); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function footer() {
    var host = document.querySelector("[data-site-footer]");
    if (!host) return;
    host.className = "site-footer";
    var contact = '<a href="about.html">About</a><a href="contact.html#sales">Contact sales</a>' +
      '<a href="contact.html#support">Support</a>' +
      ((window.MCA_CONFIG || {}).sponsorsOpen === false ? "" : '<a href="advertise.html">Advertise</a>');
    host.innerHTML =
      '<div class="wrap"><div class="footer-grid">' +
      '<div><a class="brand" href="index.html">' + LOGO + "MyCraftingAI</a>" +
      '<p style="margin-top:14px;max-width:34ch">A desktop app that writes, paints and runs Minecraft mods from plain English.</p>' +
      discordLink("footer-discord", "Join our Discord") + "</div>" +
      '<div><h4>Product</h4><a href="download.html">Download</a><a href="community.html">Community</a><a href="' + DISCORD_URL + '" target="_blank" rel="noopener">Discord</a><a href="' + link("#tour") + '">Features</a><a href="' + link("#pricing") + '">Pricing</a><a href="' + link("#faq") + '">FAQ</a></div>' +
      '<div><h4>Account</h4><a href="login.html">Sign in</a><a href="signup.html">Create account</a><a href="forgot.html">Reset password</a><a href="account.html">Your plan</a></div>' +
      '<div><h4>Company</h4>' + contact + "</div>" +
      '<div><h4>Legal</h4><a href="terms.html">Terms of Service</a><a href="privacy.html">Privacy Policy</a>' +
      '<a href="community-rules.html">Community rules</a><a href="privacy.html#ai">AI &amp; your data</a>' +
      '<a href="privacy.html#cookies">Cookie Policy</a><a href="#" data-cookie-settings>Cookie settings</a></div>' +
      "</div>" +
      '<div class="footer-bottom"><span class="footer-copy">&copy; ' + new Date().getFullYear() + " MyCraftingAI" + discordLink("footer-discord-mini") + "</span>" +
      "<span>Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.</span></div></div>";
  }

  function reveal() {
    var items = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) { items.forEach(function (el) { el.classList.add("in"); }); return; }
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("in"); seen.unobserve(entry.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { seen.observe(el); });
  }

  function previewBanner() {
    var api = window.MCA && window.MCA.api;
    if (!api || api.mode !== "preview" || document.querySelector(".preview-banner")) return;
    var tag = document.createElement("div");
    tag.className = "preview-banner";
    tag.textContent = "Preview mode - accounts are simulated in this browser only";
    document.body.appendChild(tag);
  }

  /** Swap "Sign in / Start free" for the account chip when a session exists. */
  function accountChip() {
    var slot = document.querySelector("[data-account-slot]");
    var api = window.MCA && window.MCA.api;
    if (!slot || !api || api.mode === "offline") return;
    api.me().then(function (me) {
      var name = (me.user && (me.user.name || me.user.email)) || "Account";
      slot.innerHTML =
        '<a class="cm-header-bell" href="community.html#/notifications" aria-label="Community notifications" title="The Workshop: notifications and messages">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5h4"/></svg><i hidden></i></a>' +
        '<a class="account-chip" href="account.html"><span class="avatar">' +
        escapeHtml(name.charAt(0).toUpperCase()) + "</span>" + escapeHtml(me.plan ? me.plan.name : "Account") + "</a>";
      applySession(me);
      communityBadge();
    }, function () { /* signed out: keep the buttons */ });
  }

  /** Unread community notifications + messages on the header bell (The Workshop). */
  function communityBadge() {
    var bell = document.querySelector(".cm-header-bell i");
    var base = String(cfg.apiBase || "").replace(/\/+$/, "");
    if (!bell || !base || !window.fetch) return;
    if (document.body && document.body.dataset.page === "community") return;  // the page keeps it fresh itself
    fetch(base + "/v1/community/unread", { credentials: "include", headers: { "Accept": "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (u) {
        if (!u) return;
        var n = (u.notifications || 0) + (u.messages || 0);
        bell.textContent = n > 99 ? "99+" : String(n);
        bell.hidden = !n;
      }, function () { /* ignore */ });
  }

  /* ---------------------------------------------------- signed in
   * A signed-in visitor is never sent to "Create your account": sign-up and
   * sign-in buttons become "Your account", the footer drops them, and pages
   * that draw buttons later (pricing) hear about the session ("mca:session"). */
  function applySession(me) {
    window.MCA.session = me;
    document.documentElement.classList.add("signed-in");
    var page = currentPage();
    if (page === "signup.html" || page === "login.html") return;
    var plan = me && me.plan ? me.plan.name : "";
    document.querySelectorAll('a[href^="signup.html"], a[href^="login.html"]').forEach(function (a) {
      if (a.dataset.sessionSwapped || a.closest("[data-keep-auth]")) return;
      a.dataset.sessionSwapped = "1";
      if (a.closest(".site-footer")) { a.remove(); return; }
      var kbd = a.querySelector(".kbd");
      a.href = "account.html";
      if (kbd) {
        a.innerHTML = 'Your account <span class="kbd">' + escapeHtml(plan ? plan + " plan" : "Signed in") + "</span>";
      } else {
        a.textContent = "Go to your account";
      }
    });
    try { document.dispatchEvent(new CustomEvent("mca:session", { detail: me })); } catch (e) { /* old browser */ }
  }

  /** Links drawn after sign-in was known (calculator, download fallback...) still never open sign-up. */
  function sessionLinks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest('a[href^="signup.html"]');
      if (!a || !window.MCA.session || a.closest("[data-keep-auth]")) return;
      var page = currentPage();
      if (page === "signup.html" || page === "login.html") return;
      e.preventDefault();
      location.href = "account.html";
    });
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /** Minimal accessible modal: MCA.modal(title, body, [{label, primary, href, onClick}]). */
  function modal(title, body, actions) {
    var host = document.getElementById("mca-modal");
    if (!host) {
      host = document.createElement("div");
      host.id = "mca-modal";
      host.className = "modal";
      host.setAttribute("role", "dialog");
      host.setAttribute("aria-modal", "true");
      host.innerHTML = '<div class="modal-card"><h3></h3><p></p><div class="actions"></div></div>';
      host.addEventListener("click", function (e) { if (e.target === host) close(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
      document.body.appendChild(host);
    }
    function close() { host.classList.remove("open"); }
    host.querySelector("h3").textContent = title;
    host.querySelector("p").textContent = body;
    var row = host.querySelector(".actions");
    row.innerHTML = "";
    (actions && actions.length ? actions : [{ label: "Close" }]).forEach(function (a) {
      var el = document.createElement(a.href ? "a" : "button");
      el.className = "btn" + (a.primary ? " btn-primary" : "");
      el.textContent = a.label;
      if (a.href) el.href = a.href;
      el.addEventListener("click", function () { if (a.onClick) a.onClick(); if (!a.href) close(); });
      row.appendChild(el);
    });
    host.classList.add("open");
    var first = row.querySelector(".btn");
    if (first) first.focus();
  }

  /* --------------------------------------------- Terms / Privacy agreement
   * Every time the account is loaded (api.me) we check that the signed-in
   * user agreed to the current Terms of Service + Privacy Policy:
   *   - new Google accounts go to the welcome page (username + agreement);
   *   - after a Terms update, a prompt that can't be dismissed asks everyone
   *     to accept again (or sign out).
   * The pages that are part of signing in, and the policies themselves, are
   * never blocked. The server enforces the same rule for AI requests. */
  var LEGAL_OPEN_PAGES = ["welcome.html", "login.html", "signup.html", "forgot.html", "terms.html",
                          "privacy.html", "desktop.html", "404.html", "unlock.html", "contact.html", "about.html",
                          "community-rules.html"];

  function currentPage() {
    return (location.pathname.split("/").pop() || "index.html").toLowerCase();
  }

  function legalGate() {
    var api = window.MCA && window.MCA.api;
    if (!api || typeof api.me !== "function" || api.me.legalGated) return;
    var original = api.me, handled = false;
    api.me = function () {
      return original.apply(api, arguments).then(function (me) {
        if (!handled && me && me.legal && LEGAL_OPEN_PAGES.indexOf(currentPage()) === -1) {
          if (me.legal.needsUsername) {
            handled = true;
            var here = currentPage() + location.search;
            location.replace("welcome.html?next=" + encodeURIComponent(here));
          } else if (me.legal.accepted === false) {
            handled = true;
            whenReady(function () { legalPrompt(me); });
          }
        }
        if (me && me.popups && me.popups.length && !(me.legal && (me.legal.needsUsername || me.legal.accepted === false))) {
          queuePopups(me.popups);
        }
        return me;
      });
    };
    api.me.legalGated = true;
  }

  /* ------------------------------------------------- pop-up messages
   * A message the MyCraftingAI team wrote to this account in the admin panel.
   * It comes with /v1/me (every page load) or, while a page stays open, after the
   * 30-second heartbeat says one is waiting ("mca:popups" from api.js). Shown once:
   * "OK, got it" tells the server it was read, so the app won't show it again either.
   * When the team allows replies, the pop-up has a reply box (a reply also counts as
   * read), and an answer from the team shows the conversation so far above it.
   * Server: server/app/services/user_messages.py. */
  var POPUP_SKIP_PAGES = ["welcome.html", "login.html", "signup.html", "forgot.html", "desktop.html", "unlock.html", "404.html"];
  var popupQueue = [], popupKnown = {}, popupOpen = false;

  function apiRoot() { return String(cfg.apiBase || "").replace(/\/+$/, ""); }

  function queuePopups(list) {
    if (POPUP_SKIP_PAGES.indexOf(currentPage()) !== -1 || !list) return;
    list.forEach(function (m) {
      if (m && m.id && !popupKnown[m.id]) { popupKnown[m.id] = 1; popupQueue.push(m); }
    });
    whenReady(nextPopup);
  }

  function fetchPopups() {
    var base = apiRoot();
    if (!base || !window.fetch) return;
    fetch(base + "/v1/users/messages", { credentials: "include", headers: { "Accept": "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (r) { if (r && r.messages) queuePopups(r.messages); }, function () { /* next heartbeat */ });
  }

  function popupMark(id, what) {
    var base = apiRoot();
    if (!base || !window.fetch) return;
    try {
      fetch(base + "/v1/users/messages/" + encodeURIComponent(id) + "/" + what, {
        method: "POST", credentials: "include", keepalive: true, headers: { "Accept": "application/json" }
      }).catch(function () { /* shows again next time */ });
    } catch (e) { /* very old browser */ }
  }

  /** Plain text -> paragraphs; https links become links. */
  function popupText(text) {
    return String(text || "").split(/\n\s*\n/).map(function (para) {
      var html = escapeHtml(para.trim()).replace(/\n/g, "<br>").replace(/https:\/\/[^\s<]+[^\s<.,;:!?)]/g, function (url) {
        return '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + url + "</a>";
      });
      return html ? "<p>" + html + "</p>" : "";
    }).join("");
  }

  function popupStyle() {
    if (document.getElementById("mca-popup-style")) return;
    var css = document.createElement("style");
    css.id = "mca-popup-style";
    css.textContent =
      ".popup-msg{z-index:210}" +
      ".popup-msg .modal-card{max-width:520px;box-shadow:0 30px 80px rgba(0,0,0,.55);animation:popup-in .22s ease-out;border-top:3px solid var(--pc,#4f63f5)}" +
      ".popup-msg .popup-chip{border-color:color-mix(in srgb,var(--pc,#4f63f5) 45%,transparent);color:var(--text)}" +
      ".popup-msg .popup-chip .dot{background:var(--pc,#4f63f5)}" +
      ".popup-msg .popup-ico{font-size:14px;line-height:1;margin-right:2px}" +
      ".popup-msg .popup-head{display:flex;align-items:center;justify-content:space-between;gap:12px}" +
      ".popup-msg .popup-x{width:34px;height:34px;border:0;border-radius:8px;background:transparent;color:var(--muted);font-size:22px;line-height:1;cursor:pointer}" +
      ".popup-msg .popup-x:hover,.popup-msg .popup-x:focus-visible{background:rgba(255,255,255,.07);color:var(--text)}" +
      ".popup-msg h3{margin-top:16px;overflow-wrap:anywhere}" +
      ".popup-msg .popup-body{margin-top:10px;max-height:min(52vh,420px);overflow:auto;color:var(--muted);line-height:1.6;overflow-wrap:anywhere}" +
      ".popup-msg .popup-body p{margin:0 0 10px}" +
      ".popup-msg .popup-body a{color:var(--accent);text-decoration:underline}" +
      ".popup-msg .popup-when{margin-top:12px;font:12px var(--mono);color:var(--dim)}" +
      ".popup-msg .actions{align-items:center}" +
      ".popup-msg .popup-more{margin-right:auto;font-size:13px;color:var(--dim)}" +
      ".popup-msg .popup-thread{margin-top:14px;display:flex;flex-direction:column;gap:8px;max-height:min(30vh,260px);overflow:auto;padding:2px 2px 12px;border-bottom:1px solid var(--rim)}" +
      ".popup-msg .popup-line{max-width:85%;padding:8px 12px;border-radius:12px;font-size:14px;line-height:1.5;overflow-wrap:anywhere;white-space:pre-wrap}" +
      ".popup-msg .popup-line small{display:block;font:11px var(--mono);color:var(--dim);margin-bottom:2px;white-space:normal}" +
      ".popup-msg .popup-line.team{align-self:flex-start;background:rgba(255,255,255,.05);border:1px solid var(--rim);color:var(--muted);border-bottom-left-radius:4px}" +
      ".popup-msg .popup-line.you{align-self:flex-end;background:rgba(79,99,245,.16);border:1px solid rgba(79,99,245,.35);color:var(--text);border-bottom-right-radius:4px}" +
      ".popup-msg .popup-reply{margin-top:14px}" +
      ".popup-msg .popup-reply textarea{width:100%;min-height:84px;max-height:220px;resize:vertical;padding:10px 12px;border-radius:10px;border:1px solid var(--rim);background:rgba(0,0,0,.25);color:var(--text);font:14px/1.5 var(--font,inherit)}" +
      ".popup-msg .popup-reply textarea:focus{outline:none;border-color:var(--accent)}" +
      ".popup-msg .popup-reply-foot{display:flex;justify-content:space-between;gap:10px;margin-top:6px;font-size:12px;color:var(--dim)}" +
      ".popup-msg .popup-reply-err{color:#ff9a9d}" +
      ".popup-msg .popup-sent{margin-top:14px;padding:10px 12px;border-radius:10px;background:rgba(61,214,140,.1);border:1px solid rgba(61,214,140,.35);color:var(--text);font-size:14px}" +
      "@keyframes popup-in{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}" +
      "@media (prefers-reduced-motion:reduce){.popup-msg .modal-card{animation:none}}";
    document.head.appendChild(css);
  }

  /* Pop-up looks picked in the admin panel (same icons and colours as the desktop app). */
  var POPUP_THEMES = {
    message: ["", "Message from MyCraftingAI", "#4f63f5"],
    gift: ["\u{1F381}", "A gift from MyCraftingAI", "#3dd68c"],
    update: ["\u2728", "What's new in MyCraftingAI", "#9b7bff"],
    important: ["\u26A0\uFE0F", "Important - MyCraftingAI", "#e0a63b"],
    thanks: ["\u{1F496}", "Thank you from MyCraftingAI", "#ec6fa8"],
    support: ["\u{1F6E0}\uFE0F", "MyCraftingAI support", "#8c9bff"],
    holiday: ["\u{1F384}", "Season's greetings from MyCraftingAI", "#e5484d"]
  };

  function nextPopup() {
    if (popupOpen || !popupQueue.length || !document.body) return;
    if (document.querySelector(".legal-modal.open")) { setTimeout(nextPopup, 3000); return; }
    var m = popupQueue.shift();
    popupOpen = true;
    popupStyle();
    var sent = "";
    try {
      sent = new Date(m.sentAt).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    } catch (e) { sent = ""; }
    var more = popupQueue.length;
    var host = document.createElement("div");
    host.className = "modal popup-msg open";
    var look = POPUP_THEMES[m.theme] || POPUP_THEMES.message;
    host.style.setProperty("--pc", look[2]);
    host.setAttribute("role", "dialog");
    host.setAttribute("aria-modal", "true");
    host.setAttribute("aria-labelledby", "popup-title");
    host.setAttribute("aria-describedby", "popup-body");
    host.innerHTML =
      '<div class="modal-card">' +
      '<div class="popup-head"><span class="chip popup-chip">' + (look[0] ? '<span class="popup-ico" aria-hidden="true">' + look[0] + "</span>" : '<span class="dot"></span>') + escapeHtml(look[1]) + "</span>" +
      '<button type="button" class="popup-x" data-popup-close aria-label="Close">&times;</button></div>' +
      '<h3 id="popup-title">' + escapeHtml(m.title || "A message from MyCraftingAI") + "</h3>" +
      popupThread(m.thread) +
      '<div class="popup-body" id="popup-body">' + popupText(m.body) + "</div>" +
      (sent ? '<div class="popup-when">Sent ' + escapeHtml(sent) + "</div>" : "") +
      (m.allowReply ? '<div class="popup-reply" data-popup-reply><label class="sr-only" for="popup-reply-text">Your reply</label>' +
        '<textarea id="popup-reply-text" maxlength="2000" placeholder="Write a reply to the MyCraftingAI team…"></textarea>' +
        '<div class="popup-reply-foot"><span data-popup-reply-note>Ctrl+Enter sends</span><span data-popup-reply-count>0 / 2,000</span></div></div>' : "") +
      '<div class="actions">' + (more ? '<span class="popup-more">' + more + " more message" + (more > 1 ? "s" : "") + "</span>" : "") +
      (m.allowReply ? '<button type="button" class="btn btn-ghost" data-popup-close>' + (more ? "Next" : "Close") + "</button>" +
        '<button type="button" class="btn btn-primary" data-popup-send disabled>Send reply</button>'
        : '<button type="button" class="btn btn-primary" data-popup-close>' + (more ? "Next" : "OK, got it") + "</button>") + "</div></div>";
    var before = document.activeElement;
    function close() {
      document.removeEventListener("keydown", onKey);
      popupMark(m.id, "seen");
      host.remove();
      popupOpen = false;
      if (before && before.focus && document.contains(before)) { try { before.focus(); } catch (e) { /* ignore */ } }
      setTimeout(nextPopup, 250);
    }
    var area = host.querySelector("#popup-reply-text"), sendBtn = host.querySelector("[data-popup-send]");
    function sendReply() {
      var text = area.value.trim();
      if (!text || sendBtn.disabled) return;
      sendBtn.disabled = true; area.disabled = true;
      sendBtn.textContent = "Sending…";
      var note = host.querySelector("[data-popup-reply-note]");
      var base = apiRoot();
      fetch(base + "/v1/users/messages/" + encodeURIComponent(m.id) + "/reply", {
        method: "POST", credentials: "include",
        headers: { "Accept": "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ body: text })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error((d && d.error && d.error.message) || "Couldn't send your reply. Try again.");
        });
      }).then(function () {
        var box = host.querySelector("[data-popup-reply]");
        box.outerHTML = '<div class="popup-sent" role="status">&#10003; Sent. Thanks - the MyCraftingAI team will read it and answer here.</div>';
        sendBtn.remove();
        var done = host.querySelector(".actions [data-popup-close]");
        done.className = "btn btn-primary";
        if (done.textContent === "Close") done.textContent = "OK";
        done.focus();
      }, function (err) {
        sendBtn.disabled = false; area.disabled = false; sendBtn.textContent = "Send reply";
        note.className = "popup-reply-err"; note.textContent = err.message || "Couldn't send your reply. Try again.";
        area.focus();
      });
    }
    if (area) {
      area.addEventListener("input", function () {
        sendBtn.disabled = !area.value.trim();
        host.querySelector("[data-popup-reply-count]").textContent = area.value.length.toLocaleString("en-US") + " / 2,000";
      });
      area.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply(); }
      });
      sendBtn.addEventListener("click", sendReply);
    }
    function onKey(e) {
      if (e.key === "Escape") {
        if (area && document.contains(area) && area.value.trim()) return;  // don't lose a reply being written
        e.preventDefault(); close();
      }
      if (e.key === "Tab") {  // keep focus inside the message
        var f = host.querySelectorAll("button:not([disabled]), a[href], textarea:not([disabled])"), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    host.querySelectorAll("[data-popup-close]").forEach(function (b) { b.addEventListener("click", close); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(host);
    popupMark(m.id, "shown");
    var ok = area || host.querySelector(".btn-primary");
    if (ok) ok.focus();
    var thread = host.querySelector(".popup-thread");
    if (thread) thread.scrollTop = thread.scrollHeight;
  }

  /** The conversation so far (an answer from the team): chat bubbles, oldest first. */
  function popupThread(lines) {
    if (!lines || !lines.length) return "";
    return '<div class="popup-thread" aria-label="Earlier messages">' + lines.map(function (l) {
      var at = "";
      try { at = new Date(l.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); } catch (e) { at = ""; }
      return '<div class="popup-line ' + (l.from === "you" ? "you" : "team") + '"><small>' + (l.from === "you" ? "You" : "MyCraftingAI") +
        (at ? " · " + escapeHtml(at) : "") + "</small>" + escapeHtml(l.body) + "</div>";
    }).join("") + "</div>";
  }

  document.addEventListener("mca:popups", fetchPopups);

  function whenReady(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  function legalPrompt(me) {
    var api = window.MCA.api;
    var legal = me.legal || {};
    var host = document.createElement("div");
    host.className = "modal legal-modal open";
    host.setAttribute("role", "dialog");
    host.setAttribute("aria-modal", "true");
    host.setAttribute("aria-labelledby", "legal-title");
    host.innerHTML =
      '<div class="modal-card">' +
      '<span class="chip"><span class="dot" style="background:var(--amber)"></span>Policy update</span>' +
      '<h3 id="legal-title">We\'ve updated our Terms and Privacy Policy</h3>' +
      "<p>To keep using MyCraftingAI, please review and accept the updated Terms of Service and Privacy Policy.</p>" +
      '<div class="legal-box">' +
      '<div class="legal-box-head"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6l7-3z"/><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4"/></svg><b>What\'s changed</b></div>' +
      '<p data-legal-summary></p>' +
      '<div class="legal-links"><a href="terms.html" target="_blank" rel="noopener">Terms of Service &#8599;</a>' +
      '<a href="privacy.html" target="_blank" rel="noopener">Privacy Policy &#8599;</a>' +
      '<a href="community-rules.html" target="_blank" rel="noopener">Community rules &#8599;</a></div>' +
      '<div class="legal-version" data-legal-version></div></div>' +
      '<label class="check"><input type="checkbox" data-legal-check> <span>I have read and agree to the updated Terms of Service and Privacy Policy.</span></label>' +
      '<div class="notice" data-legal-notice role="status"></div>' +
      '<div class="actions"><button class="btn btn-ghost" type="button" data-legal-signout>Sign out</button>' +
      '<button class="btn btn-primary" type="button" data-legal-accept disabled>Accept and continue</button></div>' +
      "</div>";
    function fill(l) {
      legal = l || legal;
      var day = "";
      try {
        if (legal.publishedAt) day = new Date(legal.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      } catch (e) { /* ignore */ }
      host.querySelector("[data-legal-summary]").textContent = legal.summary ||
        "We've made updates to our Terms of Service and Privacy Policy. Please take a moment to read them.";
      host.querySelector("[data-legal-version]").textContent = "Version " + (legal.version || "") + (day ? " · published " + day : "");
    }
    fill(legal);
    document.body.appendChild(host);
    document.body.classList.add("legal-locked");
    var check = host.querySelector("[data-legal-check]");
    var accept = host.querySelector("[data-legal-accept]");
    var signout = host.querySelector("[data-legal-signout]");
    var note = host.querySelector("[data-legal-notice]");
    function say(kind, text) { note.className = "notice " + kind + (text ? " show" : ""); note.textContent = text || ""; }
    check.addEventListener("change", function () { accept.disabled = !check.checked; });
    // Keep keyboard focus inside the prompt.
    host.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var items = Array.prototype.slice.call(host.querySelectorAll("a, input, button:not([disabled])"));
      var first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    accept.addEventListener("click", function () {
      accept.disabled = true;
      accept.innerHTML = '<span class="spinner" aria-hidden="true"></span>Saving';
      say("", "");
      api.legal.accept(legal.version).then(function () {
        host.remove();
        document.body.classList.remove("legal-locked");
        try { document.dispatchEvent(new CustomEvent("mca:legal-accepted")); } catch (e) { /* old browser */ }
      }, function (err) {
        accept.textContent = "Accept and continue";
        if (err.code === "legal_outdated") {
          check.checked = false;
          api.me().then(function (fresh) { fill(fresh.legal); });
          say("warn", err.message);
          return;
        }
        accept.disabled = !check.checked;
        say("error", err.message);
      });
    });
    signout.addEventListener("click", function () {
      signout.disabled = true;
      api.logout().then(function () { location.href = "index.html"; }, function () { location.href = "index.html"; });
    });
    check.focus();
  }

  function contactLinks() {
    document.addEventListener("click", function (e) {
      var target = e.target.closest("[data-contact]");
      if (!target) return;
      e.preventDefault();
      location.href = "contact.html#" + (target.getAttribute("data-contact") || "sales");
    });
  }

  /* ------------------------------------------------------ cookie consent
   * Essential storage (sign-in session, security, this choice) is always on.
   * Optional categories stay OFF until the visitor says yes; scripts that
   * would use them must check MCA.consent.allows("analytics") or listen for
   * the "mca:consent" event. The choice is kept for 12 months. */
  var CONSENT_KEY = "mca_cookie_consent";
  /* v2 added "advertising" for Google ads, which the site no longer uses; that
     category is gone again (narrowing a choice needs no new question). */
  var CONSENT_VERSION = 2;
  var CONSENT_DAYS = 365;

  function readConsent() {
    try {
      var raw = JSON.parse(localStorage.getItem(CONSENT_KEY) || "null");
      if (!raw || raw.v !== CONSENT_VERSION) return null;
      if (Date.now() - (raw.at || 0) > CONSENT_DAYS * 864e5) return null;
      return raw;
    } catch (e) { return null; }
  }

  function saveConsent(prefs, analytics) {
    var value = {
      v: CONSENT_VERSION, at: Date.now(), essential: true,
      preferences: !!prefs, analytics: !!analytics
    };
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(value)); } catch (e) { /* private mode: ask again next time */ }
    window.MCA.consent.current = value;
    try { document.dispatchEvent(new CustomEvent("mca:consent", { detail: value })); } catch (e) { /* old browser */ }
    return value;
  }

  function consentBanner(force) {
    var existing = document.getElementById("cookie-banner");
    if (existing) existing.remove();
    var current = readConsent();
    if (current && !force) return;
    var bar = document.createElement("section");
    bar.id = "cookie-banner";
    bar.className = "cookie-banner";
    bar.setAttribute("role", "dialog");
    bar.setAttribute("aria-live", "polite");
    bar.setAttribute("aria-label", "Cookie preferences");
    bar.innerHTML =
      '<div class="cookie-main">' +
      '<div class="cookie-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5Zm-3.5 7a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3Zm5 6a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3ZM8 15.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg></div>' +
      '<div class="cookie-text"><b>We value your privacy</b>' +
      '<p>We use essential cookies to keep you signed in and to protect your account. With your permission we\'d also use optional cookies to remember your preferences and understand how the site is used. ' +
      'Read our <a href="privacy.html#cookies">Cookie Policy</a>.</p></div>' +
      '<div class="cookie-actions">' +
      '<button class="btn btn-ghost" type="button" data-consent="custom">Customize</button>' +
      '<button class="btn" type="button" data-consent="essential">Essential only</button>' +
      '<button class="btn btn-primary" type="button" data-consent="all">Accept all</button>' +
      "</div></div>" +
      '<div class="cookie-options" hidden>' +
      '<label class="cookie-opt"><span><b>Essential</b><small>Sign-in, security and remembering this choice. The site can\'t work without them.</small></span><em>Always on</em></label>' +
      '<label class="cookie-opt"><span><b>Preferences</b><small>Remember choices such as the last tab or section you opened.</small></span>' +
      '<span class="switch"><input type="checkbox" data-opt="preferences"><i></i></span></label>' +
      '<label class="cookie-opt"><span><b>Analytics</b><small>Anonymous statistics that help us improve pages. Off unless you allow it.</small></span>' +
      '<span class="switch"><input type="checkbox" data-opt="analytics"><i></i></span></label>' +
      '<div class="cookie-actions"><button class="btn btn-primary" type="button" data-consent="save">Save choices</button></div>' +
      "</div>";
    document.body.appendChild(bar);
    if (current) {
      bar.querySelector('[data-opt="preferences"]').checked = !!current.preferences;
      bar.querySelector('[data-opt="analytics"]').checked = !!current.analytics;
    }
    requestAnimationFrame(function () { bar.classList.add("show"); });
    function close() {
      bar.classList.remove("show");
      setTimeout(function () { bar.remove(); }, 300);
    }
    bar.addEventListener("click", function (e) {
      var button = e.target.closest("[data-consent]");
      if (!button) return;
      var choice = button.dataset.consent;
      if (choice === "custom") {
        var box = bar.querySelector(".cookie-options");
        box.hidden = !box.hidden;
        bar.classList.toggle("expanded", !box.hidden);
        return;
      }
      if (choice === "all") saveConsent(true, true);
      else if (choice === "essential") saveConsent(false, false);
      else saveConsent(
        bar.querySelector('[data-opt="preferences"]').checked,
        bar.querySelector('[data-opt="analytics"]').checked
      );
      close();
    });
    if (force) {
      var custom = bar.querySelector('[data-consent="custom"]');
      if (custom) custom.click();
    }
  }

  /* ------------------------------------------------------------- effects
   * 1. A soft light follows the cursor and lights up the pixel grid under it.
   * 2. Cards light their edges (and a faint inner glow) where the cursor is.
   * 3. A few tiny "pixel" sparks trail fast mouse moves - block-game flavour.
   * Off for touch screens and for people who ask for reduced motion. */
  function effects() {
    var fine = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches;
    var calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var root = document.documentElement;

    var cards = ".plan, .card, .cta-box, .calc, .bench, .shot, .auth-card, .download-card";
    // Matched on the fly: pricing cards and others are drawn after page load.
    document.addEventListener("pointermove", function (e) {
      var card = e.target.closest && e.target.closest(cards);
      if (!card) return;
      if (!card.classList.contains("glow-card")) card.classList.add("glow-card");
      var box = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - box.left) + "px");
      card.style.setProperty("--my", (e.clientY - box.top) + "px");
    }, { passive: true });

    if (!fine || calm) return;
    root.classList.add("fx-on");
    var glow = document.createElement("div");
    glow.className = "cursor-light";
    glow.setAttribute("aria-hidden", "true");
    var grid = document.createElement("div");
    grid.className = "cursor-grid";
    grid.setAttribute("aria-hidden", "true");
    document.body.appendChild(grid);
    document.body.appendChild(glow);

    var x = innerWidth / 2, y = innerHeight / 3, tx = x, ty = y, raf = 0, lastSpark = 0, lastX = x, lastY = y;
    var colours = ["#8aa0ff", "#4f63f5", "#3dd68c", "#f5b74a", "#b79cff"];
    function frame() {
      x += (tx - x) * 0.18;
      y += (ty - y) * 0.18;
      root.style.setProperty("--cx", x.toFixed(1) + "px");
      root.style.setProperty("--cy", y.toFixed(1) + "px");
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(frame) : 0;
    }
    document.addEventListener("pointermove", function (e) {
      tx = e.clientX; ty = e.clientY;
      root.classList.add("fx-active");
      if (!raf) raf = requestAnimationFrame(frame);
      var now = performance.now(), speed = Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY);
      lastX = e.clientX; lastY = e.clientY;
      if (speed > 26 && now - lastSpark > 45 && !e.target.closest("input, textarea, select, .pixel-grid, #grid")) {
        lastSpark = now;
        var spark = document.createElement("i");
        spark.className = "pixel-spark";
        spark.style.left = e.clientX + "px";
        spark.style.top = e.clientY + "px";
        spark.style.background = colours[Math.floor(Math.random() * colours.length)];
        spark.style.setProperty("--dx", (Math.random() * 40 - 20).toFixed(0) + "px");
        spark.style.setProperty("--dy", (Math.random() * 30 + 14).toFixed(0) + "px");
        document.body.appendChild(spark);
        setTimeout(function () { spark.remove(); }, 750);
      }
    }, { passive: true });
    document.addEventListener("pointerleave", function () { root.classList.remove("fx-active"); });
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) root.classList.remove("fx-active"); });
  }

  /** Legal pages: highlight the section being read in the side list. */
  function legalToc() {
    var links = document.querySelectorAll(".legal-toc a[href^='#']");
    if (!links.length) return;
    // A phone has no room for the side list: the same links sit in a box above the text.
    var place = document.querySelector(".prose .legal-changes") || document.querySelector(".prose .updated") || document.querySelector(".prose h1");
    if (place) {
      var box = document.createElement("details"), nav = document.createElement("nav");
      box.className = "legal-changes legal-menu";
      box.innerHTML = "<summary>On this page</summary>";
      nav.setAttribute("aria-label", "On this page");
      links.forEach(function (a) { nav.appendChild(a.cloneNode(true)); });
      nav.addEventListener("click", function (e) { if (e.target.closest("a")) box.open = false; });
      box.appendChild(nav);
      place.insertAdjacentElement("afterend", box);
    }
    if (!("IntersectionObserver" in window)) return;
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("active"); });
        var a = byId[entry.target.id];
        if (a) a.classList.add("active");
      });
    }, { rootMargin: "-90px 0px -70% 0px" });
    Object.keys(byId).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) spy.observe(section);
    });
  }

  /* ------------------------------------------------------ seasonal look
   * Theme, promotion and banner come from the admin panel (Live settings) via
   * GET /v1/public/site. The last answer is cached so the next page opens in
   * the right colours straight away. ?theme=<id> previews a theme locally. */
  var LOOK_KEY = "mca_site_look";
  var THEME_IDS = ["classic", "halloween", "black_friday", "cyber_monday", "autumn", "christmas", "winter",
    "new_year", "valentines", "spring", "easter", "summer"];
  var FX = {
    halloween: { items: ["🦇", "🎃", "👻", "🦇"], n: 12 },
    black_friday: { items: ["🏷️", "🛍️", "💸"], n: 8 },
    cyber_monday: { items: ["⚡", "💻", "⚡"], n: 9 },
    autumn: { items: ["🍂", "🍁", "🍂"], n: 14 },
    christmas: { items: ["❄️", "❄️", "🎄", "🎁", "❄️"], n: 18 },
    winter: { items: ["❄️", "❅", "❆"], n: 20 },
    new_year: { items: ["🎉", "✨", "🎆", "✨"], n: 12, rise: true },
    valentines: { items: ["💖", "💕", "💗"], n: 12, rise: true },
    spring: { items: ["🌸", "🌷", "🌸"], n: 12 },
    easter: { items: ["🥚", "🐣", "🌷"], n: 10 },
    summer: { items: ["☀️", "🌴", "🍉"], n: 8, rise: true }
  };
  var GREET = {
    halloween: ["🎃", "Happy Halloween from MyCraftingAI"],
    black_friday: ["🏷️", "Black Friday at MyCraftingAI"],
    cyber_monday: ["⚡", "Cyber Monday at MyCraftingAI"],
    autumn: ["🍂", "Cosy autumn modding"],
    christmas: ["🎄", "Merry Christmas from MyCraftingAI"],
    winter: ["❄️", "Winter modding season"],
    new_year: ["🎆", "Happy New Year from MyCraftingAI"],
    valentines: ["💖", "Happy Valentine's Day"],
    spring: ["🌸", "Spring is here"],
    easter: ["🐣", "Happy Easter from MyCraftingAI"],
    summer: ["☀️", "Summer modding season"]
  };

  function previewTheme() {
    var m = /[?&]theme=([a-z_]+)/.exec(location.search);
    return m && THEME_IDS.indexOf(m[1]) >= 0 ? m[1] : "";
  }
  function cachedLook() {
    try { return JSON.parse(localStorage.getItem(LOOK_KEY) || "null"); } catch (e) { return null; }
  }
  function isAdminPage() { return document.body && document.body.dataset.page === "admin"; }

  function setTheme(look) {
    var theme = previewTheme() || (look && look.theme) || "classic";
    if (THEME_IDS.indexOf(theme) < 0 || isAdminPage()) theme = "classic";
    document.documentElement.setAttribute("data-theme", theme);
    themeShots(theme);
    return theme;
  }

  /* App screenshots follow the site's look: the app wears the same seasonal
     theme, so assets/img/shots/<theme>/ holds a set for every look. */
  var SHOT_RE = /assets\/img\/shots\/[a-z_]+\//;
  function themeShots(theme) {
    var folder = "assets/img/shots/" + theme + "/";
    function swap(el, attr) {
      var value = el.getAttribute(attr);
      if (value && SHOT_RE.test(value)) {
        var next = value.replace(SHOT_RE, folder);
        if (next !== value) el.setAttribute(attr, next);
      }
    }
    document.querySelectorAll("img[src*='assets/img/shots/']").forEach(function (el) { swap(el, "src"); });
    document.querySelectorAll("[data-shot*='assets/img/shots/']").forEach(function (el) { swap(el, "data-shot"); });
  }
  window.MCA = window.MCA || {};
  window.MCA.themeShots = themeShots;

  function themeEffects(theme, on) {
    var old = document.querySelector(".theme-fx");
    if (old) old.remove();
    var spec = FX[theme];
    if (!spec || !on || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    var layer = document.createElement("div");
    layer.className = "theme-fx" + (spec.rise ? " float" : "");
    layer.setAttribute("aria-hidden", "true");
    var count = window.innerWidth < 700 ? Math.ceil(spec.n / 2) : spec.n;
    for (var i = 0; i < count; i++) {
      var el = document.createElement("i");
      el.textContent = spec.items[i % spec.items.length];
      el.style.left = (Math.random() * 100).toFixed(1) + "%";
      el.style.fontSize = (12 + Math.random() * 14).toFixed(0) + "px";
      el.style.animationDuration = (11 + Math.random() * 12).toFixed(1) + "s";
      el.style.animationDelay = (-Math.random() * 20).toFixed(1) + "s";
      el.style.setProperty("--sway", (Math.random() * 80 - 40).toFixed(0) + "px");
      layer.appendChild(el);
    }
    document.body.appendChild(layer);
  }

  /** The admin's small print only repeats "for your first month", which the offer says already. */
  function saysMonths(promo) {
    return promo.months === 1 && /^\s*(only\s+)?(for\s+)?(the\s+|your\s+)?first month( only)?\.?\s*$/i.test(promo.terms || "");
  }
  window.MCA.promoSaysMonths = saysMonths;

  function seasonStrip(theme, look) {
    var old = document.querySelector(".season-strip");
    if (old) old.remove();
    var promo = look && look.promotion;
    var greet = GREET[theme];
    if (!greet && !promo) return;
    var key = "mca_strip_dismissed", id = theme + "|" + (promo ? JSON.stringify(promo.plans) + JSON.stringify(promo.topup || null) + promo.label : "");
    try { if (localStorage.getItem(key) === id) return; } catch (e) { /* private mode */ }
    var planIds = promo ? (Array.isArray(promo.plans) ? promo.plans : Object.keys(promo.plans || {})) : [];
    var topPct = promo && promo.topup ? Number(promo.topup.percent) || 0 : 0;
    var plans = planIds.map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join(", ")
      .replace(/, ([^,]*)$/, " and $1");
    var planPcts = promo && promo.plans && !Array.isArray(promo.plans)
      ? planIds.map(function (id) { return Number((promo.plans[id] || {}).percent) || 0; }) : [];
    var maxPct = planPcts.length ? Math.max.apply(null, planPcts) : (promo ? (promo.percent || promo.maxPercent) : 0);
    var minPct = planPcts.length ? Math.min.apply(null, planPcts) : (promo ? (promo.percent || promo.minPercent) : 0);
    var months = promo && promo.months ? (promo.months === 1 ? "first month" : "first " + promo.months + " months") : "";
    var bar = document.createElement("div");
    bar.className = "season-strip" + (promo ? " has-deal" : "");
    bar.innerHTML = '<div class="wrap">' +
      (greet ? '<span class="em" aria-hidden="true">' + greet[0] + "</span>" : "") +
      '<span class="say">' + (greet ? '<b class="greet">' + escapeHtml(greet[1]) + "</b>" : "") +
      (promo ? '<span class="deal"><b>' + escapeHtml(promo.label) + ":</b> " +
        (planIds.length ? (maxPct === minPct ? maxPct + "% off " : "up to " + maxPct + "% off ") + escapeHtml(plans) +
          (months ? " in your " + months : "") : "") +
        (topPct ? (planIds.length ? ", " : "") + topPct + "% off Coin top-ups" : "") +
        (promo.terms && !saysMonths(promo) ? " &middot; " + escapeHtml(promo.terms) : "") + "</span>" : "") + "</span>" +
      (promo ? (planIds.length ? '<a class="go" href="index.html#pricing">See plans &rarr;</a>' : '<a class="go" href="index.html#topup">Buy Coins &rarr;</a>') : "") +
      '<button type="button" aria-label="Hide">&times;</button></div>';
    bar.querySelector("button").addEventListener("click", function () {
      try { localStorage.setItem(key, id); } catch (e) { /* ignore */ }
      bar.remove();
    });
    var header = document.querySelector("[data-site-header]");
    if (header && header.parentNode) header.parentNode.insertBefore(bar, header.nextSibling);
  }

  function applyLook(look) {
    window.MCA.look = look || {};
    var theme = setTheme(look);
    if (isAdminPage()) return;
    themeEffects(theme, !look || look.effects !== false);
    seasonStrip(theme, look);
    try { document.dispatchEvent(new CustomEvent("mca:look", { detail: window.MCA.look })); } catch (e) { /* old browser */ }
  }

  // Right away (before the first paint) from the cached answer.
  window.MCA = window.MCA || {};
  setTheme(cachedLook());

  function siteLook() {
    var api = window.MCA && window.MCA.api;
    var cached = cachedLook();
    applyLook(cached || { theme: "classic" });
    if (!api || !api.site) return;
    api.site().then(function (look) {
      try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch (e) { /* private mode */ }
      if (JSON.stringify(look) !== JSON.stringify(cached)) applyLook(look);
      announcementBar(look && look.announcement);
    }, function () { /* keep the cached look */ });
  }

  /** Banner set from the admin panel (Settings > Announcement). Dismissable. */
  function announcementBar(a) {
    if (isAdminPage()) return;
    (function () {
      if (!a || !a.text) return;
      var key = "mca_notice_dismissed";
      try { if (localStorage.getItem(key) === String(a.id || a.text)) return; } catch (e) { /* private mode */ }
      var bar = document.createElement("div");
      bar.className = "site-notice " + (a.level || "info");
      bar.setAttribute("role", "status");
      var link = a.link && /^(https:\/\/|\/)/.test(a.link)
        ? ' <a href="' + escapeHtml(a.link) + '">' + escapeHtml(a.linkText || "Learn more") + " &rarr;</a>" : "";
      bar.innerHTML = '<div class="wrap"><span>' + escapeHtml(a.text) + link + '</span>' +
        '<button type="button" aria-label="Dismiss">&times;</button></div>';
      bar.querySelector("button").addEventListener("click", function () {
        try { localStorage.setItem(key, String(a.id || a.text)); } catch (e) { /* ignore */ }
        bar.remove();
      });
      var header = document.querySelector("[data-site-header]");
      if (header && header.parentNode) header.parentNode.insertBefore(bar, header.nextSibling);
      else document.body.insertBefore(bar, document.body.firstChild);
    })();
  }

  /** A picture on its own, as large as the window allows. */
  function larger(img) {
    var box = document.createElement("dialog");
    if (!box.showModal) { window.open(img.src, "_blank", "noopener"); return; }
    box.className = "zoom";
    box.setAttribute("aria-label", img.alt);
    var picture = new Image();
    picture.src = img.src;
    picture.alt = img.alt;
    var close = document.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.innerHTML = "&times;";
    box.append(picture, close);
    box.addEventListener("click", function () { box.close(); });
    box.addEventListener("close", function () { document.documentElement.style.overflow = ""; box.remove(); });
    document.body.appendChild(box);
    document.documentElement.style.overflow = "hidden";
    box.showModal();
    close.focus();
  }

  /** Screenshots inside a .shot-zoom button open larger. */
  function shotZoom() {
    document.addEventListener("click", function (e) {
      var button = e.target.closest(".shot-zoom"), img = button && button.querySelector("img");
      if (img) larger(img);
    });
  }

  function cookieSettingsLinks() {
    document.addEventListener("click", function (e) {
      var link = e.target.closest("[data-cookie-settings]");
      if (!link) return;
      e.preventDefault();
      consentBanner(true);
    });
  }

  window.MCA = window.MCA || {};
  window.MCA.consent = {
    current: readConsent(),
    allows: function (kind) { var c = readConsent(); return kind === "essential" || !!(c && c[kind]); },
    open: function () { consentBanner(true); }
  };
  /** latest.json's notes ("- **Title**: text" per line) as [{title, text}], safe for innerHTML. */
  window.MCA.releaseNotes = function (notes) {
    function safe(t) { return escapeHtml(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); }
    return String(notes || "").split(/\r?\n/).map(function (line) { return line.replace(/^\s*[-*]\s+/, "").trim(); }).filter(Boolean)
      .map(function (line) {
        var m = /^\*\*(.+?)\*\*\s*:?\s*(.*)$/.exec(line);
        if (!m) return { title: "", text: safe(line) };
        return { title: escapeHtml(m[1]), text: safe(m[2].charAt(0).toUpperCase() + m[2].slice(1)) };
      });
  };
  window.MCA.modal = modal;
  window.MCA.escapeHtml = escapeHtml;
  legalGate();  // before any page script asks for the account
  window.MCA.formatTokens = function (n) {
    if (n === null || n === undefined) return "Custom";
    if (n >= 1e6) return (n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "M";
    if (n >= 1e3) return (n / 1e3).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "K";
    return String(n);
  };

  document.addEventListener("DOMContentLoaded", function () {
    header();
    footer();
    reveal();
    previewBanner();
    accountChip();
    sessionLinks();
    contactLinks();
    cookieSettingsLinks();
    shotZoom();
    legalToc();
    siteLook();
    setTimeout(function () { consentBanner(false); }, 700);
    effects();
  });
})();

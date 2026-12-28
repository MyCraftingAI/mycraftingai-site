/*
 * Account API client.
 *
 * Three modes, chosen automatically:
 *   live     MCA_CONFIG.apiBase is set: every call goes to your server
 *            (session = HttpOnly cookie on .mycraftingai.com, never readable here).
 *   preview  apiBase is empty AND the page runs on your own computer
 *            (file://, localhost): a local in-browser stand-in so every flow can
 *            be clicked through. Nothing leaves the browser. Clearly labelled.
 *   offline  apiBase is empty on the public site: calls fail with "not_live" and
 *            the pages say accounts are opening soon. No fake success, ever.
 *
 * The server contract is documented in docs/SERVER_API.md.
 */
(function () {
  "use strict";

  var cfg = window.MCA_CONFIG || {};
  var base = String(cfg.apiBase || "").replace(/\/+$/, "");
  var local = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var mode = base ? "live" : (local ? "preview" : "offline");

  function ApiError(code, message, status) {
    this.code = code || "error";
    this.message = message || "Something went wrong. Please try again.";
    this.status = status || 0;
  }
  ApiError.prototype = Object.create(Error.prototype);

  var MESSAGES = {
    not_live: "Accounts open very soon. We are finishing the sign-in server.",
    network: "Can't reach MyCraftingAI right now. Check your connection and try again.",
    invalid_credentials: "That email/username and password don't match.",
    email_taken: "An account with this email already exists. Try signing in.",
    email_not_verified: "Verify your email first. We sent you a 6-digit code.",
    invalid_code: "That code is wrong or has expired.",
    weak_password: "Use at least 8 characters with a letter and a number.",
    rate_limited: "Too many attempts. Wait a minute and try again.",
    unauthorized: "Please sign in again.",
    invalid_state: "This sign-in link is not valid any more. Start again from the app.",
    two_factor_required: "Enter the 6-digit code we emailed you.",
    challenge_expired: "This sign-in has expired. Please sign in again.",
    too_many_codes: "Too many codes requested. Please sign in again.",
    terms_required: "Please agree to the Terms of Service and Privacy Policy to continue.",
    legal_outdated: "The Terms and Privacy Policy were just updated. Please review the latest version.",
    username_taken: "That username is taken. Try another one.",
    invalid_username: "Usernames are 3-32 letters, numbers, dots, dashes or underscores."
  };

  /** Preview mode only: the Terms version the local stand-in asks for. */
  var PREVIEW_LEGAL = "2026-11-12";

  function fail(code, status, message) {
    return Promise.reject(new ApiError(code, message || MESSAGES[code], status));
  }

  /* ------------------------------------------------------------- live */
  function live(method, path, body) {
    var options = {
      method: method,
      credentials: "include",
      headers: { "Accept": "application/json" }
    };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    return fetch(base + path, options).then(function (response) {
      if (response.status === 204) return {};
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (response.ok) return data;
        var err = (data && data.error) || {};
        var failure = new ApiError(err.code || "error", err.message || MESSAGES[err.code], response.status);
        failure.data = err;  // extra fields, e.g. the email a verification code went to
        throw failure;
      });
    }, function () {
      throw new ApiError("network", MESSAGES.network, 0);
    });
  }

  /* ---------------------------------------------------------- preview */
  var store = {
    get: function (key, fallback) {
      try { var raw = localStorage.getItem("mca_preview_" + key); return raw ? JSON.parse(raw) : fallback; }
      catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem("mca_preview_" + key, JSON.stringify(value)); } catch (e) { /* private mode */ }
    }
  };

  function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve("plain:" + text);
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    });
  }

  function sixDigits() { return String(Math.floor(100000 + Math.random() * 900000)); }
  function delay(value) { return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, 450); }); }
  function today() { return new Date().toISOString().slice(0, 10); }

  function publicUser(user) {
    var plans = (window.MCA_PLANS && window.MCA_PLANS.plans) || [];
    var plan = plans.filter(function (p) { return p.id === user.plan; })[0] || plans[0] || { id: "free", name: "Free", dailyCoins: 10 };
    var usage = user.usage && user.usage.day === today() ? user.usage.used : 0;  // milli-coins
    var reset = new Date(); reset.setUTCHours(24, 0, 0, 0);
    var sub = user.subscription || null;
    var limit = (plan.dailyCoins || 0) * 1000;
    return {
      user: { email: user.email, name: user.name, provider: user.provider || "password", created: user.created },
      plan: { id: plan.id, name: plan.name, dailyCoins: plan.dailyCoins },
      usage: { usedToday: usage, dailyLimit: limit, resetsAt: reset.toISOString(), period: "day",
               allowance: limit, allowanceLeft: Math.max(0, limit - usage),
               coins: { balance: (limit - usage) / 1000, allowance: limit / 1000, allowanceLeft: Math.max(0, limit - usage) / 1000,
                        spent: usage / 1000, topupLeft: 0, giftLeft: 0, debt: 0, bonus: 0, blocked: limit - usage <= 0, unlimited: false } },
      settings: previewSettings(user),
      subscription: sub ? previewSub(sub) : null,
      legal: {
        version: PREVIEW_LEGAL, summary: user.legalSummary || "", publishedAt: null,
        accepted: user.terms === PREVIEW_LEGAL, acceptedVersion: user.terms || null, acceptedAt: null,
        needsUsername: !!user.needsUsername, termsUrl: "terms.html", privacyUrl: "privacy.html"
      }
    };
  }

  function previewNameTaken(users, name, me) {
    var key = String(name || "").toLowerCase();
    return Object.keys(users).some(function (k) { return k !== me && String(users[k].name || "").toLowerCase() === key; });
  }

  function previewSettings(user) {
    var s = user.settings || {};
    return {
      email_notifications_enabled: s.email_notifications_enabled !== false,
      security_alerts_enabled: s.security_alerts_enabled !== false,
      billing_emails_enabled: s.billing_emails_enabled !== false,
      two_factor_enabled: false
    };
  }

  function previewSub(sub) {
    var active = sub.status === "active";
    return {
      plan: sub.plan, planName: sub.planName || sub.plan, status: sub.status,
      renewsAt: active ? sub.renewsAt : null, endsAt: sub.endsAt || null,
      cancelled: sub.status === "cancelled", canCancel: active, canResume: sub.status === "cancelled",
      hasPortal: false, portalUrl: ""
    };
  }

  function preview(method, path, body) {
    var users = store.get("users", {});
    var session = store.get("session", null);
    body = body || {};
    var email = String(body.email || "").trim().toLowerCase();

    switch (method + " " + path) {
      case "GET /v1/users/usage/features": {
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        var feats = ["assistant", "model", "texture", "converter", "background"], periods = {};
        ["today", "week", "month", "lastMonth", "all"].forEach(function (p) {
          periods[p] = {};
          feats.forEach(function (f) { periods[p][f] = { coins: 0, requests: 0 }; });
        });
        var days = [];
        for (var i = 29; i >= 0; i--) days.push({ day: new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), coins: 0 });
        return delay({ features: feats, periods: periods, daily: days, since: null, timezone: "UTC", weekStarts: "monday" });
      }
      case "POST /v1/auth/signup":
        if (users[email]) return delay().then(function () { return fail("email_taken", 409); });
        return sha256(body.password).then(function (hash) {
          var code = sixDigits();
          users[email] = { email: email, name: body.name || email.split("@")[0], hash: hash, verified: false, code: code, plan: body.plan === "free" ? "free" : "free", created: new Date().toISOString(), terms: body.acceptTerms ? PREVIEW_LEGAL : null };
          store.set("users", users);
          return delay({ status: "verify_email", previewCode: code });
        });
      case "POST /v1/auth/resend":
        if (!users[email]) return delay({ status: "sent" });
        users[email].code = sixDigits(); store.set("users", users);
        return delay({ status: "sent", previewCode: users[email].code });
      case "POST /v1/auth/verify":
        if (!users[email] || users[email].code !== String(body.code)) return delay().then(function () { return fail("invalid_code", 400); });
        users[email].verified = true; users[email].code = null; store.set("users", users);
        store.set("session", { email: email });
        return delay(publicUser(users[email]));
      case "POST /v1/auth/login":
        return sha256(body.password).then(function (hash) {
          var user = users[email];
          if (!user || user.hash !== hash) return delay().then(function () { return fail("invalid_credentials", 401); });
          if (!user.verified) {
            user.code = sixDigits(); store.set("users", users);
            return delay().then(function () { return fail("email_not_verified", 403, MESSAGES.email_not_verified + " (Preview code: " + user.code + ")"); });
          }
          store.set("session", { email: email });
          return delay(publicUser(user));
        });
      case "POST /v1/auth/logout":
        store.set("session", null);
        return delay({});
      case "POST /v1/auth/forgot":
        if (users[email]) { users[email].reset = sixDigits(); store.set("users", users); return delay({ status: "sent", previewCode: users[email].reset }); }
        return delay({ status: "sent" });
      case "POST /v1/auth/reset":
        if (!users[email] || users[email].reset !== String(body.code)) return delay().then(function () { return fail("invalid_code", 400); });
        return sha256(body.password).then(function (hash) {
          users[email].hash = hash; users[email].reset = null; users[email].verified = true;
          store.set("users", users);
          return delay({});
        });
      case "GET /v1/me":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        return delay(publicUser(users[session.email]));
      case "GET /v1/users/settings":
      case "PATCH /v1/users/settings":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        var me = users[session.email];
        if (method === "PATCH") {
          me.settings = me.settings || {};
          Object.keys(body).forEach(function (k) { me.settings[k] = !!body[k]; });
          store.set("users", users);
        }
        return delay(previewSettings(me));
      case "POST /v1/billing/cancel":
      case "POST /v1/billing/resume":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        var owner = users[session.email], s = owner.subscription;
        var cancelling = path.slice(-6) === "cancel";
        if (!s || (cancelling ? s.status !== "active" : s.status !== "cancelled")) {
          return delay().then(function () { return fail("no_subscription", 400, cancelling ? "There's no active subscription to cancel on this account." : "There's no cancelled subscription to resume."); });
        }
        if (cancelling) { s.status = "cancelled"; s.endsAt = s.renewsAt; } else { s.status = "active"; s.endsAt = null; }
        store.set("users", users);
        return delay({ subscription: previewSub(s) });
      case "POST /v1/billing/subscribe":
      case "POST /v1/billing/topup":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        // Preview: no payments leave this computer.
        return delay().then(function () {
          return fail("billing_unavailable", 503, "Preview mode: checkout opens on the live site with your Dodo Payments keys.");
        });
      case "DELETE /v1/users/me":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        if (body.confirm !== "DELETE") return delay().then(function () { return fail("confirm_required", 400, "Type DELETE to confirm."); });
        delete users[session.email]; store.set("users", users); store.set("session", null);
        return delay({});
      case "POST /v1/desktop/code":
        if (!session) return delay().then(function () { return fail("unauthorized", 401); });
        return delay({ code: sixDigits() + sixDigits(), expiresIn: 120 });
      case "POST /v1/rewards/watch/info":
      case "POST /v1/rewards/watch/start":
      case "POST /v1/rewards/watch/beat":
      case "POST /v1/rewards/watch/complete":
        // Local stand-in for the unlock page, same rules as the server: only time
        // between close heartbeats (a visible page) counts; 6 s minimum here.
        var tickets = store.get("reward_tickets", {});
        var t = tickets[body.ticket] || { kind: /tex/i.test(body.ticket || "") ? "textures" : "build", status: "pending", began: 0, h: 0, w: 0 };
        var minSeconds = 6, now = Date.now(), action = path.split("/").pop();
        if (action === "start") { if (!t.began) { t.began = now; t.status = "watching"; } t.h = now; }
        if ((action === "beat" || action === "complete") && !t.began && t.status !== "granted") {
          return delay().then(function () { return fail("not_started", 409, "Start the ad first."); });
        }
        if (action === "beat" && t.status !== "granted") {
          var gap = (now - (t.h || now)) / 1000;
          if (gap > 0 && gap <= 4) t.w = (t.w || 0) + gap;
          t.h = now;
        }
        if (action === "complete" && t.status !== "granted") {
          if ((t.w || 0) < minSeconds) {
            var wait = Math.ceil(minSeconds - (t.w || 0));
            tickets[body.ticket] = t; store.set("reward_tickets", tickets);
            return delay().then(function () {
              var e = new ApiError("too_early", "The ad hasn't finished yet.", 409);
              e.data = { retryAfter: wait };
              throw e;
            });
          }
          t.status = "granted";
        }
        tickets[body.ticket] = t; store.set("reward_tickets", tickets);
        return delay({
          kind: t.kind,
          title: t.kind === "build" ? "Unlock one Build & Run" : "Unlock Texture Studio",
          reward: t.kind === "build" ? "1 Build & Run" : "5 minutes of Texture Studio",
          status: t.status, minSeconds: minSeconds, watchedSeconds: Math.floor(t.w || 0),
          secondsLeft: Math.max(0, Math.ceil(minSeconds - (t.w || 0))), beatSeconds: 2
        });
      case "POST /v1/contact":
        if (!body || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email || "")) return delay().then(function () { return fail("validation", 422, "Enter a valid email address."); });
        return delay({ status: "received" });
      case "POST /v1/preview/google":
        var gmail = "preview.user@gmail.com";
        users[gmail] = users[gmail] || { email: gmail, name: "Preview", hash: "-", verified: true, plan: "free", provider: "google", created: new Date().toISOString(), needsUsername: true, terms: null };
        store.set("users", users); store.set("session", { email: gmail });
        return delay(publicUser(users[gmail]));
      case "POST /v1/users/legal/accept":
      case "POST /v1/users/onboarding":
        if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
        var who = users[session.email];
        if (body.version && body.version !== PREVIEW_LEGAL) return delay().then(function () { return fail("legal_outdated", 409); });
        if (path === "/v1/users/onboarding") {
          if (!body.acceptTerms) return delay().then(function () { return fail("terms_required", 400); });
          if (!/^[A-Za-z0-9_.-]{3,32}$/.test(String(body.username || ""))) return delay().then(function () { return fail("invalid_username", 400); });
          if (previewNameTaken(users, body.username, session.email)) return delay().then(function () { return fail("username_taken", 409); });
          who.name = body.username; who.needsUsername = false;
        }
        who.terms = PREVIEW_LEGAL;
        store.set("users", users);
        return delay(publicUser(who));
    }
    if (method === "GET" && path.indexOf("/v1/users/username-available?") === 0) {
      if (!session || !users[session.email]) return delay().then(function () { return fail("unauthorized", 401); });
      var wanted = new URLSearchParams(path.split("?")[1]).get("name") || "";
      if (!/^[A-Za-z0-9_.-]{3,32}$/.test(wanted)) return delay({ available: false, reason: MESSAGES.invalid_username });
      return delay(previewNameTaken(users, wanted, session.email)
        ? { available: false, reason: "That username is taken." } : { available: true, reason: "" });
    }
    return fail("error", 404, "Unknown preview route " + path);
  }

  /* -------------------------------------------------------- time zone */
  /* Statistics (any request with ?range=) come back in the viewer's time zone: days start at
     their own midnight and hour bars show their own clock. The admin panel can pick another
     zone; it is kept in this browser only. */
  var TZ_KEY = "mca_admin_tz";
  function browserZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (e) { return "UTC"; }
  }
  function statsZone() {
    try { return localStorage.getItem(TZ_KEY) || browserZone(); } catch (e) { return browserZone(); }
  }
  function withZone(path) {
    return /[?&]range=/.test(path) && !/[?&]tz=/.test(path) ? path + "&tz=" + encodeURIComponent(statsZone()) : path;
  }
  window.MCA_TZ = {
    get: statsZone,
    browser: browserZone,
    /** "" = follow this computer's zone. */
    set: function (zone) {
      try { if (zone) localStorage.setItem(TZ_KEY, zone); else localStorage.removeItem(TZ_KEY); } catch (e) { /* private mode */ }
    },
    custom: function () { try { return !!localStorage.getItem(TZ_KEY); } catch (e) { return false; } }
  };

  function request(method, path, body) {
    if (mode === "live") return live(method, withZone(path), body);
    if (mode === "preview") return preview(method, path, body);
    return fail("not_live", 503);
  }

  /* -------------------------------------------------------- presence */
  /* While a signed-in page is open it says so every 30 s, and "offline" when it closes,
     so the admin panel can show "Online" / "Last seen". Starts after /me succeeds. */
  var PRESENCE_MS = 30000, beat = null;
  function presenceSend(state) {
    if (state === "offline") {
      try {
        fetch(base + "/v1/users/presence", {
          method: "POST", credentials: "include", keepalive: true,
          headers: { "Accept": "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ state: "offline" })
        }).catch(function () { /* closing anyway */ });
      } catch (e) { /* very old browser */ }
      return;
    }
    live("POST", "/v1/users/presence", { state: "online" }).then(function (r) {
      // A pop-up message from the team is waiting: ui.js fetches and shows it.
      if (r && r.popups) { try { document.dispatchEvent(new CustomEvent("mca:popups", { detail: r.popups })); } catch (e) { /* old browser */ } }
    }, function (e) {
      if (e && e.status === 401) presenceStop();  // signed out
    });
  }
  function presenceStop() { if (beat) { clearInterval(beat); beat = null; } }
  function presenceStart() {
    if (beat || mode !== "live") return;
    beat = setInterval(function () { presenceSend("online"); }, PRESENCE_MS);
    if (!presenceStart.wired) {
      presenceStart.wired = true;
      window.addEventListener("pagehide", function () { if (beat) presenceSend("offline"); });
      window.addEventListener("pageshow", function (e) { if (e.persisted && beat) presenceSend("online"); });
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible" && beat) presenceSend("online");
      });
    }
  }
  function me() {
    return request("GET", "/v1/me").then(function (data) { presenceStart(); return data; });
  }

  /** Only same-site relative paths are allowed as a post-login destination. */
  function safeNext(value) {
    var next = String(value || "");
    if (!next || /^[a-z][a-z0-9+.-]*:/i.test(next) || next.indexOf("//") === 0 || next.indexOf("\\") !== -1) return "account.html";
    return next;
  }

  window.MCA = window.MCA || {};
  window.MCA.api = {
    mode: mode,
    messages: MESSAGES,
    ApiError: ApiError,
    safeNext: safeNext,
    signup: function (d) { return request("POST", "/v1/auth/signup", d); },
    resend: function (d) { return request("POST", "/v1/auth/resend", d); },
    verify: function (d) { return request("POST", "/v1/auth/verify", d); },
    login: function (d) { return request("POST", "/v1/auth/login", d); },
    logout: function () { presenceStop(); return request("POST", "/v1/auth/logout", {}); },
    forgot: function (d) { return request("POST", "/v1/auth/forgot", d); },
    reset: function (d) { return request("POST", "/v1/auth/reset", d); },
    me: me,
    /** Coins per app feature: today / this week / this month / last month / all time, plus 30 days. */
    usageByFeature: function () { return request("GET", "/v1/users/usage/features"); },
    desktopCode: function (d) { return request("POST", "/v1/desktop/code", d); },
    /** Website contact forms: topic "sales" goes to contact@, "support" to support@. */
    contact: function (d) { return request("POST", "/v1/contact", d); },
    /** Terms of Service + Privacy Policy: agree to the current version. */
    legal: {
      accept: function (version) { return request("POST", "/v1/users/legal/accept", { version: version || null }); }
    },
    /** Welcome step after a Google sign-up: username + Terms/Privacy agreement. */
    onboarding: function (d) { return request("POST", "/v1/users/onboarding", d); },
    usernameAvailable: function (name) { return request("GET", "/v1/users/username-available?name=" + encodeURIComponent(name)); },
    /** Permanently delete the signed-in account (server wants "DELETE" + password). */
    deleteAccount: function (confirm, password) { return request("DELETE", "/v1/users/me", { confirm: confirm, password: password || "" }); },
    /** Discord: connect the account ({url} to open), its tier and booster status, disconnect. */
    discord: {
      status: function () { return request("GET", "/v1/discord/status"); },
      link: function () { return request("POST", "/v1/discord/link", {}); },
      unlink: function () { return request("DELETE", "/v1/discord/link"); }
    },
    /** Email preferences (codes and critical notices can't be switched off). */
    settings: {
      get: function () { return request("GET", "/v1/users/settings"); },
      update: function (changes) { return request("PATCH", "/v1/users/settings", changes); }
    },
    /** Subscription: cancel at the end of the paid period, or resume before it ends. */
    billing: {
      get: function () { return request("GET", "/v1/billing"); },
      cancel: function () { return request("POST", "/v1/billing/cancel", {}); },
      resume: function () { return request("POST", "/v1/billing/resume", {}); },
      /** Plan checkout session ({checkoutUrl}) for our overlay, billed monthly ("month", the default) or yearly ("year"). */
      subscribe: function (plan, interval) {
        return request("POST", "/v1/billing/subscribe", { plan: plan, interval: interval === "year" ? "year" : "month" });
      },
      /** Token top-up: the server prices it and returns a checkout session for the overlay. */
      topup: function (coins) { return request("POST", "/v1/billing/topup", { coins: coins }); },
      topups: function () { return request("GET", "/v1/billing/topups"); },
      /** One-time link to the Dodo Payments customer portal (card, invoices). */
      portal: function () { return request("GET", "/v1/billing/portal"); }
    },
    /** Plans, feature matrix and top-up pricing exactly as set in the admin panel. */
    pricing: function () {
      if (mode !== "live") return Promise.reject(new ApiError("not_live", "Pricing loads from the live server.", 503));
      return live("GET", "/v1/public/pricing");
    },
    /** Free plan ad unlocks: the unlock page holds a single-use ticket, no session. */
    rewards: {
      info: function (ticket) { return request("POST", "/v1/rewards/watch/info", { ticket: ticket }); },
      start: function (ticket) { return request("POST", "/v1/rewards/watch/start", { ticket: ticket }); },
      beat: function (ticket) { return request("POST", "/v1/rewards/watch/beat", { ticket: ticket }); },
      complete: function (ticket, source) { return request("POST", "/v1/rewards/watch/complete", { ticket: ticket, source: source || "" }); }
    },
    /** Sponsorships (/advertise): no account - a campaign link (id + token) opens its dashboard. */
    sponsors: (function () {
      function call(method, path, body, token) {
        if (mode !== "live") return fail("not_live", 503, "Sponsorships load from the live server.");
        var options = { method: method, credentials: "include", headers: { "Accept": "application/json" } };
        if (token) options.headers["X-Campaign-Token"] = token;
        if (body !== undefined) { options.headers["Content-Type"] = "application/json"; options.body = JSON.stringify(body); }
        return fetch(base + withZone(path), options).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (r.ok) return d;
            var err = (d && d.error) || {};
            var failure = new ApiError(err.code || "error", err.message || MESSAGES[err.code], r.status);
            failure.data = err; throw failure;
          });
        }, function () { throw new ApiError("network", MESSAGES.network, 0); });
      }
      function quiet(path, body) {  // counters: never block, never fail
        if (mode !== "live") return;
        try {
          fetch(base + path, { method: "POST", credentials: "omit", keepalive: true,
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }).catch(function () { /* ignore */ });
        } catch (e) { /* old browser */ }
      }
      return {
        live: mode === "live",
        base: base,
        offer: function () { return call("GET", "/v1/sponsors/offer"); },
        /** Raw upload of the banner image or video; resolves {banner, width, height, shape, media, seconds}. */
        upload: function (file, progress) {
          if (mode !== "live") return fail("not_live", 503, "Sponsorships load from the live server.");
          return new Promise(function (resolve, reject) {
            var x = new XMLHttpRequest();
            x.open("POST", base + "/v1/sponsors/banner?filename=" + encodeURIComponent(file.name));
            x.withCredentials = true;  // signed-in admins may upload video even when it's off for advertisers
            x.setRequestHeader("Content-Type", "application/octet-stream");
            x.upload.onprogress = function (e) { if (e.lengthComputable && progress) progress(e.loaded / e.total); };
            x.onload = function () {
              var d = {}; try { d = JSON.parse(x.responseText || "{}"); } catch (e) { /* ignore */ }
              if (x.status >= 200 && x.status < 300) resolve(d);
              else reject(new ApiError((d.error || {}).code || "error", (d.error || {}).message || "Upload failed (" + x.status + ").", x.status));
            };
            x.onerror = function () { reject(new ApiError("network", "Upload failed - check your connection.", 0)); };
            x.send(file);
          });
        },
        create: function (d) { return call("POST", "/v1/sponsors/campaigns", d); },
        get: function (id, token) { return call("GET", "/v1/sponsors/campaigns/" + encodeURIComponent(id), undefined, token); },
        update: function (id, token, d) { return call("PATCH", "/v1/sponsors/campaigns/" + encodeURIComponent(id), d, token); },
        /** Impressions / clicks / IP copies per hour (today) or day; range is today, 7d, 30d or all. */
        stats: function (id, token, range) {
          return call("GET", "/v1/sponsors/campaigns/" + encodeURIComponent(id) + "/stats?range=" + encodeURIComponent(range || "30d"), undefined, token);
        },
        link: function (email) { return call("POST", "/v1/sponsors/link", { email: email }); },
        serve: function (place, count) { return call("GET", "/v1/sponsors/serve?place=" + encodeURIComponent(place) + "&count=" + (count || 3)); },
        seen: function (ids) { quiet("/v1/sponsors/seen", { ids: ids }); },
        copied: function (id) { quiet("/v1/sponsors/copy/" + encodeURIComponent(id)); }
      };
    })(),
    /** Anonymous page counter (download page, unlock page). Never blocks, never fails. */
    track: function (name) {
      if (mode !== "live") return;
      try {
        fetch(base + "/v1/metrics/event", {
          method: "POST", credentials: "omit", keepalive: true,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name })
        }).catch(function () { /* ignore */ });
      } catch (e) { /* old browser */ }
    },
    /** Theme, promotion and banner from the admin panel's Live settings. */
    site: function () {
      if (mode !== "live") return Promise.resolve({ theme: "classic", effects: true, promotion: null, announcement: null });
      return live("GET", "/v1/public/site");
    },
    /** The banner an admin set for the website ({announcement: null} when none). */
    announcement: function () {
      if (mode !== "live") return Promise.resolve({ announcement: null });
      return live("GET", "/v1/public/announcement");
    },
    /** 2-step verification: finish a sign-in, resend its code, switch it on/off. */
    twoFactor: {
      verify: function (d) { return request("POST", "/v1/auth/2fa/verify", d); },
      resend: function (d) { return request("POST", "/v1/auth/2fa/resend", d); },
      requestCode: function (enabled) { return request("POST", "/v1/users/2fa/code", { enabled: !!enabled }); },
      set: function (enabled, code) { return request("POST", "/v1/users/2fa", { enabled: !!enabled, code: code }); }
    },
    /** Admin panel (server returns 404 for non-admins). Live mode only. */
    admin: (function () {
      function u(id) { return "/v1/admin/users/" + encodeURIComponent(id); }
      function qs(q) {
        q = q || {};
        return "?query=" + encodeURIComponent(q.query || "") + "&page=" + (q.page || 1) +
          (q.plan ? "&plan=" + encodeURIComponent(q.plan) : "") +
          (q.status ? "&status=" + encodeURIComponent(q.status) : "") +
          (q.sort ? "&sort=" + encodeURIComponent(q.sort) : "");
      }
      function rq(q) {
        if (q == null || q === "") return "";
        return "?" + (typeof q === "number" ? "days=" + q : String(q));
      }
      return {
        /* Statistics take the date picker's query ("range=month", "range=custom&start=...&end=...")
           or, from older code, a number of days. */
        overview: function (q) { return request("GET", "/v1/admin/overview" + rq(q)); },
        stats: function (q) { return request("GET", "/v1/admin/stats" + rq(q)); },
        events: function (page, action) { return request("GET", "/v1/admin/events?page=" + (page || 1) + (action ? "&action=" + encodeURIComponent(action) : "")); },
        system: function () { return request("GET", "/v1/admin/system"); },
        updates: function (refresh) { return request("GET", "/v1/admin/system/updates" + (refresh ? "?refresh=true" : "")); },
        checkEmail: function () { return request("POST", "/v1/admin/system/check-email", {}); },
        testEmail: function () { return request("POST", "/v1/admin/system/test-email", {}); },
        keyStatus: function (id, active) { return request("POST", "/v1/admin/keys/" + encodeURIComponent(id), { active: !!active }); },
        /** AI provider keys: the secret is sent once and never comes back. */
        addKey: function (d) { return request("POST", "/v1/admin/keys", d); },
        updateKey: function (id, d) { return request("PATCH", "/v1/admin/keys/" + encodeURIComponent(id), d); },
        testKey: function (id) { return request("POST", "/v1/admin/keys/" + encodeURIComponent(id) + "/test", {}); },
        removeKey: function (id) { return request("DELETE", "/v1/admin/keys/" + encodeURIComponent(id)); },
        /** Server settings (limits, AI routing, queue, security) - live, no redeploy. */
        serverSettings: function () { return request("GET", "/v1/admin/server-settings"); },
        setServerSettings: function (changes) { return request("PATCH", "/v1/admin/server-settings", { changes: changes }); },
        resetServerSetting: function (name) { return request("DELETE", "/v1/admin/server-settings/" + encodeURIComponent(name)); },
        pricing: function () { return request("GET", "/v1/admin/pricing"); },
        /** opts.migrate: also move existing subscribers of re-priced plans (opts.noticeDays before an increase). */
        savePricing: function (catalog, opts) {
          opts = opts || {};
          return request("PUT", "/v1/admin/pricing", { catalog: catalog, migrateSubscribers: !!opts.migrate,
                                                       noticeDays: opts.noticeDays == null ? 30 : Number(opts.noticeDays) });
        },
        /** Move a plan's existing subscribers to its current price (any time after a price change). */
        moveSubscribers: function (plans, noticeDays) { return request("POST", "/v1/admin/pricing/price-changes", { plans: plans, noticeDays: Number(noticeDays) }); },
        retryPriceChanges: function () { return request("POST", "/v1/admin/pricing/price-changes/retry"); },
        cancelPriceChange: function (subscriptionId) { return request("DELETE", "/v1/admin/pricing/price-changes/" + encodeURIComponent(subscriptionId)); },
        /** Optional customer email about the last price change / the running promotion ("pricing" | "promotion"). */
        notice: function (kind) { return request("GET", "/v1/admin/notices/" + kind); },
        sendNotice: function (kind, d) { return request("POST", "/v1/admin/notices/" + kind, d); },
        resetPricing: function () { return request("DELETE", "/v1/admin/pricing"); },
        topups: function () { return request("GET", "/v1/admin/topups"); },
        grantTopup: function (id, d) { return request("POST", "/v1/admin/users/" + id + "/topup", d); },
        revokeTopup: function (id) { return request("POST", "/v1/admin/topups/" + id + "/revoke", {}); },
        users: function (q) { return request("GET", "/v1/admin/users" + qs(q)); },
        /** Online / last seen for the given user ids (the live dots), plus who is online now. */
        presence: function (ids) { return request("GET", "/v1/admin/presence?ids=" + encodeURIComponent((ids || []).join(","))); },
        /** CSV of the current filter, downloaded with the session cookie. */
        exportCsv: function (q) {
          if (mode !== "live") return fail("not_live", 503);
          return fetch(base + "/v1/admin/users.csv" + qs(q), { credentials: "include" }).then(function (r) {
            if (!r.ok) throw new ApiError("error", "Export failed (" + r.status + ").", r.status);
            return r.blob();
          });
        },
        bulk: function (ids, action, value) { return request("POST", "/v1/admin/users/bulk", { ids: ids, action: action, value: value || null }); },
        user: function (id) { return request("GET", u(id)); },
        userUsage: function (id, q) { return request("GET", u(id) + "/usage" + rq(q)); },
        update: function (id, changes) { return request("PATCH", u(id), changes); },
        /** Extra Coins for the user's current allowance period. */
        bonus: function (id, coins, notify) { return request("POST", u(id) + "/bonus", { coins: coins, notify: !!notify }); },
        /** Take back bonus Coins (coins = null: all of them). */
        removeBonus: function (id, coins, notify) { return request("POST", u(id) + "/bonus/remove", { coins: coins, notify: !!notify }); },
        emailUser: function (id, d) { return request("POST", u(id) + "/email", d); },
        action: function (id, name) { return request("POST", u(id) + "/" + name, {}); },
        revokeSessions: function (id) { return request("POST", u(id) + "/revoke-sessions", {}); },
        endSession: function (id, sid) { return request("DELETE", u(id) + "/sessions/" + encodeURIComponent(sid)); },
        remove: function (id) { return request("DELETE", u(id)); },
        email: function (d) { return request("POST", "/v1/admin/email", d); },
        broadcast: function (d) { return request("POST", "/v1/admin/broadcast", d); },
        insights: function (q) { return request("GET", "/v1/admin/insights" + rq(q)); },
        githubRefresh: function () { return request("POST", "/v1/admin/insights/github-refresh", {}); },
        rewards: function (q) { return request("GET", "/v1/admin/rewards" + rq(q)); },
        revenue: function (q) { return request("GET", "/v1/admin/revenue" + rq(q)); },
        watchdog: function () { return request("GET", "/v1/admin/billing-watchdog"); },
        watchdogRun: function () { return request("POST", "/v1/admin/billing-watchdog/run", {}); },
        health: function () { return request("GET", "/v1/admin/health"); },
        config: function () { return request("GET", "/v1/admin/config"); },
        setConfig: function (changes) { return request("PATCH", "/v1/admin/config", { changes: changes }); },
        resetConfig: function (name) { return request("DELETE", "/v1/admin/config/" + encodeURIComponent(name)); },
        legal: function () { return request("GET", "/v1/admin/legal"); },
        publishLegal: function (summary, notify) { return request("POST", "/v1/admin/legal/publish", { summary: summary, notify: !!notify }); },
        userRewards: function (id, d) { return request("POST", u(id) + "/rewards", d); },
        gifts: function () { return request("GET", "/v1/admin/gifts"); },
        gift: function (id) { return request("GET", "/v1/admin/gifts/" + encodeURIComponent(id)); },
        giftPreview: function (audience) { return request("POST", "/v1/admin/gifts/preview", { audience: audience }); },
        createGift: function (d) { return request("POST", "/v1/admin/gifts", d); },
        endGift: function (id) { return request("POST", "/v1/admin/gifts/" + encodeURIComponent(id) + "/end", {}); },
        deleteGift: function (id) { return request("DELETE", "/v1/admin/gifts/" + encodeURIComponent(id)); },
        balance: function (refresh) { return request("GET", "/v1/admin/balance" + (refresh ? "?refresh=true" : "")); },
        /** The Workshop (community): reports, members, content and spaces. */
        community: {
          overview: function () { return request("GET", "/v1/admin/community/overview"); },
          /** Pioneer Access: poll results, and the switch that closes / opens The Workshop. */
          poll: function () { return request("GET", "/v1/admin/community/poll"); },
          pioneer: function (enabled) { return request("POST", "/v1/admin/community/pioneer", { enabled: !!enabled }); },
          reports: function (status, page) { return request("GET", "/v1/admin/community/reports?status=" + encodeURIComponent(status || "open") + "&page=" + (page || 1)); },
          resolve: function (id, d) { return request("POST", "/v1/admin/community/reports/" + encodeURIComponent(id), d); },
          members: function (q) {
            q = q || {};
            return request("GET", "/v1/admin/community/members?query=" + encodeURIComponent(q.query || "") + "&status=" + encodeURIComponent(q.status || "") + "&page=" + (q.page || 1));
          },
          member: function (id, d) { return request("POST", "/v1/admin/community/members/" + encodeURIComponent(id), d); },
          content: function (q) {
            q = q || {};
            return request("GET", "/v1/admin/community/content?kind=" + encodeURIComponent(q.kind || "posts") + "&status=" + encodeURIComponent(q.status || "") + "&query=" + encodeURIComponent(q.query || "") + "&page=" + (q.page || 1));
          },
          moderate: function (kind, id, d) { return request("POST", "/v1/admin/community/content/" + kind + "/" + encodeURIComponent(id), d); },
          spaces: function () { return request("GET", "/v1/admin/community/spaces"); },
          saveSpace: function (id, d) { return id ? request("PATCH", "/v1/admin/community/spaces/" + encodeURIComponent(id), d) : request("POST", "/v1/admin/community/spaces", d); }
        },
        /** Discord & creators: the bot, linked members, YouTube channels and creator reward requests. */
        discord: {
          overview: function () { return request("GET", "/v1/admin/discord"); },
          links: function (q, tier, page) {
            return request("GET", "/v1/admin/discord/links?q=" + encodeURIComponent(q || "") + "&tier=" + encodeURIComponent(tier || "") + "&page=" + (page || 1));
          },
          unlink: function (userId) { return request("DELETE", "/v1/admin/discord/links/" + encodeURIComponent(userId)); },
          sync: function (userId) { return request("POST", "/v1/admin/discord/links/" + encodeURIComponent(userId) + "/sync", {}); },
          channels: function (q, page) { return request("GET", "/v1/admin/discord/channels?q=" + encodeURIComponent(q || "") + "&page=" + (page || 1)); },
          resetChannel: function (userId) { return request("POST", "/v1/admin/discord/channels/" + encodeURIComponent(userId) + "/reset", {}); },
          claims: function (status, q, page) {
            return request("GET", "/v1/admin/discord/claims?status=" + encodeURIComponent(status || "open") + "&q=" + encodeURIComponent(q || "") + "&page=" + (page || 1));
          },
          /** action: approve | reject | proof | revoke | delete | recheck | message (note: text for the member). */
          decide: function (id, action, note, giveViewsBack) {
            return request("POST", "/v1/admin/discord/claims/" + encodeURIComponent(id), { action: action, note: note || "", giveViewsBack: !!giveViewsBack });
          },
          videos: function (q, page) { return request("GET", "/v1/admin/discord/videos?q=" + encodeURIComponent(q || "") + "&page=" + (page || 1)); },
          /** action: recheck | forget | test (views, hours) | untest. */
          video: function (id, action, views, hours) {
            return request("POST", "/v1/admin/discord/videos/" + encodeURIComponent(id), { action: action, views: views || 0, hours: hours || 2 });
          },
          member: function (userId) { return request("GET", "/v1/admin/discord/member/" + encodeURIComponent(userId)); }
        },
        /** Repair learning: anonymised error-and-fix patterns from successful repairs. */
        /** Sponsorships bought on /advertise. */
        sponsors: {
          list: function (status) { return request("GET", "/v1/admin/sponsors?status=" + encodeURIComponent(status || "")); },
          action: function (id, action, note) { return request("POST", "/v1/admin/sponsors/" + encodeURIComponent(id), { action: action, note: note || "" }); },
          settings: function (changes) { return request("PUT", "/v1/admin/sponsors/settings", changes); },
          product: function () { return request("POST", "/v1/admin/sponsors/product"); },
          /** One of our own campaigns: {placement, days (0 = no end), banner, title, url, serverIp, note}. */
          create: function (body) { return request("POST", "/v1/admin/sponsors", body); },
          stats: function (id, range) { return request("GET", "/v1/admin/sponsors/" + encodeURIComponent(id) + "/stats?range=" + encodeURIComponent(range || "30d")); },
          /** Unique ad viewers, ad page views, sponsor impressions, clicks and downloads for a range. */
          audience: function (range) { return request("GET", "/v1/admin/sponsors/audience?range=" + encodeURIComponent(range || "30d")); }
        },
        learning: {
          overview: function () { return request("GET", "/v1/admin/repair-learning"); },
          setEnabled: function (on) { return request("PUT", "/v1/admin/repair-learning/settings", { enabled: !!on }); },
          lessons: function (q) {
            q = q || {};
            return request("GET", "/v1/admin/repair-learning/lessons?type=" + encodeURIComponent(q.type || "") +
              "&mc_version=" + encodeURIComponent(q.version || "") + "&q=" + encodeURIComponent(q.query || "") +
              "&sort=" + encodeURIComponent(q.sort || "repeats") + "&page=" + (q.page || 1) +
              "&stage=" + encodeURIComponent(q.stage || "") + "&status=" + encodeURIComponent(q.status || "") +
              "&layer=" + encodeURIComponent(q.layer || "") + "&category=" + encodeURIComponent(q.category || "") +
              "&min_repeat=" + (q.minRepeat || 0));
          },
          lesson: function (id) { return request("GET", "/v1/admin/repair-learning/lessons/" + encodeURIComponent(id)); },
          /** Edit a fix pattern's rule and promote it into the app's prompts (or take it out). */
          pattern: function (id, body) {
            return request("PATCH", "/v1/admin/repair-learning/fix-patterns/" + encodeURIComponent(id), body || {});
          },
          removeLesson: function (id) { return request("DELETE", "/v1/admin/repair-learning/lessons/" + encodeURIComponent(id)); },
          removeEntry: function (id) { return request("DELETE", "/v1/admin/repair-learning/occurrences/" + encodeURIComponent(id)); },
          /** Clear a type, a type + version, or everything (confirm = the typed confirmation). */
          removeBucket: function (type, version, confirm) {
            return request("POST", "/v1/admin/repair-learning/delete", { type: type || "", mc_version: version || "", confirm: confirm || "" });
          },
          /** Download a bundle (JSON for tools, "md" for agents); ids = chosen lessons only. */
          download: function (q, ids) {
            if (mode !== "live") return fail("not_live", 503);
            q = q || {};
            var fmt = "format=" + (q.format === "md" ? "md" : "json");
            var url = base + "/v1/admin/repair-learning/export?" + fmt + "&type=" + encodeURIComponent(q.type || "") +
              "&mc_version=" + encodeURIComponent(q.version || "");
            var init = { credentials: "include" };
            if (ids && ids.length) {
              url = base + "/v1/admin/repair-learning/export?" + fmt;
              init = { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: ids }) };
            }
            return fetch(url, init).then(function (r) {
              if (!r.ok) throw new ApiError("error", "Download failed (" + r.status + ").", r.status);
              return r.blob();
            });
          }
        },
        /** AI updates: the knowledge pack every desktop app downloads (rules, Auto-Healer fixes). */
        aiPacks: {
          overview: function () { return request("GET", "/v1/admin/ai-packs"); },
          get: function (id) { return request("GET", "/v1/admin/ai-packs/" + encodeURIComponent(id)); },
          draft: function (fromVersion) { return request("POST", "/v1/admin/ai-packs/drafts", fromVersion ? { fromVersion: fromVersion } : {}); },
          save: function (id, title, notes, pack) {
            return request("PUT", "/v1/admin/ai-packs/drafts/" + encodeURIComponent(id), { title: title || "", notes: notes || "", pack: pack });
          },
          discard: function (id) { return request("DELETE", "/v1/admin/ai-packs/drafts/" + encodeURIComponent(id)); },
          publish: function (id, popup) { return request("POST", "/v1/admin/ai-packs/drafts/" + encodeURIComponent(id) + "/publish", { popup: popup || {} }); },
          rollback: function (version, popup) { return request("POST", "/v1/admin/ai-packs/rollback", { version: version, popup: popup || {} }); },
          importLessons: function (bundle) { return request("POST", "/v1/admin/ai-packs/import-lessons", bundle ? { bundle: bundle } : {}); },
          popupPreview: function (popup) { return request("POST", "/v1/admin/ai-packs/popup-preview", popup || {}); }
        },
        /** Daily metrics as CSV, downloaded with the session cookie. */
        exportMetrics: function (days) {
          if (mode !== "live") return fail("not_live", 503);
          return fetch(base + "/v1/admin/metrics.csv?days=" + (days || 90), { credentials: "include" }).then(function (r) {
            if (!r.ok) throw new ApiError("error", "Export failed (" + r.status + ").", r.status);
            return r.blob();
          });
        }
      };
    })(),
    /** Which sign-in methods the server has switched on, e.g. {google: true}. */
    providers: function () {
      if (mode === "live") return live("GET", "/v1/auth/providers");
      return Promise.resolve({ google: mode === "preview" });
    },
    /** Where the "Continue with Google" button goes. */
    google: function (next) {
      if (mode === "live") {
        var back = new URL(safeNext(next), location.href).href;
        location.href = base + "/v1/auth/google/start?return_to=" + encodeURIComponent(back);
        return Promise.resolve();
      }
      if (mode === "preview") {
        return request("POST", "/v1/preview/google", {}).then(function () { location.href = safeNext(next); });
      }
      return fail("not_live", 503);
    }
  };
})();

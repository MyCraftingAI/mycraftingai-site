/* Account pages: sign in, sign up + email code, forgot password, account, desktop hand-off. */
(function () {
  "use strict";

  /* Opened as the bank-verification window of a checkout (assets/js/checkout.js):
     hand the result to the page that is waiting for it and close. */
  try {
    if (window.name === "mca-bank" && window.opener && window.opener !== window &&
        /[?&]checkout=/.test(location.search)) {
      window.opener.postMessage({ type: "mca:bank-return", url: location.href }, location.origin);
      document.documentElement.style.visibility = "hidden";
      setTimeout(function () { window.close(); }, 50);
      return;
    }
  } catch (e) { /* opener on another site: show the account page normally */ }

  var api = window.MCA.api;
  var cfg = window.MCA_CONFIG || {};
  var params = new URLSearchParams(location.search);
  var next = api.safeNext(params.get("next"));
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------------------------------------------------------- helpers */
  function notice(root, kind, text) {
    var el = $("[data-notice]", root);
    if (!el) return;
    el.className = "notice " + kind + (text ? " show" : "");
    el.textContent = text || "";
  }

  function busy(button, on, label) {
    if (!button) return;
    if (on) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span>' + (label || "Please wait");
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  }

  function fieldError(name, text) {
    var err = $('[data-err="' + name + '"]');
    var input = document.getElementById(name);
    if (err) { err.textContent = text || ""; err.classList.toggle("show", !!text); }
    if (input) input.setAttribute("aria-invalid", text ? "true" : "false");
    return !text;
  }

  function validEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value); }

  function passwordScore(pw) {
    var score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Za-z]/.test(pw) && /\d/.test(pw)) score++;
    if (pw.length >= 12) score++;
    if (/[^A-Za-z0-9]/.test(pw) || (/[a-z]/.test(pw) && /[A-Z]/.test(pw))) score++;
    return score;
  }
  function passwordOk(pw) { return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw); }

  function wirePasswordMeter(input) {
    var meter = input && input.closest(".field") && $(".pw-meter", input.closest(".field"));
    if (!meter) return;
    var colours = ["#22222b", "#f2555a", "#f5b74a", "#8aa0ff", "#3dd68c"];
    input.addEventListener("input", function () {
      var score = input.value ? Math.max(1, passwordScore(input.value)) : 0;
      $$("i", meter).forEach(function (bar, i) { bar.style.background = i < score ? colours[score] : colours[0]; });
    });
  }

  function wireRevealButtons() {
    $$(".reveal-pw").forEach(function (button) {
      button.addEventListener("click", function () {
        var input = button.parentElement.querySelector("input");
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        button.textContent = show ? "hide" : "show";
        button.setAttribute("aria-label", show ? "Hide password" : "Show password");
      });
    });
  }

  /** Six single-digit boxes: auto-advance, backspace, paste a whole code. */
  function wireCode(root) {
    var boxes = $$("[data-code] input", root);
    boxes.forEach(function (box, i) {
      box.addEventListener("input", function () {
        box.value = box.value.replace(/\D/g, "").slice(-1);
        if (box.value && boxes[i + 1]) boxes[i + 1].focus();
      });
      box.addEventListener("keydown", function (e) {
        if (e.key === "Backspace" && !box.value && boxes[i - 1]) boxes[i - 1].focus();
      });
      box.addEventListener("paste", function (e) {
        var digits = (e.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
        if (!digits) return;
        e.preventDefault();
        boxes.forEach(function (b, j) { b.value = digits[j] || ""; });
        (boxes[Math.min(digits.length, 5)] || box).focus();
      });
    });
    return function () { return boxes.map(function (b) { return b.value; }).join(""); };
  }

  function authSide() {
    var side = $("[data-auth-side]");
    if (!side) return;
    side.innerHTML =
      '<img class="auth-scene" src="assets/game/golem-side.webp" width="1280" height="720" alt="">' +
      '<a class="brand" href="index.html">' +
      '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#4F63F5"/><g fill="#fff"><rect x="14" y="6" width="4" height="4"/><rect x="14" y="10" width="4" height="4"/><rect x="6" y="14" width="4" height="4"/><rect x="10" y="14" width="4" height="4"/><rect x="18" y="14" width="4" height="4"/><rect x="22" y="14" width="4" height="4"/><rect x="14" y="18" width="4" height="4"/><rect x="14" y="22" width="4" height="4"/></g><rect x="14" y="14" width="4" height="4" fill="#fff" opacity=".5"/></svg>' +
      "MyCraftingAI</a>" +
      "<div class=\"auth-note\"><p>Your mods live in normal folders on your PC. The account only keeps your plan and your Coin balance.</p>" +
      "<span>Free: 100 Coins to start, valid for 12 months. No card needed.</span></div>";
  }

  /** On the public site with no server yet: say so and switch the form off. */
  function guardOffline(root) {
    if (api.mode !== "offline") return false;
    notice(root, "info", api.messages.not_live + " Follow along on the home page - this form switches on the day we open.");
    $$("button, input", root).forEach(function (el) { el.disabled = true; });
    return true;
  }

  var providersPromise = null;
  function providersOnce() {
    if (!providersPromise) providersPromise = api.providers();
    return providersPromise;
  }

  /**
   * Google reCAPTCHA when the server has it on (GET /v1/auth/providers -> captcha).
   * v2 shows the "I'm not a robot" box above the submit button; v3 is invisible.
   * Returns {token(action) -> Promise<string|null>, reset()}; with no captcha the
   * token is null and the server doesn't ask for one.
   */
  function wireCaptcha(form) {
    var state = { cfg: null, widget: null, ready: null };
    var box = document.createElement("div");
    box.className = "captcha-box";
    box.hidden = true;
    var submit = $('button[type="submit"]', form);
    form.insertBefore(box, submit);

    function load(src) {
      return new Promise(function (resolve, reject) {
        window.mcaCaptchaLoaded = resolve;
        var s = document.createElement("script");
        s.src = src; s.async = true; s.defer = true;
        s.onerror = function () { reject(new Error("captcha")); };
        document.head.appendChild(s);
      });
    }
    if (api.mode === "live") {
      state.ready = providersOnce().then(function (p) {
        var c = p && p.captcha;
        if (!c || !c.siteKey) return null;
        state.cfg = c;
        if (c.version === "v3") {
          return load("https://www.google.com/recaptcha/api.js?onload=mcaCaptchaLoaded&render=" + encodeURIComponent(c.siteKey));
        }
        box.hidden = false;
        box.innerHTML = '<div class="captcha-wait">Loading the robot check…</div>';
        return load("https://www.google.com/recaptcha/api.js?onload=mcaCaptchaLoaded&render=explicit").then(function () {
          box.innerHTML = "";
          state.widget = window.grecaptcha.render(box, { sitekey: c.siteKey, theme: "dark" });
        });
      }).catch(function () {
        if (state.cfg) {
          box.hidden = false;
          box.innerHTML = '<div class="captcha-wait">The robot check couldn\'t load. Check your connection or turn off a blocker for google.com, then reload.</div>';
        }
        return null;
      });
    } else {
      state.ready = Promise.resolve(null);
    }

    return {
      token: function (action) {
        return state.ready.then(function () {
          var c = state.cfg, g = window.grecaptcha;
          if (!c) return null;
          if (!g) throw new Error("The robot check didn't load. Reload the page and try again.");
          if (c.version === "v3") {
            return new Promise(function (resolve, reject) {
              g.ready(function () { g.execute(c.siteKey, { action: action }).then(resolve, reject); });
            });
          }
          var answer = state.widget === null ? "" : g.getResponse(state.widget);
          if (!answer) throw new Error("Please tick “I'm not a robot” first.");
          return answer;
        });
      },
      /** Answers work once: after any reply from the server, ask for a new one. */
      reset: function () {
        if (state.cfg && state.cfg.version !== "v3" && window.grecaptcha && state.widget !== null) {
          try { window.grecaptcha.reset(state.widget); } catch (e) { /* widget gone */ }
        }
      }
    };
  }

  function wireGoogle(root, failureRoot) {
    function hide(button) { button.hidden = true; var d = $(".divider", root); if (d) d.hidden = true; }
    $$("[data-google]", root).forEach(function (button) {
      if (cfg.googleSignIn === false) { hide(button); return; }
      if (api.mode === "live") {
        // The button stays visible (no flicker). It is removed only when the
        // server explicitly says Google sign-in is switched off. If the server
        // can't be reached, keep it and explain - never fail silently.
        providersOnce().then(function (p) {
          if (p && p.google === false) hide(button);
        }, function () {
          notice(failureRoot || root, "warn",
            "We can't reach the MyCraftingAI servers from this browser right now. " +
            "Check your internet connection, or try again in a moment.");
        });
      }
      button.addEventListener("click", function () {
        busy(button, true, "Opening Google");
        api.google(next).catch(function (err) {
          busy(button, false);
          notice(failureRoot || root, "error", err.message);
        });
      });
    });
  }

  function keepNextLinks() {
    if (!params.get("next")) return;
    $$("[data-keep-next]").forEach(function (a) {
      var url = new URL(a.getAttribute("href"), location.href);
      url.searchParams.set("next", params.get("next"));
      a.setAttribute("href", url.pathname.split("/").pop() + url.search);
    });
  }

  function goNext() { location.href = next; }

  /* ------------------------------------------------------------ pages */
  var GOOGLE_ERRORS = {
    google_cancelled: "Google sign-in was cancelled. You can try again or use your email.",
    account_disabled: "This account is disabled. Contact support@mycraftingai.com.",
    two_factor_required: "Enter the code we emailed you to finish signing in.",
    signups_closed: "New sign-ups are paused for a short while. Please try again later.",
    invalid_state: "That Google sign-in took too long or was already used. Please try again.",
    google_disabled: "Google sign-in is not available right now. Please use your email and password."
  };

  /** Step 2 of a sign-in when 2-step verification is on. */
  function twoFactorStep(challenge, maskedEmail) {
    var form = $("#twofa-form");
    $('[data-step="password"]').hidden = true;
    $('[data-step="two-factor"]').hidden = false;
    $("[data-2fa-email]").textContent = maskedEmail || "your email";
    var readCode = form.readCode || (form.readCode = wireCode(form));
    var first = $("[data-code] input", form);
    if (first) first.focus();
    if (form.dataset.wired) { form.dataset.challenge = challenge; return; }
    form.dataset.wired = "1";
    form.dataset.challenge = challenge;

    var inFlight = false;
    function submit() {
      var code = readCode();
      if (code.length !== 6) { notice(form, "error", "Enter all 6 digits."); return; }
      if (inFlight) return;
      inFlight = true;
      var button = $('button[type="submit"]', form);
      busy(button, true, "Checking");
      notice(form, "", "");
      api.twoFactor.verify({ challenge: form.dataset.challenge, code: code }).then(function (r) {
        notice(form, "ok", "Verified. Signing you in...");
        // Google sign-ins come back with the page they started from.
        var target = r && r.next && /^https:\/\/(www\.)?mycraftingai\.com\//.test(r.next) ? r.next : next;
        location.href = target;
      }, function (err) {
        inFlight = false;
        busy(button, false);
        if (err.code === "challenge_expired" || err.code === "too_many_codes") {
          notice(form, "error", err.message + " Taking you back...");
          setTimeout(function () { location.href = "login.html" + location.search; }, 2200);
          return;
        }
        notice(form, "error", err.message);
        $$("[data-code] input", form).forEach(function (b) { b.value = ""; });
        if (first) first.focus();
      });
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); submit(); });
    // Submit by itself once the 6th digit is typed or a code is pasted.
    $$("[data-code] input", form).forEach(function (box) {
      box.addEventListener("input", function () { if (readCode().length === 6) submit(); });
      box.addEventListener("paste", function () { setTimeout(function () { if (readCode().length === 6) submit(); }, 0); });
    });

    $("[data-resend]", form).addEventListener("click", function (e) {
      var button = e.currentTarget;
      busy(button, true, "Sending");
      api.twoFactor.resend({ challenge: form.dataset.challenge }).then(function () {
        busy(button, false);
        notice(form, "ok", "New code sent. The previous code no longer works. Check spam if it isn't there in a minute.");
        button.disabled = true;
        var left = 30;
        var timer = setInterval(function () {
          left -= 1;
          button.textContent = left > 0 ? "Send a new code (" + left + "s)" : "Send a new code";
          if (left <= 0) { clearInterval(timer); button.disabled = false; }
        }, 1000);
      }, function (err) { busy(button, false); notice(form, "error", err.message); });
    });
  }

  function loginPage() {
    var form = $("#login-form");
    if (/desktop\.html/.test(next)) $("[data-desktop-hint]").textContent = "Sign in to connect the MyCraftingAI app.";
    if (guardOffline(form)) return;
    wireGoogle(form);
    var robot = wireCaptcha(form);

    // Back from Google with 2-step verification on: #2fa=<challenge>&email=<masked>.
    var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (hash.get("2fa")) {
      history.replaceState(null, "", location.pathname + location.search);
      twoFactorStep(hash.get("2fa"), hash.get("email"));
    } else if (params.get("error")) {
      notice(form, "error", GOOGLE_ERRORS[params.get("error")] || "Sign-in didn't finish. Please try again.");
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = $("#email").value.trim(), password = $("#password").value;
      var looksOk = email.indexOf("@") === -1 ? /^[A-Za-z0-9_.-]{3,32}$/.test(email) : validEmail(email);
      var ok = fieldError("email", looksOk ? "" : "Enter your email address or username.");
      ok = fieldError("password", password ? "" : "Enter your password.") && ok;
      if (!ok) return;
      var submit = $('button[type="submit"]', form);
      busy(submit, true, "Signing in");
      notice(form, "", "");
      robot.token("login").then(function (captcha) {
        return api.login({ email: email, password: password, captcha: captcha || undefined });
      }).then(goNext, function (err) {
        busy(submit, false);
        robot.reset();
        if (err.code === "two_factor_required" && err.data && err.data.challenge) {
          twoFactorStep(err.data.challenge, err.data.email);
          return;
        }
        if (err.code === "email_not_verified") {
          // Signed in with a username? The server says where the code went.
          var target = (err.data && err.data.email) || email;
          location.href = "signup.html?verify=" + encodeURIComponent(target) + (params.get("next") ? "&next=" + encodeURIComponent(params.get("next")) : "");
          return;
        }
        notice(form, "error", err.message);
      });
    });
  }

  function signupPage() {
    var details = $('[data-step="details"]'), verify = $('[data-step="verify"]');
    var form = $("#signup-form"), verifyForm = $("#verify-form");
    var readCode = wireCode(verifyForm);
    var email = "";
    var plan = params.get("plan");
    var planInfo = ((window.MCA_PLANS || {}).plans || []).filter(function (p) { return p.id === plan; })[0];
    if (planInfo && planInfo.price) {
      $("[data-plan-hint]").textContent = "You picked " + planInfo.name + ". Your account starts on Free - once you're signed in, choose " + planInfo.name + " under Pricing to pay securely right on this site.";
    }
    wirePasswordMeter($("#password"));

    function showVerify(address, previewCode) {
      email = address;
      details.hidden = true;
      verify.hidden = false;
      $("[data-email-echo]").textContent = address;
      if (previewCode) notice(verifyForm, "warn", "Preview mode - no email is sent. Your code is " + previewCode + ".");
      var first = $("[data-code] input", verifyForm);
      if (first) first.focus();
    }

    if (params.get("verify")) {
      api.resend({ email: params.get("verify") }).then(function (r) { showVerify(params.get("verify"), r.previewCode); },
        function () { showVerify(params.get("verify")); });
    }

    if (guardOffline(form)) return;
    wireGoogle(form);
    var robot = wireCaptcha(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#name").value.trim(), address = $("#email").value.trim(), password = $("#password").value;
      var ok = fieldError("name", /^[A-Za-z0-9_.-]{3,32}$/.test(name) ? "" : "3-32 letters, numbers, dots, dashes or underscores.");
      ok = fieldError("email", validEmail(address) ? "" : "Enter a valid email address.") && ok;
      ok = fieldError("password", passwordOk(password) ? "" : api.messages.weak_password) && ok;
      ok = fieldError("terms", $("#terms").checked ? "" : "Please accept the Terms to continue.") && ok;
      if (!ok) return;
      var submit = $('button[type="submit"]', form);
      busy(submit, true, "Creating account");
      notice(form, "", "");
      robot.token("signup").then(function (captcha) {
        return api.signup({ name: name, email: address, password: password, plan: plan || "free", acceptTerms: true, captcha: captcha || undefined });
      }).then(function (r) {
        busy(submit, false);
        showVerify(address, r.previewCode);
      }, function (err) {
        busy(submit, false);
        robot.reset();
        notice(form, "error", err.message);
      });
    });

    verifyForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var code = readCode();
      if (code.length !== 6) { notice(verifyForm, "error", "Enter all 6 digits."); return; }
      var submit = $('button[type="submit"]', verifyForm);
      busy(submit, true, "Checking");
      api.verify({ email: email, code: code }).then(goNext, function (err) {
        busy(submit, false);
        notice(verifyForm, "error", err.message);
      });
    });

    $("[data-resend]", verifyForm).addEventListener("click", function (e) {
      var button = e.currentTarget;
      busy(button, true, "Sending");
      api.resend({ email: email }).then(function (r) {
        busy(button, false);
        notice(verifyForm, r.previewCode ? "warn" : "ok", r.previewCode ? "Preview mode - your new code is " + r.previewCode + "." : "New code sent. Check spam if it isn't there in a minute.");
        button.disabled = true;
        var left = 30;
        var tick = setInterval(function () {
          left -= 1;
          button.textContent = left > 0 ? "Send a new code (" + left + "s)" : "Send a new code";
          if (left <= 0) { clearInterval(tick); button.disabled = false; }
        }, 1000);
      }, function (err) { busy(button, false); notice(verifyForm, "error", err.message); });
    });
  }

  function forgotPage() {
    var request = $('[data-step="request"]'), reset = $('[data-step="reset"]');
    var form = $("#forgot-form"), resetForm = $("#reset-form");
    var readCode = wireCode(resetForm);
    var email = "";
    wirePasswordMeter($("#password"));
    if (guardOffline(form)) return;

    // Link from a reset email sent by support: go straight to the code step.
    if (params.get("step") === "code" && validEmail(params.get("email") || "")) {
      email = params.get("email").trim();
      request.hidden = true;
      reset.hidden = false;
      $("[data-email-echo]").textContent = email;
      notice(resetForm, "info", "Enter the 6-digit code from the email and choose a new password.");
      $("[data-code] input", resetForm).focus();
    }

    function send(button, then) {
      busy(button, true, "Sending");
      api.forgot({ email: email }).then(function (r) {
        busy(button, false);
        then(r);
      }, function (err) { busy(button, false); notice(form, "error", err.message); });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      email = $("#email").value.trim();
      if (!fieldError("email", validEmail(email) ? "" : "Enter a valid email address.")) return;
      send($('button[type="submit"]', form), function (r) {
        request.hidden = true;
        reset.hidden = false;
        $("[data-email-echo]").textContent = email;
        if (r.previewCode) notice(resetForm, "warn", "Preview mode - your code is " + r.previewCode + ".");
        $("[data-code] input", resetForm).focus();
      });
    });

    resetForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var code = readCode(), password = $("#password").value;
      if (code.length !== 6) { notice(resetForm, "error", "Enter all 6 digits."); return; }
      if (!fieldError("password", passwordOk(password) ? "" : api.messages.weak_password)) return;
      var submit = $('button[type="submit"]', resetForm);
      busy(submit, true, "Saving");
      api.reset({ email: email, code: code, password: password }).then(function () {
        busy(submit, false);
        $$("input, button", resetForm).forEach(function (el) { el.disabled = true; });
        notice(resetForm, "ok", "Password saved. Taking you to sign in...");
        setTimeout(function () { location.href = "login.html"; }, 1400);
      }, function (err) { busy(submit, false); notice(resetForm, "error", err.message); });
    });

    $("[data-resend]", resetForm).addEventListener("click", function (e) {
      send(e.currentTarget, function (r) {
        notice(resetForm, r.previewCode ? "warn" : "ok", r.previewCode ? "Preview mode - your new code is " + r.previewCode + "." : "New code sent.");
      });
    });
  }

  /** ``2,000`` / ``12.5`` / ``0.042`` - an amount of Coins. */
  function coinText(n) {
    var value = Number(n || 0), size = Math.abs(value);
    return value.toLocaleString("en-US", { maximumFractionDigits: size >= 100 ? 1 : size >= 1 ? 2 : 3 });
  }

  function accountPage() {
    var root = document.body;
    if (api.mode === "offline") { notice(root, "info", api.messages.not_live); return; }
    var resetsAt = null, monthly = false, noRefill = false, starterUntil = null;
    api.me().then(function (me) {
      var usage = me.usage || {};
      // Coins (servers from before Coins sent only milli-coin counts: 1,000 = 1 Coin).
      var c = usage.coins || {
        balance: usage.dailyLimit == null ? null : (usage.dailyLimit - (usage.usedToday || 0)) / 1000,
        allowance: usage.allowance == null ? null : usage.allowance / 1000, spent: (usage.usedToday || 0) / 1000,
        allowanceLeft: (usage.allowanceLeft || 0) / 1000, topupLeft: (usage.topupLeft || 0) / 1000,
        giftLeft: (usage.giftLeft || 0) / 1000, debt: 0, unlimited: usage.dailyLimit == null };
      monthly = usage.period === "month";
      var yearly = monthly && usage.interval === "year";  // yearly billing: one allowance for 12 months
      $("[data-account]").hidden = false;
      $("[data-greeting]").textContent = "Hi, " + (me.user.name || me.user.email.split("@")[0]);
      $("[data-usage-title]").textContent = "Coin balance";
      var total = c.unlimited ? null : (c.balance || 0) + (c.spent || 0);  // everything this period
      if (c.unlimited) {
        $("[data-used]").textContent = coinText(c.spent);
        $("[data-limit-line]").textContent = "Coins spent - no limit";
      } else {
        $("[data-used]").textContent = coinText(c.balance);
        $("[data-limit-line]").innerHTML = (c.balance < 0 ? "Coins owed" : "Coins left") + " of <span>" + coinText(total) + "</span>";
      }
      var share = total ? Math.min(100, (c.spent || 0) / total * 100) : 0;
      if (c.balance != null && c.balance <= 0) share = 100;
      $("[data-meter]").style.width = Math.max(1, share) + "%";
      $("[data-meter]").style.background = share >= 100 ? "var(--ruby)" : (share > 80 ? "var(--amber)" : "var(--accent)");
      $("[data-plan-chip]").textContent = me.plan.name;
      var allowance = c.allowance;
      // Free: no daily refill - starter Coins given once (valid 12 months), then top-ups or a plan.
      noRefill = !monthly && allowance != null && !allowance;
      starterUntil = c.starterExpiresAt ? new Date(c.starterExpiresAt) : null;
      var day = function (d) { return d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); };
      $("[data-plan]").textContent = me.plan.name + (allowance ? " · " + coinText(allowance) + " Coins" +
        (yearly ? " / year (incl. yearly bonus)" : monthly ? " / month" + (usage.firstMonth ? " (first month)" : "") : " / day") : "");
      var split = $("[data-usage-split]");
      if (split && allowance != null) {
        var parts = allowance ? [["Plan Coins", coinText(c.allowanceLeft) + " of " + coinText(allowance) + " left"]] : [];
        if (c.starterLeft) parts.push(["Free starter Coins", coinText(c.starterLeft) + " left" + (starterUntil ? " · valid until " + day(starterUntil) : "")]);
        if (c.topupLeft) parts.push(["Top-up Coins", coinText(c.topupLeft) + " left"]);
        if (c.giftLeft) parts.push(["Gift Coins", coinText(c.giftLeft) + " left"]);
        if (c.debt) parts.push(["Owed after your last request", "-" + coinText(c.debt)]);
        split.innerHTML = parts.map(function (p) { return '<div class="row"><span>' + p[0] + "</span><span>" + p[1] + "</span></div>"; }).join("");
        split.hidden = !parts.length;
      }
      if (c.debt) {
        notice(root, "warn", "Your last AI request cost " + coinText(c.debt) + " Coins more than you had left. That's paid from your next Coins (a top-up, a gift or your plan's renewal); new requests wait until your balance is above 0.");
      }
      topupCard();
      coinUsageCard();
      if (/[?&]checkout=applied\b/.test(location.search)) {
        notice(root, "ok", "Payment complete - your purchase is on your account. Your receipt is on its way from billing@mycraftingai.com.");
      } else if (/[?&](topup=thanks|checkout=done|checkout=processing)\b/.test(location.search)) {
        watchPurchase(me);
      } else if (usage.renewalPending) {
        notice(root, "warn", yearly
          ? "Your plan's yearly renewal is being processed. This year's Coins are added as soon as the payment goes through."
          : "Your plan's monthly renewal is being processed. This month's Coins are added as soon as the payment goes through.");
      }
      $("[data-name]").textContent = me.user.name || "-";
      $("[data-email]").textContent = me.user.email;
      $("[data-provider]").textContent = me.user.provider === "google" ? "Google" : "Email and password";
      if (me.plan.id === "studio" || me.plan.id === "enterprise") $("[data-upgrade]").hidden = true;
      securityCard(!!me.user.twoFactor);
      subscriptionCard(me);
      discordCard();
      preferencesCard(me.settings || {});
      deleteCard(me);
      if (me.ai && me.ai.enabled === false) {
        var until = me.ai.pausedUntil ? " until " + new Date(me.ai.pausedUntil).toLocaleString() : "";
        notice(root, "warn", "AI requests are paused on your account" + until + "." +
          (me.ai.reason ? " Reason: " + me.ai.reason.replace(/\.$/, "") + "." : "") +
          " Your projects, textures and every other feature still work. Questions? support@mycraftingai.com");
      }
      resetsAt = new Date(me.usage.resetsAt);
      tick();
      setInterval(tick, 1000);
    }, function (err) {
      if (err.code === "unauthorized" || err.status === 401) { location.href = "login.html?next=account.html"; return; }
      notice(root, "error", err.message);
    });

    /** Just paid: wait for the payment webhook to add the plan or tokens, then show the updated account. */
    function watchPurchase(me) {
      var params = new URLSearchParams(location.search);
      var wantPlan = params.get("plan") || "";
      var kind = params.get("kind") || (wantPlan ? "plan" : "topup");
      var hash = location.hash || (kind === "plan" ? "#subscription" : "#topups");
      notice(root, "ok", "Payment received - adding your " + (kind === "plan" ? "plan" : "Coins") +
        " to your account. This usually takes a few seconds…");
      var tries = 0;
      /** A purchased top-up credited in the last 10 minutes (the webhook may beat this page). */
      function freshTopup(data) {
        var t = (data && data.topups || [])[0];
        return !!(t && t.source === "purchase" && t.created && Date.now() - Date.parse(t.created) < 10 * 60 * 1000);
      }
      function done() { location.replace("account.html?checkout=applied" + hash); }
      function check() {
        tries += 1;
        var ask = kind === "plan"
          ? api.me().then(function (fresh) { return !!(fresh && fresh.plan && fresh.plan.id === wantPlan); })
          : api.billing.topups().then(freshTopup);
        ask.then(function (changed) {
          if (changed) return done();
          if (tries < 30) return setTimeout(check, 3000);
          notice(root, "warn", "Your payment went through, but it's taking longer than usual to show here. " +
            "Refresh this page in a few minutes - if it still isn't there, write to billing@mycraftingai.com.");
        }, function () { if (tries < 30) setTimeout(check, 3000); });
      }
      if (kind === "plan" && wantPlan && me.plan && me.plan.id === wantPlan) {
        notice(root, "ok", "Payment complete - your " + me.plan.name + " plan is active. Your receipt is on its way from billing@mycraftingai.com.");
        return;
      }
      check();
    }

    /** 2-step verification card: switching on/off is confirmed with an emailed code. */
    function securityCard(enabled) {
      var form = $("#twofa-setup");
      if (!form) return;
      var chip = $("[data-2fa-chip]"), toggle = $("[data-2fa-toggle]");
      var confirmBox = $("[data-2fa-confirm]"), actions = $("[data-2fa-actions]");
      var readCode = wireCode(form);
      var wanted = null;

      function render() {
        chip.innerHTML = '<span class="dot" style="background:' + (enabled ? "var(--mint)" : "var(--muted)") + '"></span>' + (enabled ? "On" : "Off");
        toggle.textContent = enabled ? "Turn off 2-step verification" : "Turn on 2-step verification";
        toggle.className = enabled ? "btn" : "btn btn-primary";
        confirmBox.hidden = true;
        actions.hidden = false;
        $$("[data-code] input", form).forEach(function (b) { b.value = ""; });
      }
      render();

      toggle.addEventListener("click", function () {
        wanted = !enabled;
        busy(toggle, true, "Sending code");
        notice(form, "", "");
        api.twoFactor.requestCode(wanted).then(function (r) {
          busy(toggle, false);
          if (r.status === "unchanged") { enabled = !!r.two_factor_enabled; render(); return; }
          $("[data-2fa-email]", form).textContent = r.email || "your email";
          $("[data-2fa-submit]").textContent = wanted ? "Turn on" : "Turn off";
          actions.hidden = true;
          confirmBox.hidden = false;
          var first = $("[data-code] input", form);
          if (first) first.focus();
        }, function (err) { busy(toggle, false); notice(form, "error", err.message); });
      });

      $("[data-2fa-cancel]").addEventListener("click", function () { notice(form, "", ""); render(); });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var code = readCode();
        if (code.length !== 6) { notice(form, "error", "Enter all 6 digits."); return; }
        var button = $("[data-2fa-submit]");
        busy(button, true, "Checking");
        api.twoFactor.set(wanted, code).then(function (r) {
          busy(button, false);
          enabled = !!r.two_factor_enabled;
          render();
          notice(form, "ok", enabled
            ? "2-step verification is on. Next time you sign in, we'll email you a code."
            : "2-step verification is off. Signing in now needs only your password.");
        }, function (err) { busy(button, false); notice(form, "error", err.message); });
      });
    }

    /** Subscription card: plan, renewal / end date, cancel (at period end) and resume. */
    function subscriptionCard(me) {
      var card = $("#subscription");
      if (!card) return;
      var chip = $("[data-sub-chip]", card), rows = $("[data-sub-rows]", card);
      var cancelBtn = $("[data-sub-cancel]", card), resumeBtn = $("[data-sub-resume]", card);
      var portal = $("[data-sub-portal]", card), upgrade = $("[data-sub-upgrade]", card);
      var esc = window.MCA.escapeHtml;

      function day(iso) {
        return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
      }
      function row(label, value) { return '<div class="row"><span>' + esc(label) + "</span><span>" + value + "</span></div>"; }
      function setChip(text, colour) {
        chip.innerHTML = '<span class="dot" style="background:' + colour + '"></span>' + esc(text);
      }

      function render(sub) {
        var plan = me.plan || {};
        var html = "";
        cancelBtn.hidden = resumeBtn.hidden = portal.hidden = true;
        upgrade.hidden = false;
        if (!sub) {
          var granted = plan.id && plan.id !== "free";
          setChip(granted ? plan.name : "Free", granted ? "var(--mint)" : "var(--muted)");
          html += row("Plan", esc(plan.name || "Free"));
          html += row("Billing", granted
            ? (plan.endsAt ? "Included until " + esc(day(plan.endsAt)) : "Set up by our team - no card on file")
            : "No subscription - nothing is charged");
          upgrade.textContent = granted ? "Compare plans" : "Upgrade plan";
        } else {
          var status = sub.status;
          var label = { active: "Active", past_due: "Payment due", on_hold: "Payment failed", cancelled: "Cancelled",
                        expired: "Ended", paused: "Paused", failed: "Not started", pending: "Starting" }[status] || status;
          if (sub.cancelled && status === "active") label = "Ends soon";
          var colour = sub.cancelled ? "var(--amber)" : status === "active" ? "var(--mint)" : "var(--ruby)";
          setChip(label, colour);
          var yearlySub = sub.interval === "year";
          html += row("Plan", esc(sub.planName || plan.name || "-"));
          html += row("Billing", (yearlySub ? "Yearly" : "Monthly") +
            // What this subscription is billed (before tax) - it keeps its price when list prices change.
            (sub.price ? " · " + (!sub.currency || sub.currency === "USD" ? "$" + Number(sub.price).toFixed(2)
              : Number(sub.price).toFixed(2) + " " + esc(sub.currency)) + (yearlySub ? " every 12 months" : " a month") : ""));
          if (sub.nextPrice && sub.nextPrice.from) {
            // An announced price change (the customer was emailed): shown until it's charged.
            html += row("New price", "$" + Number(sub.nextPrice.price).toFixed(2) + (yearlySub ? " every 12 months" : " a month") +
              " from " + esc(new Date(sub.nextPrice.from).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })) +
              (sub.cancelled || (sub.currency === "USD" && sub.nextPrice.price <= sub.price) ? ""
                : ' <span class="muted" style="font-size:12px">· don\'t want it? Cancel before that date</span>'));
          }
          if (sub.periodCoins) {
            html += row(yearlySub ? "Coins per year" : "Coins per month",
              esc(coinText(sub.periodCoins)) + (yearlySub ? " (12 months + yearly bonus)" : ""));
          }
          html += row("Status", esc(label));
          if (sub.renewsAt) html += row("Renews on", esc(day(sub.renewsAt)));
          if (sub.cancelled && sub.endsAt) html += row("Access until", esc(day(sub.endsAt)));
          if (sub.paymentProblem || status === "past_due" || status === "on_hold") {
            html += row("Action needed", "Update your payment method");
          }
          html += row("Payments", "Dodo Payments");
          cancelBtn.hidden = !sub.canCancel;
          resumeBtn.hidden = !sub.canResume;
          portal.hidden = !sub.hasPortal;
          upgrade.hidden = sub.canCancel || sub.canResume;
          upgrade.textContent = "See plans";
        }
        rows.innerHTML = html;
      }
      render(me.subscription || null);

      // Invoices and the saved card live in Dodo's customer portal; the link is made on request.
      portal.addEventListener("click", function (e) {
        e.preventDefault();
        if (!api.billing.portal) return;
        var tab = window.open("", "_blank");
        if (tab) tab.opener = null;
        busy(portal, true, "Opening");
        api.billing.portal().then(function (r) {
          busy(portal, false);
          if (r && /^https:\/\//.test(r.url || "")) {
            if (tab) tab.location.href = r.url; else location.href = r.url;
          } else if (tab) { tab.close(); }
        }, function (err) {
          busy(portal, false);
          if (tab) tab.close();
          notice(card, "error", err.message);
        });
      });

      cancelBtn.addEventListener("click", function () {
        var sub = me.subscription || {};
        var until = sub.renewsAt ? day(sub.renewsAt) : "the end of your billing period";
        window.MCA.modal(
          "Cancel your subscription?",
          "You won't be charged again. Your " + (sub.planName || "current") + " plan stays active until " + until +
          ", then your account moves to Free. Your projects stay on your PC. Payments already made are not refunded.",
          [
            { label: "Keep my plan" },
            { label: "Cancel subscription", primary: true, onClick: function () {
              busy(cancelBtn, true, "Cancelling");
              notice(card, "", "");
              api.billing.cancel().then(function (r) {
                busy(cancelBtn, false);
                me.subscription = r.subscription;
                render(r.subscription);
                notice(card, "ok", "Your subscription is cancelled. You keep your plan until " +
                  (r.subscription && r.subscription.endsAt ? day(r.subscription.endsAt) : until) + ". We've emailed a confirmation.");
              }, function (err) { busy(cancelBtn, false); notice(card, "error", err.message); });
            } }
          ]
        );
      });

      resumeBtn.addEventListener("click", function () {
        busy(resumeBtn, true, "Resuming");
        notice(card, "", "");
        api.billing.resume().then(function (r) {
          busy(resumeBtn, false);
          me.subscription = r.subscription;
          render(r.subscription);
          notice(card, "ok", "Welcome back - your subscription renews as normal.");
        }, function (err) { busy(resumeBtn, false); notice(card, "error", err.message); });
      });
    }

    /** Delete account: type DELETE (+ password for email accounts), then confirm. */
    function deleteCard(me) {
      var card = $("#delete");
      if (!card) return;
      var form = $("[data-delete-form]", card), open = $("[data-delete-open]", card);
      var google = me.user.provider === "google";
      $("[data-delete-password]", card).hidden = google;
      open.addEventListener("click", function () {
        form.hidden = false; open.hidden = true;
        var first = $("input", form); if (first) first.focus();
      });
      $("[data-delete-cancel]", card).addEventListener("click", function () {
        form.hidden = true; open.hidden = false; form.reset(); notice(form, "", "");
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var confirmText = form.confirm.value.trim();
        if (confirmText !== "DELETE") { notice(form, "error", "Type DELETE in capitals to confirm."); return; }
        if (!google && !form.password.value) { notice(form, "error", "Enter your password."); return; }
        var sub = me.subscription;
        if (sub && sub.canCancel) {
          notice(form, "error", "Cancel your subscription in the Subscription section first, so you aren't charged again.");
          return;
        }
        var button = $("[data-delete-submit]", form);
        busy(button, true, "Deleting");
        api.deleteAccount("DELETE", google ? "" : form.password.value).then(function () {
          location.href = "index.html?deleted=1";
        }, function (err) { busy(button, false); notice(form, "error", err.message); });
      });
    }

    /** Discord: connect / disconnect, tier role and booster Coins (hidden until the server has it set up). */
    function discordCard() {
      var card = $("#discord");
      if (!card || !api.discord) return;
      var esc = window.MCA.escapeHtml;
      var chip = $("[data-discord-chip]", card), rows = $("[data-discord-rows]", card);
      var linkBtn = $("[data-discord-link]", card), unlinkBtn = $("[data-discord-unlink]", card);
      var invite = $("[data-discord-invite]", card);
      var TIERS = { bronze: "Bronze", gold: "Gold", diamond: "Diamond" };
      var RESULTS = {
        linked: ["ok", "Discord is connected. Your roles appear in the server within a minute."],
        cancelled: ["info", "Discord wasn't connected."],
        discord_taken: ["error", "That Discord account is already connected to another MyCraftingAI account."],
        invalid_state: ["error", "The link expired. Press Connect Discord again."],
        discord_failed: ["error", "Discord didn't confirm the connection. Please try again."]
      };

      function row(label, value) { return '<div class="row"><span>' + esc(label) + "</span><span>" + value + "</span></div>"; }
      function setChip(text, colour) { chip.innerHTML = '<span class="dot" style="background:' + colour + '"></span>' + esc(text); }
      function day(iso) { return iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : ""; }

      function render(st) {
        if (!st || (!st.enabled && !st.linked)) { card.hidden = true; return; }
        card.hidden = false;
        $("[data-discord-booster]", card).textContent = String(st.boosterCoins || 0);
        if (st.inviteUrl) { invite.href = st.inviteUrl; invite.hidden = false; } else { invite.hidden = true; }
        if (!st.linked) {
          setChip("Not connected", "var(--muted)");
          rows.innerHTML = "";
          linkBtn.hidden = false; linkBtn.textContent = "Connect Discord"; unlinkBtn.hidden = true;
          linkBtn.classList.add("btn-primary"); invite.classList.remove("btn-primary");
          return;
        }
        setChip("Connected", "var(--mint)");
        var html = row("Discord account", esc(st.username || "-"));
        html += row("Role", st.tier ? esc(TIERS[st.tier] || st.tier) : "Linked");
        html += row("Booster", st.boosting
          ? "Boosting since " + esc(day(st.boostingSince)) + (st.nextBoosterCoins ? " · next Coins " + esc(day(st.nextBoosterCoins)) : "")
          : "Not boosting");
        if (st.boosterCoinsTotal) html += row("Booster Coins so far", esc(String(st.boosterCoinsTotal)));
        rows.innerHTML = html;
        linkBtn.hidden = false; linkBtn.textContent = "Use another account"; unlinkBtn.hidden = false;
        linkBtn.classList.remove("btn-primary"); invite.classList.add("btn-primary");
      }

      function load() { return api.discord.status().then(render, function () { card.hidden = true; }); }

      linkBtn.addEventListener("click", function () {
        busy(linkBtn, true, "Opening Discord");
        api.discord.link().then(function (r) { location.href = r.url; },
          function (err) { busy(linkBtn, false); notice(card, "error", err.message); });
      });
      unlinkBtn.addEventListener("click", function () {
        if (!confirm("Disconnect Discord? Your Linked and tier roles are removed from the server.")) return;
        busy(unlinkBtn, true, "Disconnecting");
        api.discord.unlink().then(function () {
          busy(unlinkBtn, false); notice(card, "ok", "Discord is disconnected."); load();
        }, function (err) { busy(unlinkBtn, false); notice(card, "error", err.message); });
      });

      var params = new URLSearchParams(location.search), result = params.get("discord");
      load().then(function () {
        if (!result) return;
        var msg = RESULTS[result] || ["error", "Discord wasn't connected. Please try again."];
        notice(card, msg[0], msg[1]);
        if (!card.hidden) card.scrollIntoView({ block: "center" });
        params.delete("discord");
        history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : "") + location.hash);
      });
    }

    /** Email preferences: each switch saves on its own; a failure flips it back. */
    function preferencesCard(settings) {
      var card = $("#notifications");
      if (!card) return;
      var boxes = $$("[data-pref]", card);
      boxes.forEach(function (box) {
        box.checked = settings[box.dataset.pref] !== false;
        box.addEventListener("change", function () {
          save([box], box.checked);
        });
      });
      $("[data-pref-all]", card).addEventListener("click", function () {
        var on = boxes.filter(function (b) { return b.checked; });
        if (!on.length) { notice(card, "info", "Optional emails are already off. You'll only get codes and essential messages."); return; }
        save(on, false);
      });

      function save(list, value) {
        var changes = {};
        list.forEach(function (b) { changes[b.dataset.pref] = value; b.checked = value; b.disabled = true; });
        notice(card, "", "");
        api.settings.update(changes).then(function (r) {
          boxes.forEach(function (b) { b.disabled = false; b.checked = r[b.dataset.pref] !== false; });
          notice(card, "ok", list.length > 1 ? "Optional emails are off. Codes and essential messages still arrive." : "Saved.");
        }, function (err) {
          list.forEach(function (b) { b.disabled = false; b.checked = !value; });
          notice(card, "error", err.message);
        });
      }
    }

    function tick() {
      if (noRefill) {
        // Free plan: nothing refills - say what the Coins are and how to get more (once is enough).
        var free = $("[data-reset-line]");
        if (free && !free.dataset.done) {
          free.dataset.done = "1";
          free.innerHTML = (starterUntil ? "Your free starter Coins are valid until <b style=\"color:var(--text)\">" +
            starterUntil.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) + "</b>. " : "") +
            "The Free plan doesn't refill: top up or choose a plan for more Coins. Each request costs what the AI really used.";
        }
        return;
      }
      if (!resetsAt) return;
      var ms = Math.max(0, resetsAt - Date.now());
      if (monthly) {
        var line = $("[data-reset-line]");
        var days = Math.floor(ms / 86400000);
        line.innerHTML = "Your allowance renews on <b style=\"color:var(--text)\">" +
          resetsAt.toLocaleString(undefined, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) +
          "</b> (" + (days >= 1 ? "in " + days + (days === 1 ? " day" : " days") : "today") +
          "). Unused plan Coins don't carry over; top-ups do.";
        return;
      }
      var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000);
      $("[data-reset]").textContent = h + "h " + ("0" + m).slice(-2) + "m " + ("0" + s).slice(-2) + "s";
    }

    /** Top-ups card: what's left and the recent purchases. */
    function topupCard() {
      var card = $("#topups");
      if (!card || !api.billing.topups) return;
      topupPrice(card);
      api.billing.topups().then(function (data) {
        var left = data.balanceCoins != null ? data.balanceCoins : (data.balance || 0) / 1000;
        $("[data-topup-chip]", card).textContent = coinText(left) + " Coins left";
        var rows = (data.topups || []).slice(0, 6).map(function (t) {
          var when = t.created ? new Date(t.created).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
          var amount = t.coins != null ? t.coins : t.tokens / 1000, rest = t.leftCoins != null ? t.leftCoins : t.left / 1000;
          var status = t.status === "active" ? (rest ? coinText(rest) + " left · until " +
            new Date(t.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Used up")
            : (t.status === "refunded" ? "Refunded" : t.status === "expired" ? "Expired" : "Removed");
          return '<div class="row"><span>' + coinText(amount) + " Coins · " + when +
            (t.source === "admin" ? " · from support" : "") + "</span><span>" + status + "</span></div>";
        });
        $("[data-topup-rows]", card).innerHTML = rows.length ? rows.join("") :
          '<div class="row"><span>No top-ups yet</span><span>-</span></div>';
      }, function (err) {
        if (err && err.status !== 404) notice(card, "error", err.message);
      });
    }

    /** Coin usage card: 30-day bars and Coins per feature for today ... all time (every device). */
    function coinUsageCard() {
      var card = $("#coin-usage");
      if (!card || !api.usageByFeature) return;
      var esc = window.MCA.escapeHtml;
      var NAMES = { assistant: "Mod Assistant", model: "3D Studio", texture: "Texture Studio",
                    converter: "Version Converter", background: "Background tasks" };
      var PERIODS = ["today", "week", "month", "lastMonth", "all"];
      function amount(n) {
        var v = Number(n || 0);
        if (!v) return "—";
        if (v < 0.01) return "<0.01";
        return v.toLocaleString("en-US", { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 });
      }
      function dayLabel(iso) {
        return new Date(iso + "T00:00:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
      }
      api.usageByFeature().then(function (data) {
        var feats = data.features || Object.keys(NAMES), periods = data.periods || {};
        var totals = PERIODS.map(function () { return { coins: 0, requests: 0 }; });
        var rows = feats.map(function (f) {
          var cells = PERIODS.map(function (p, i) {
            var c = (periods[p] || {})[f] || { coins: 0, requests: 0 };
            totals[i].coins += Number(c.coins || 0); totals[i].requests += Number(c.requests || 0);
            var tip = c.requests ? ' title="' + esc(coinText(c.coins) + " Coins · " + c.requests + (c.requests === 1 ? " request" : " requests")) + '"' : "";
            return "<td" + (c.coins ? "" : ' class="zero"') + tip + ">" + amount(c.coins) + "</td>";
          });
          return "<tr><td>" + esc(NAMES[f] || f) + "</td>" + cells.join("") + "</tr>";
        });
        rows.push('<tr class="total"><td>Total</td>' + totals.map(function (t) {
          return "<td" + (t.coins ? "" : ' class="zero"') + ">" + amount(t.coins) + "</td>";
        }).join("") + "</tr>");
        $("[data-cu-table] tbody", card).innerHTML = rows.join("");

        var daily = data.daily || [], peak = 0, sum = 0;
        daily.forEach(function (d) { peak = Math.max(peak, Number(d.coins || 0)); sum += Number(d.coins || 0); });
        var chart = $("[data-cu-chart]", card);
        chart.innerHTML = daily.map(function (d) {
          var v = Number(d.coins || 0), h = peak ? Math.max(v ? 2 : 0, Math.round(v / peak * 100)) : 0;
          return '<i style="height:' + h + '%" title="' + esc(dayLabel(d.day) + ": " + (v ? coinText(v) + " Coins" : "no Coins spent")) + '"></i>';
        }).join("") + (peak ? "" : '<div class="cu-empty">No Coins spent in the last 30 days.</div>');
        if (daily.length) $("[data-cu-first]", card).textContent = dayLabel(daily[0].day);
        $("[data-cu-total]", card).textContent = sum ? coinText(sum) + " Coins in 30 days" : "";
        $("[data-cu-since]", card).textContent = data.since ? "Tracked since " + dayLabel(data.since) : "Tracking starts with your next request";
      }, function (err) {
        if (err && err.status === 404) { card.hidden = true; return; }  // server without this report yet
        notice(card, "error", (err && err.message) || "Couldn't load your Coin usage.");
      });
    }

    /** "1,000 Coins for $2.50": the gross price (Dodo's fee included), live catalogue first. */
    function topupPrice(card) {
      var line = $("[data-topup-price]", card);
      if (!line) return;
      function show(topup) {
        if (!topup || topup.enabled === false || topup.pricePer1000Coins == null) { line.textContent = ""; return; }
        var pack = (topup.packs || []).filter(function (p) { return Number(p.coins) === 1000; })[0];
        var cents = pack && pack.totalCents != null ? pack.totalCents : (function () {
          var base = Math.round(Number(topup.pricePer1000Coins) * 100);
          var exact = (base + Math.round(Number(topup.feeFixed) * 100)) / (1 - Number(topup.feePercent) / 100);
          return Math.floor(Math.round(exact * 100) / 100 + 0.5);
        })();
        var sale = pack && pack.promoPercent ? " (" + pack.promoPercent + "% off right now)" : "";
        line.textContent = "1,000 Coins cost $" + (cents / 100).toFixed(2) + sale +
          ", payment fee included. Paid securely on this site with Dodo Payments.";
      }
      show(window.MCA_PLANS && window.MCA_PLANS.topup);
      if (api.pricing) api.pricing().then(function (data) { if (data && data.topup) show(data.topup); }, function () {});
    }

    // Download button: the download page prepares the installer, then starts it.
    var dl = $("[data-download]");
    dl.href = "download.html";
    fetch("latest.json?" + Date.now(), { cache: "no-store" }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (m) {
      if (!m || !m.available || !/^https:\/\//.test(m.url || "")) return;
      dl.href = "get.html";
      dl.title = "MyCraftingAI " + m.version + " for Windows" + (m.size ? " · " + (m.size / 1048576).toFixed(0) + " MB" : "");
      dl.textContent = "Download for Windows";
    }).catch(function () { /* keep download.html */ });
    $("[data-signout]").addEventListener("click", function (e) {
      busy(e.currentTarget, true, "Signing out");
      api.logout().then(function () { location.href = "index.html"; }, function () { location.href = "index.html"; });
    });
  }

  function desktopPage() {
    var root = document.body;
    var state = params.get("state") || "";
    var port = Number(params.get("port"));
    var title = $("[data-title]"), sub = $("[data-sub]");
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(state) || !(port >= 1024 && port <= 65535 && Math.floor(port) === port)) {
      title.textContent = "Start from the app";
      sub.textContent = "This page connects the MyCraftingAI desktop app to your account.";
      notice(root, "error", "This link is incomplete. In MyCraftingAI, press “Continue with Google” or “Open the website” to get a fresh one.");
      return;
    }
    if (api.mode === "offline") {
      title.textContent = "Almost there";
      sub.textContent = "";
      notice(root, "info", api.messages.not_live);
      return;
    }
    var here = "desktop.html?state=" + encodeURIComponent(state) + "&port=" + port;
    api.me().then(function (me) {
      if (me.legal && (me.legal.needsUsername || me.legal.accepted === false)) {
        // Finish the welcome step (username, Terms/Privacy) before connecting the app.
        location.replace("welcome.html?next=" + encodeURIComponent(here));
        return;
      }
      return api.desktopCode({ state: state }).then(function (r) {
        var code = String(r.code);
        var query = "?code=" + encodeURIComponent(code) + "&state=" + encodeURIComponent(state);
        // Installed app: Windows routes mycraftingai:// links straight to it.
        var appUrl = "mycraftingai://callback" + query;
        title.textContent = "You're signed in";
        sub.textContent = "as " + me.user.email + ". Press Open in MyCraftingAI and allow your browser to open the app.";
        $("[data-open]").href = appUrl;
        $("[data-code-text]").textContent = code.replace(/(\d{4})(?=\d)/g, "$1 ");
        $("[data-actions]").hidden = false;
        $("[data-open]").addEventListener("click", function () {
          setTimeout(function () {
            sub.textContent = "Done - you can close this tab and return to the app.";
          }, 900);
        });
        // Try once automatically (the browser shows its "Open MyCraftingAI?" prompt).
        setTimeout(function () {
          if (document.visibilityState === "visible") location.href = appUrl;
        }, 600);
      });
    }).catch(function (err) {
      if (err.code === "unauthorized" || err.status === 401) {
        location.href = "login.html?next=" + encodeURIComponent(here);
        return;
      }
      title.textContent = "Couldn't connect the app";
      sub.textContent = "";
      notice(root, "error", err.message);
    });
  }

  /** After a Google sign-up (or when the Terms change): username + Terms/Privacy. */
  function welcomePage() {
    var loading = $('[data-step="loading"]'), step = $('[data-step="welcome"]');
    var form = $("#welcome-form");
    var input = $("#username"), hint = $("[data-username-hint]");
    var defaultHint = hint.textContent;
    var me = null, needsName = false, checkTimer = null, lastChecked = "";

    if (api.mode === "offline") { notice(loading, "info", api.messages.not_live); return; }

    function fmtDay(iso) {
      try { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
      catch (e) { return ""; }
    }

    function render(data) {
      me = data;
      var legal = me.legal || {};
      if (!legal.needsUsername && legal.accepted !== false) { location.replace(next); return; }
      needsName = !!legal.needsUsername;
      var name = (me.user && me.user.name) || "";
      $("[data-signed-as]").innerHTML =
        '<span class="avatar">' + window.MCA.escapeHtml((name || me.user.email || "?").charAt(0).toUpperCase()) + "</span>" +
        "<span><b>" + window.MCA.escapeHtml(me.user.email) + "</b>" +
        (me.user.provider === "google" ? "Signed in with Google" : "Signed in") + "</span>";
      if (needsName) {
        input.value = name;
        $("[data-welcome-title]").textContent = "Welcome to MyCraftingAI";
        $("[data-welcome-sub]").textContent = "Your account is ready. Choose the username you'd like, then accept our Terms to finish.";
        $("[data-legal-summary]").textContent = "Please read how MyCraftingAI works, what you can expect from us, and how we handle your data.";
      } else {
        $("[data-username-field]").hidden = true;
        $("[data-welcome-chip]").innerHTML = '<span class="dot" style="background:var(--amber)"></span>Policy update';
        $("[data-welcome-title]").textContent = "We've updated our Terms";
        $("[data-welcome-sub]").textContent = "Please review and accept the updated Terms of Service and Privacy Policy to keep using MyCraftingAI.";
        $("[data-legal-heading]").textContent = "What's changed";
        $("[data-legal-summary]").textContent = legal.summary ||
          "We've updated our Terms of Service and Privacy Policy. Please take a moment to read them.";
        $("[data-welcome-submit]").textContent = "Accept and continue";
      }
      $("[data-legal-version]").textContent = "Version " + (legal.version || "") +
        (legal.publishedAt ? " · published " + fmtDay(legal.publishedAt) : "");
      loading.hidden = true;
      step.hidden = false;
      (needsName ? input : $("#accept")).focus();
    }

    function setHint(text, kind) {
      hint.textContent = text || defaultHint;
      hint.classList.toggle("ok-hint", kind === "ok");
    }

    function checkName() {
      var value = input.value.trim();
      if (value === lastChecked) return;
      lastChecked = value;
      if (!/^[A-Za-z0-9_.-]{3,32}$/.test(value)) {
        setHint("");
        if (value.length >= 3 || /[^A-Za-z0-9_.-]/.test(value)) fieldError("username", api.messages.invalid_username);
        return;
      }
      fieldError("username", "");
      api.usernameAvailable(value).then(function (r) {
        if (input.value.trim() !== value) return;
        if (r.available) setHint("“" + value + "” is available.", "ok");
        else { setHint(""); fieldError("username", r.reason || api.messages.username_taken); }
      }, function () { setHint(""); });
    }

    input.addEventListener("input", function () {
      clearTimeout(checkTimer);
      checkTimer = setTimeout(checkName, 350);
    });
    $("#accept").addEventListener("change", function () { if (this.checked) fieldError("accept", ""); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!me) return;
      var username = input.value.trim();
      var ok = true;
      if (needsName) ok = fieldError("username", /^[A-Za-z0-9_.-]{3,32}$/.test(username) ? "" : api.messages.invalid_username);
      ok = fieldError("accept", $("#accept").checked ? "" : "Please tick the box to agree to the Terms of Service and Privacy Policy.") && ok;
      if (!ok) return;
      var button = $("[data-welcome-submit]");
      busy(button, true, "Saving");
      notice(form, "", "");
      var version = me.legal && me.legal.version;
      var call = needsName
        ? api.onboarding({ username: username, acceptTerms: true, version: version })
        : api.legal.accept(version);
      call.then(function () {
        notice(form, "ok", needsName ? "All set - welcome aboard!" : "Thank you. Taking you back...");
        setTimeout(function () { location.replace(next); }, 500);
      }, function (err) {
        busy(button, false);
        if (err.code === "legal_outdated") {
          // A newer version was published while this page was open: show it.
          $("#accept").checked = false;
          api.me().then(render);
          notice(form, "warn", err.message);
          return;
        }
        if (err.code === "username_taken" || err.code === "invalid_username") { fieldError("username", err.message); input.focus(); return; }
        if (err.code === "unauthorized" || err.status === 401) { location.href = "login.html?next=" + encodeURIComponent(next); return; }
        notice(form, "error", err.message);
      });
    });

    $("[data-welcome-signout]").addEventListener("click", function (e) {
      e.preventDefault();
      api.logout().then(function () { location.href = "login.html"; }, function () { location.href = "login.html"; });
    });

    api.me().then(render, function (err) {
      if (err.code === "unauthorized" || err.status === 401) {
        location.replace("login.html?next=" + encodeURIComponent("welcome.html?next=" + encodeURIComponent(next)));
        return;
      }
      notice(loading, "error", err.message);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    authSide();
    wireRevealButtons();
    keepNextLinks();
    var page = document.body.dataset.page;
    if ((page === "login" || page === "signup") && api.mode !== "offline" && !params.get("verify")
        && !params.get("error") && !/2fa=/.test(location.hash)) {
      // Already signed in: no sign-up or sign-in form - straight to the account
      // (or wherever the link was going, e.g. the desktop sign-in page).
      api.me().then(function () { location.replace(next); }, function () { /* signed out: show the form */ });
    }
    ({ login: loginPage, signup: signupPage, forgot: forgotPage, account: accountPage, desktop: desktopPage,
       welcome: welcomePage }[page] || function () {})();
  });
})();

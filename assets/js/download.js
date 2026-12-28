/* Download page: read latest.json, show the current version and what is new in it.
   The button opens get.html, which prepares the download and then starts it. */
(function () {
  "use strict";
  function $(s) { return document.querySelector(s); }
  var btn = $("[data-download]"), ver = $("[data-version]"), avail = $("[data-availability]");
  if (!btn) return;

  function mb(bytes) { return bytes ? ", " + (bytes / 1048576).toFixed(0) + " MB" : ""; }

  /* A phone can't install a Windows app: offer to send the link to the PC first. */
  var ua = navigator.userAgent;
  var phone = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (phone) {
    var link = "https://mycraftingai.com/download.html", share = $("[data-share]");
    $("[data-phone]").hidden = false;
    btn.classList.remove("btn-primary");
    share.addEventListener("click", function () {
      function copied() {
        share.textContent = "Link copied";
        setTimeout(function () { share.textContent = "Send the link to my PC"; }, 2500);
      }
      if (navigator.share) { navigator.share({ title: "MyCraftingAI for Windows", url: link }).catch(function () { /* closed */ }); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(copied, function () { window.prompt("Copy this link:", link); });
      else window.prompt("Copy this link:", link);
    });
  }

  function news(m) {
    var notes = window.MCA && MCA.releaseNotes ? MCA.releaseNotes(m.notes) : [];
    if (!notes.length) return;
    $("[data-news-title]").textContent = "New in " + m.version;
    $("[data-news-list]").innerHTML = notes.map(function (n) {
      return "<li>" + (n.title ? "<b>" + n.title + "</b>" : "") + n.text + "</li>";
    }).join("");
    $("[data-news]").hidden = false;
  }

  fetch("latest.json?" + Date.now(), { cache: "no-store" }).then(function (r) {
    if (!r.ok) throw 0; return r.json();
  }).then(function (m) {
    if (m.available && m.url) {
      btn.href = "get.html";
      btn.textContent = phone ? "Download it here anyway" : "Download for Windows";
      ver.textContent = "Version " + m.version + mb(m.size) + ". Windows 10 and 11, 64-bit.";
      avail.textContent = "";
      news(m);
    } else {
      // No public build yet: send people to sign up so they're ready on day one.
      btn.href = "signup.html";
      btn.textContent = "Create a free account";
      ver.textContent = "Windows 10 and 11, 64-bit";
      avail.textContent = (m.notes || "The Windows download opens shortly.") +
        " Create your account now and you're ready the moment it's live.";
    }
  }).catch(function () {
    btn.href = "signup.html";
    btn.textContent = "Create a free account";
    if (avail) avail.textContent = "The Windows download opens shortly.";
  });
})();

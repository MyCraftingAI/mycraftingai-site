/*
 * Site configuration - the only file you need to edit when things go live.
 *
 *  apiBase         Your account server, e.g. "https://api.mycraftingai.com".
 *                  Empty = accounts are not live yet: the sign-in pages say so
 *                  and stay disabled (on your own PC they run in preview mode).
 *  googleSignIn    true once the server's /v1/auth/google/start route works.
 *  contactEmail    Sales / support address for Enterprise (empty = "soon").
 *  downloadUrl     Windows installer link shown after sign-up (empty = "soon").
 *
 * Payments: Dodo Payments checkout opens in an overlay on our own pages
 * (assets/js/checkout.js). The account server creates every checkout session,
 * so there are no payment links or keys to set here.
 */
/* Always use the secure site. Some phone browsers (e.g. Xiaomi's) open
   "mycraftingai.com" over plain http://, where the account server refuses
   requests - so sign-in would fail. This runs first on every page. */
(function () {
  if (location.protocol === "http:" && /(^|\.)mycraftingai\.com$/i.test(location.hostname)) {
    location.replace("https://" + location.host + location.pathname + location.search + location.hash);
  }
})();

window.MCA_CONFIG = {
  apiBase: "https://api.mycraftingai.com",
  /* The button appears by itself once the server has GOOGLE_CLIENT_ID/SECRET
     (it asks /v1/auth/providers). Set false to hide it regardless. */
  googleSignIn: true,
  /* Community Discord server (header icon, footer links). */
  discordUrl: "https://discord.gg/yrsSey6AX9",
  contactEmail: "",
  downloadUrl: "",
  /* Never change: the desktop app listens only on this host. */
  desktopCallbackHost: "127.0.0.1",

  /* Ad places - only on the download page (get.html) and the unlock page
     (unlock.html); never on account, sign-in, pricing or legal pages. They show
     sponsor banners bought on /advertise, or MyCraftingAI notices when none is
     live. No third-party ad network is used.
       downloadDelay   Seconds the download page waits before the download. */
  ads: {
    downloadDelay: 10
  },

  /* Sponsorship sales on /advertise. false = locked: the page says sales are
     closed, the footer link and the "Advertise here" notice are hidden. Sponsors
     who already bought a banner can still open their dashboard. */
  sponsorsOpen: false
};

/* Local development only: open the site from your own PC with
   ?api=http://127.0.0.1:8000 to use a local account server (remembered in this
   browser; ?api=off goes back). Ignored on the public site. */
(function () {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  try {
    var m = /[?&]api=([^&#]+)/.exec(location.search);
    if (m) {
      var v = decodeURIComponent(m[1]);
      if (v === "off") localStorage.removeItem("mca_dev_api");
      else if (/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(v)) localStorage.setItem("mca_dev_api", v);
    }
    var dev = localStorage.getItem("mca_dev_api");
    if (dev) window.MCA_CONFIG.apiBase = dev;
  } catch (e) { /* private mode */ }
})();

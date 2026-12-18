// Apply the saved theme before the page paints, so there is no flash.
(function () {
  var pref = "auto";
  try { pref = localStorage.getItem("theme") || "auto"; } catch (_) {}
  var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.setAttribute("data-theme", pref === "auto" ? (dark ? "dark" : "light") : pref);
})();

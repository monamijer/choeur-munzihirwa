import { api, session } from "./core/api.js";
import { sync } from "./features/attendance.js";
import { goUp, openTab, showLogin } from "./features/auth.js";
import { initNavigation } from "./ui/nav.js";
import t from "./core/i18n.js";
import { watchForUpdates } from "./ui/update.js";
import "./ui/nozoom.js";
import "./ui/theme.js";
import "./ui/textSize.js";
import { initHeader } from "./ui/header.js";
import { forgetStale } from "./features/savedSongs.js";
import "./style.css";

initHeader();
initNavigation(goUp);
forgetStale();

for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = t[element.dataset.i18n];
}

async function start() {
  if (!session.get()) return showLogin();
  // Cached profile first, so the app opens without a network; a reload returns to the tab it was on
  openTab(location.hash.slice(1));
  const response = await api("me", undefined, "GET", { quiet: true });
  if (response.ok) {
    session.set({ ...session.get(), user: response.data }, sessionStorage.getItem("session") !== null);
    // Roles may have changed since the last visit; do not pull the person off another tab.
    if (document.body.dataset.tab === "home") openTab("home");
  }
  if (response.status === 401 || response.status === 403) {
    session.clear();
    showLogin();
  }
}

start();
addEventListener("online", sync);

const installButton = document.querySelector("#install");
let installPrompt = null;
addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});
installButton.addEventListener("click", async () => {
  await installPrompt?.prompt();
  installButton.hidden = true;
});

const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
document.querySelector("#ios-hint").hidden = !isIos || navigator.standalone === true;

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  watchForUpdates();
}

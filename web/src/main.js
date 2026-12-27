import { api, session } from "./core/api.js";
import { sync } from "./features/attendance.js";
import { showHome, showLogin } from "./features/auth.js";
import t from "./core/i18n.js";
import { watchForUpdates } from "./ui/update.js";
import { themeToggle } from "./ui/theme.js";
import { initHeader } from "./ui/header.js";
import "./style.css";

document.querySelector("#more").before(themeToggle());
initHeader();

for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = t[element.dataset.i18n];
}

const status = document.querySelector("#status");

let wasOffline = false;
function showConnection(online) {
  if (!online) {
    wasOffline = true;
    status.textContent = t.offline;
    return;
  }
  if (wasOffline) {
    status.textContent = t.backOnline;
    setTimeout(() => { if (status.textContent === t.backOnline) status.textContent = ""; }, 3000);
  }
  // A second "online" signal must not erase the message early
  wasOffline = false;
}

async function checkServer() {
  const response = await api("health");
  showConnection(response.ok);
}

async function start() {
  if (!session.get()) return showLogin();
  showHome(); // Cached profile first, so the app opens without a network.
  const response = await api("me");
  if (response.ok) {
    session.set({ ...session.get(), user: response.data }, sessionStorage.getItem("session") !== null);
    // Roles may have changed since the last visit; do not pull the person off another tab.
    if (document.body.dataset.tab === "home") showHome();
  }
  if (response.status === 401 || response.status === 403) {
    session.clear();
    showLogin();
  }
}

start();
checkServer();
addEventListener("online", () => { checkServer(); sync(); });
addEventListener("offline", () => showConnection(false));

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

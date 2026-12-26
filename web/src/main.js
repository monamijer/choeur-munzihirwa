import fr from "./locales/fr.json";
import "./style.css";

const API_URL = location.hostname === "localhost"
  ? "http://127.0.0.1:8000"
  : "https://monamijer.pythonanywhere.com";

for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = fr[element.dataset.i18n];
}

const status = document.querySelector("#status");

async function checkServer() {
  status.textContent = fr.checking;
  try {
    const response = await fetch(`${API_URL}/api/v1/health`, { signal: AbortSignal.timeout?.(8000) });
    status.textContent = response.ok ? fr.online : fr.offline;
  } catch {
    status.textContent = fr.offline;
  }
}

checkServer();
addEventListener("online", checkServer);
addEventListener("offline", () => { status.textContent = fr.offline; });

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
  navigator.serviceWorker.register("./sw.js");
}

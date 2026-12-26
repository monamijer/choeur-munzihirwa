import t from "../core/i18n.js";

const REMIND_AFTER = 60 * 60 * 1000; // "Later" means one hour at most.
const CHECK_EVERY = 30 * 60 * 1000;

let banner;
let waiting;
let snoozedAt = 0;
let accepted = false;

function button(text, className, onclick) {
  return Object.assign(document.createElement("button"), { type: "button", textContent: text, className, onclick });
}

function remind() {
  if (!waiting || banner || Date.now() - snoozedAt < REMIND_AFTER) return;
  banner = document.createElement("div");
  banner.className = "update";
  banner.setAttribute("role", "alert");
  banner.append(
    Object.assign(document.createElement("strong"), { textContent: t.updateReady }),
    button(t.updateLater, "link", () => { snoozedAt = Date.now(); hide(); }),
    button(t.updateNow, "", () => {
      accepted = true;
      waiting.postMessage("SKIP_WAITING");
    }),
  );
  document.body.append(banner);
}

function hide() {
  banner?.remove();
  banner = undefined;
}

/** Ask before switching versions, and ask again until it is done. */
export async function watchForUpdates() {
  const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
  const offer = (worker) => { waiting = worker; remind(); };
  // A version downloaded during an earlier visit is still waiting.
  if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker.addEventListener("statechange", () => {
      // Without a controller this is the first installation, not an update.
      if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker);
    });
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (accepted) location.reload();
  });
  const check = () => registration.update().catch(() => {});
  setInterval(() => { check(); remind(); }, CHECK_EVERY);
  addEventListener("online", check);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    snoozedAt = 0; // Coming back to the app brings the reminder back.
    check();
    remind();
  });
}

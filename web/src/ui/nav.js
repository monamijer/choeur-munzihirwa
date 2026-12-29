// The phone's back button and the reload button keep the person inside the app.
// The history holds two entries: a guard and the app itself. Pressing back lands on the guard,
// the app goes up one level and puts itself back on top; at the top level the app steps aside and the phone leaves.
const GUARD = "guard";
const MAIN = "main";

/** goUp() returns true when it moved up inside the app, false when the person is already at the top. */
export function initNavigation(goUp) {
  // A reload keeps the entry the person was on, so the guard is already there
  if (history.state?.screen !== MAIN) {
    history.replaceState({ screen: GUARD }, "");
    history.pushState({ screen: MAIN }, "", location.href);
  }
  addEventListener("popstate", (event) => {
    if (event.state?.screen !== GUARD) return;
    if (goUp()) history.pushState({ screen: MAIN }, "", location.href);
    else history.back();
  });
}

/** Writes the open tab in the address, so a reload comes back to it instead of Home. */
export function rememberTab(name) {
  history.replaceState(history.state, "", name ? `#${name}` : location.pathname + location.search);
}

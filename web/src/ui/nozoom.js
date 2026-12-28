// Owner decision for now: the app does not zoom. Browser menus can still zoom; this stops the gestures and keys.
addEventListener("wheel", (event) => {
  if (event.ctrlKey) event.preventDefault();
}, { passive: false });

addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && ["+", "-", "=", "_", "0"].includes(event.key)) event.preventDefault();
});

for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
  addEventListener(type, (event) => event.preventDefault());
}

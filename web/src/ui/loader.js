const SHOW_AFTER = 300; // A fast answer never flashes the ring
let timer;

function ring() {
  let node = document.querySelector("#loader");
  if (!node) {
    node = Object.assign(document.createElement("div"), { id: "loader", hidden: true });
    node.setAttribute("role", "progressbar");
    node.setAttribute("aria-busy", "true");
    node.append(document.createElement("span"));
    document.body.append(node);
  }
  return node;
}

/** A thin ring that turns for as long as it takes, like a story that is still opening. */
export function showLoader(visible) {
  const node = ring();
  if (!visible) {
    clearTimeout(timer);
    timer = undefined;
    node.hidden = true;
    return;
  }
  if (node.hidden && timer === undefined) {
    timer = setTimeout(() => {
      node.hidden = false;
      timer = undefined;
    }, SHOW_AFTER);
  }
}

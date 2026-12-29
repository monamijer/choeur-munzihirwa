import t from "../core/i18n.js";

const panel = () => document.querySelector("#menu");

export function closeMenu() {
  panel().hidden = true;
  document.querySelector("#more").setAttribute("aria-expanded", "false");
}

/** Items are [label, action, icon, group]. An action returning true keeps the menu open (to confirm). */
export function setMenu(items) {
  let previous = items[0]?.[3];
  panel().replaceChildren(...items.map(([label, action, path, group]) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = group === previous ? "" : "starts";
    item.classList.toggle("danger", group === "exit");
    previous = group;
    const text = Object.assign(document.createElement("span"), { textContent: label });
    item.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`; // Static markup only.
    item.append(text);
    item.onclick = () => { if (action(text) !== true) closeMenu(); };
    return item;
  }));
  closeMenu();
}

const more = document.querySelector("#more");
more.setAttribute("aria-label", t.options);
more.onclick = () => {
  panel().hidden = !panel().hidden;
  more.setAttribute("aria-expanded", String(!panel().hidden));
};
document.addEventListener("click", (event) => { if (!event.target.closest("#appbar")) closeMenu(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMenu(); });

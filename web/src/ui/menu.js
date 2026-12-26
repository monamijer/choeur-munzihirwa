import t from "../locales/fr.json";

const panel = () => document.querySelector("#menu");

export function closeMenu() {
  panel().hidden = true;
  document.querySelector("#more").setAttribute("aria-expanded", "false");
}

/** Items are [label, action]. An action returning true keeps the menu open (to confirm). */
export function setMenu(items) {
  panel().replaceChildren(...items.map(([label, action]) => {
    const item = document.createElement("button");
    item.type = "button";
    item.textContent = label;
    item.onclick = () => { if (action(item) !== true) closeMenu(); };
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

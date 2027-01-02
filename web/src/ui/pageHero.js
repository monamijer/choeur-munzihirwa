import { sanctuary } from "./hero.js";
import { slides } from "./slideshow.js";

const ICONS = {
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  mail: "M3 6h18v12H3zM3 7l9 7 9-7",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 1-1 2M12 17v.5",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  coins: "M5 7c0-1.7 3-3 7-3s7 1.3 7 3-3 3-7 3-7-1.3-7-3zm0 0v10c0 1.7 3 3 7 3s7-1.3 7-3V7M5 12c0 1.7 3 3 7 3s7-1.3 7-3",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8.5 15l2.5 2.5 4.5-4.5",
  people: "M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 20c0-7 12-7 12 0M5 12a2.5 2.5 0 1 0 0-5M2 18c0-3 2-4 4-4M19 12a2.5 2.5 0 1 1 0-5M22 18c0-3-2-4-4-4",
  note: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
};

/** The banner shared by the screens: a gold icon, the title, a motto and the drawn windows. */
export function pageHero(icon, title, motto, ...extra) {
  const box = document.createElement("header");
  box.className = "hero";
  const mark = document.createElement("span");
  mark.className = "hero-icon";
  mark.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`; // Static markup only.
  const text = document.createElement("div");
  const heading = Object.assign(document.createElement("h2"), { textContent: title });
  const line = Object.assign(document.createElement("p"), { textContent: motto });
  text.append(heading, line);
  const art = document.createElement("div");
  art.className = "hero-art";
  art.append(slides(sanctuary()));
  box.append(mark, text, art, ...extra);
  return box;
}

/** Gives a screen already on display the shared banner and card layout. */
export function crown(icon, motto) {
  const view = document.querySelector("#view");
  const heading = view.querySelector("h2");
  if (!heading || view.querySelector(".hero")) {
    return;
  }
  const title = heading.textContent;
  heading.remove();
  const box = document.createElement("div");
  box.className = "sub plain";
  box.append(pageHero(icon, title, motto), ...view.childNodes);
  view.replaceChildren(box);
  scrollTo(0, 0);
}

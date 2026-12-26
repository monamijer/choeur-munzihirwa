import t from "../core/i18n.js";
import { themeToggle } from "./theme.js";

const NS = "http://www.w3.org/2000/svg";

function shape(tag, attributes) {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

/** An original rose window, drawn in code: no download, sharp on every screen. */
function roseWindow() {
  const svg = shape("svg", { viewBox: "-100 -100 200 200", class: "rose", "aria-hidden": "true" });
  for (let i = 0; i < 12; i += 1) {
    const turn = `rotate(${i * 30})`;
    svg.append(
      shape("path", { d: "M0-22C16-42 14-70 0-82C-14-70-16-42 0-22Z", transform: turn, class: i % 2 ? "wine" : "blue" }),
      shape("circle", { cx: 0, cy: -88, r: 7, transform: `rotate(${i * 30 + 15})`, class: "amber" }),
    );
  }
  for (const r of [22, 97]) svg.append(shape("circle", { r, class: "ring" }));
  return svg;
}

/** A real photograph placed at public/login.jpg replaces the window automatically. */
export function hero() {
  const box = document.createElement("header");
  box.className = "welcome-hero";
  const photo = new Image();
  photo.alt = "";
  photo.className = "photo";
  photo.onload = () => box.prepend(photo);
  photo.src = "login.jpg";
  const logo = new Image();
  logo.src = "logo.svg";
  logo.alt = "Chœur Mgr Christophe Munzihirwa";
  logo.className = "crest";
  const motto = document.createElement("p");
  motto.className = "motto";
  motto.textContent = "Unum cor, una vox.";
  const meaning = document.createElement("p");
  meaning.textContent = t.motto;
  box.append(roseWindow(), themeToggle(), logo, motto, meaning);
  return box;
}

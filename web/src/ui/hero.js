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

const GREETING_KEYS = ["homeWelcomeMorning", "homeWelcomeAfternoon", "homeWelcomeEvening"];

/** Three lancets, the rose window and altar candles. Drawn in code, so it works offline. */
export function sanctuary() {
  const svg = shape("svg", { viewBox: "0 0 400 420", class: "home-art", "aria-hidden": "true", preserveAspectRatio: "xMidYMax meet" });
  const lancets = [
    ["M34 372V190C34 140 62 112 82 98C102 112 130 140 130 190V372Z", "blue"],
    ["M140 372V128C140 70 172 36 200 18C228 36 260 70 260 128V372Z", "wine"],
    ["M270 372V190C270 140 298 112 318 98C338 112 366 140 366 190V372Z", "blue"],
  ];
  for (const [d, tone] of lancets) svg.append(shape("path", { d, class: `glass ${tone}` }));
  svg.append(shape("path", {
    class: "lead",
    d: "M82 98V372M318 98V372M200 212V372M34 232H130M270 232H366M34 302H130M270 302H366M140 232H260M140 302H260M170 212V372M230 212V372",
  }));
  const rose = roseWindow();
  rose.setAttribute("class", "home-rose");
  for (const [name, value] of Object.entries({ x: 146, y: 90, width: 108, height: 108 })) rose.setAttribute(name, value);
  svg.append(rose, shape("path", { d: "M12 374H388", class: "sill" }));
  for (const [x, height] of [[62, 46], [104, 66], [296, 66], [338, 46]]) {
    const top = 373 - height;
    svg.append(
      shape("circle", { cx: x, cy: top - 12, r: 22, class: "halo" }),
      shape("rect", { x: x - 6, y: top, width: 12, height, rx: 2, class: "wax" }),
      shape("path", { d: `M${x} ${top - 24}c9 12 7 20 0 20s-9-8 0-20Z`, class: "flame" }),
    );
  }
  return svg;
}

const node = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });

export function homeHero() {
  const hour = new Date().getHours();
  const slot = hour < 12 ? 0 : hour < 18 ? 1 : 2;
  const box = node("section", "home-hero");

  const art = node("div", "home-hero-art");
  // A choir photograph placed at public/home.jpg replaces the drawing.
  const photo = new Image();
  photo.alt = "";
  photo.onload = () => art.replaceChildren(photo);
  photo.src = "home.jpg";
  art.append(sanctuary());

  const motto = node("p", "home-motto");
  motto.lang = "la";
  motto.append(node("span", "", "Unum cor,"), " ", node("span", "", "una vox."));
  const cta = node("button", "home-cta", t.homeExploreSongs);
  cta.type = "button";
  cta.onclick = () => document.querySelector("#tabs button:nth-child(2)")?.click();

  const copy = node("div", "home-hero-copy");
  copy.append(
    node("p", "home-hello", t[GREETING_KEYS[slot]]),
    motto,
    node("p", "home-meaning", t.motto),
    node("p", "home-lead", t.homeWelcomeLead),
    cta,
  );
  box.append(copy, art);
  return box;
}

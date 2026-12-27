import t from "../core/i18n.js";

// Follow the phone until the person chooses; then remember the choice.
const system = matchMedia("(prefers-color-scheme: dark)");
const current = () => localStorage.getItem("theme") ?? (system.matches ? "dark" : "light");

const ICONS = {
  dark: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19", // sun
  light: "M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z", // moon
};

function apply() {
  const theme = current();
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#1C1210" : "#3B1119";
  for (const button of document.querySelectorAll(".theme-toggle")) paint(button, theme);
}

function paint(button, theme) {
  button.setAttribute("aria-label", theme === "dark" ? t.lightMode : t.darkMode);
  button.title = button.getAttribute("aria-label");
  button.querySelector("path").setAttribute("d", ICONS[theme]);
}

export function themeChoice() {
  return localStorage.getItem("theme") ?? "auto";
}

export function setTheme(choice) {
  if (choice === "auto") {
    localStorage.removeItem("theme");
  } else {
    localStorage.setItem("theme", choice);
  }
  apply();
}

export function themeToggle() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>'; // Static markup only.
  button.onclick = () => {
    localStorage.setItem("theme", current() === "dark" ? "light" : "dark");
    apply();
  };
  paint(button, current());
  return button;
}

system.addEventListener("change", apply);
apply();

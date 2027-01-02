import { session } from "../core/api.js";
import { showSchedule } from "./schedule.js";
import { setTextSize, TEXT_SIZES, textSize } from "../ui/textSize.js";
import t from "../core/i18n.js";
import { setTheme, themeChoice } from "../ui/theme.js";
import { backupLabel, showBackup } from "./backup.js";
import { pageHero } from "../ui/pageHero.js";
import { showLogins } from "./profile.js";
import { showMemoryEditor } from "./memory.js";
import { el, entry, languagePicker, show, showTotpSetup, tab } from "./auth.js";

function group(title, ...content) {
  return el("section", { className: "settings-group" }, el("h3", { textContent: title }), ...content);
}

function textSizePicker() {
  return el("div", { className: "segments sizes", role: "radiogroup", ariaLabel: t.textSize },
    ...TEXT_SIZES.map((name) => {
      const radio = el("input", { type: "radio", name: "textSize", checked: name === textSize() });
      radio.onchange = () => setTextSize(name);
      return el("label", {}, radio, el("span", { textContent: t[`text_${name}`] }));
    }));
}

function themePicker() {
  const current = themeChoice();
  return el(
    "div",
    { className: "segments periods themes", role: "radiogroup", ariaLabel: t.appearance },
    ...["auto", "light", "dark"].map((name) => {
      const radio = el("input", { type: "radio", name: "theme", checked: name === current });
      radio.onchange = () => setTheme(name);
      return el("label", {}, radio, el("span", { textContent: t[`theme_${name}`] }));
    }),
  );
}

export function showSettings() {
  tab("me");
  const { user } = session.get();
  const install = document.querySelector("#install");
  const row = (name, title, action) => entry(name, title, "", action);
  const account = [
    user.permissions?.includes("choir.settings") && row("clock", t.choirSettings, () => showSchedule(showSettings)),
    user.permissions?.includes("history.write") && row("book", t.manageHistory, () => showMemoryEditor(showSettings)),
    row("clock", t.loginHistory, () => showLogins(showSettings)),
    user.permissions?.includes("backup") && row("shield", backupLabel(), () => showBackup(showSettings)),
    user.totp_setup && row("shield", t.protect, () => showTotpSetup(showSettings)),
    !install.hidden && row("exit", t.install, () => install.click()),
  ].filter(Boolean);
  show(el("div", { className: "sub" },
    pageHero("gear", t.settings, t.settingsMotto),
    group(t.appearance, themePicker()),
    group(t.textSize, textSizePicker()),
    group(t.language, languagePicker()),
    group(t.application, el("div", { className: "card me-list" }, ...account))));
  scrollTo(0, 0);
}

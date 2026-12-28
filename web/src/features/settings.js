import { session } from "../core/api.js";
import t from "../core/i18n.js";
import { setTheme, themeChoice } from "../ui/theme.js";
import { backupLabel, showBackup } from "./backup.js";
import { showPrivacy, youtubeLinks } from "./privacy.js";
import { button, el, languagePicker, show, showTotpSetup, tab } from "./auth.js";

function group(title, ...content) {
  return el("section", { className: "settings-group" }, el("h3", { textContent: title }), ...content);
}

function themePicker() {
  const current = themeChoice();
  return el(
    "div",
    { className: "segments periods", role: "radiogroup", ariaLabel: t.appearance },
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
  const account = [
    user.permissions?.includes("backup") && button(backupLabel(), () => showBackup(showSettings), "row"),
    user.totp_setup && button(t.protect, showTotpSetup, "row"),
    !install.hidden && button(t.install, () => install.click(), "row"),
  ].filter(Boolean);
  show(
    el("h2", { textContent: t.settings }),
    group(t.appearance, themePicker()),
    group(t.language, languagePicker()),
    ...(account.length ? [group(t.application, ...account)] : []),
    group(
      t.about,
      el("p", { textContent: t.aboutText }),
      el("p", { textContent: t.privacyText }),
      button(t.privacyTitle, () => showPrivacy(showSettings), "row"),
      youtubeLinks(),
      el("p", {}, el("a", { href: "https://github.com/monamijer", textContent: t.developedBy, target: "_blank", rel: "noopener noreferrer" })),
      el("p", {}, el("a", { href: "https://github.com/monamijer/choeur-munzihirwa", textContent: t.sourceCode, target: "_blank", rel: "noopener noreferrer" })),
      el("small", { textContent: t.fontCredits }),
      el("small", { textContent: `${t.version} ${__APP_VERSION__}` }),
    ),
  );
  scrollTo(0, 0);
}

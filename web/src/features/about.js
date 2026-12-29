// About: what the choir is, its history, the notices YouTube requires, and sign out.
import t from "../core/i18n.js";
import { pageHero } from "../ui/pageHero.js";
import { button, el, entry, show, tab } from "./auth.js";
import { showHistory } from "./history.js";
import { showLicense } from "./license.js";
import { showPrivacy, youtubeLinks } from "./privacy.js";
import { showSettings } from "./settings.js";

export function showAbout(goBack) {
  tab("me");
  const again = () => showAbout(goBack);
  show(el("div", { className: "sub about" },
    pageHero("note", t.about, t.motto),
    el("h3", { textContent: "Chœur Mgr Christophe Munzihirwa" }),
    el("p", { textContent: t.communityText }),
    el("p", { textContent: t.aboutText }),
    el("div", { className: "card me-list" },
      entry("book", t.choirHistory, "", showHistory),
      entry("shield", t.privacyTitle, "", () => showPrivacy(again)),
      entry("info", t.licenseTitle, "", () => showLicense(again)),
      entry("gear", t.application, "", showSettings)),
    el("p", { textContent: t.privacyText }),
    youtubeLinks(),
    el("div", { className: "card brand" }, el("img", { src: "logo.svg", alt: "" }),
      el("strong", { textContent: "Chœur Mgr Christophe Munzihirwa" }), el("em", { textContent: "Unum cor, una vox" })),
    el("footer", { className: "app-credits" },
      el("span", { textContent: `${t.version} ${__APP_VERSION__} \u00B7 ` }),
      el("a", { href: "https://github.com/monamijer", textContent: t.developedBy, target: "_blank", rel: "noopener noreferrer" })),
    button(t.back, goBack, "link")));
  scrollTo(0, 0);
}

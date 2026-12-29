import t from "../core/i18n.js";
import { button, el, show, tab } from "./auth.js";

const SOURCE = "https://github.com/monamijer/choeur-munzihirwa";

/** A plain summary, then the official text. The text ships with the app, so it can be read offline. */
export function showLicense(goBack) {
  tab("me");
  const fullText = el("pre", { className: "license-text", lang: "en", textContent: "\u2026" });
  show(
    el("h2", { textContent: t.licenseTitle }),
    el("p", { className: "license-summary", textContent: t.licenseSummary }),
    el("p", {}, el("a", { href: SOURCE, textContent: t.sourceCode, target: "_blank", rel: "noopener noreferrer" })),
    el("small", { textContent: t.fontCredits }),
    fullText,
    button(t.back, goBack, "link"),
  );
  scrollTo(0, 0);
  import("../../../LICENSE?raw").then((file) => (fullText.textContent = file.default));
}

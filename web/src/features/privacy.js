import t from "../core/i18n.js";
import { button, el, show, tab } from "./auth.js";

const YOUTUBE_TERMS = "https://www.youtube.com/t/terms";
const GOOGLE_PRIVACY = "https://www.google.com/policies/privacy";
const SECTIONS = ["data", "audience", "phone", "youtube", "rights"];

const link = (href, textContent) => el("a", { href, textContent, target: "_blank", rel: "noopener noreferrer" });

/** The links YouTube requires wherever its services are used. */
export const youtubeLinks = () =>
  el("p", { className: "legal-links" }, link(YOUTUBE_TERMS, t.youtubeTerms), " \u00B7 ", link(GOOGLE_PRIVACY, t.googlePrivacy));

/** `goBack` returns to the screen that opened the notice. */
export function showPrivacy(goBack) {
  tab(document.body.dataset.tab);
  show(
    el("h2", { textContent: t.privacyTitle }),
    ...SECTIONS.flatMap((name) => [
      el("h3", { textContent: t[`privacy_${name}_title`] }),
      el("p", { textContent: t[`privacy_${name}`] }),
    ]),
    youtubeLinks(),
    button(t.back, goBack, "link"),
  );
  scrollTo(0, 0);
}

import en from "../locales/en.json";
import fr from "../locales/fr.json";
import sw from "../locales/sw.json";

const LOCALES = { fr, en, sw };
export const LANGUAGES = [["fr", "Français"], ["en", "English"], ["sw", "Kiswahili"]];

const saved = localStorage.getItem("language");
export const language = saved in LOCALES ? saved : "fr";
document.documentElement.lang = language;

// French fills any key a translation does not have yet.
const t = { ...fr, ...LOCALES[language] };
export default t;

export function setLanguage(code) {
  localStorage.setItem("language", code);
  location.reload(); // Unsent attendance lives in storage, so a reload loses nothing.
}

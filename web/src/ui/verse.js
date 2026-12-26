import t from "../core/i18n.js";

// Latin Vulgate (public domain); the plain translations live in the locale files.
const VERSES = [
  ["Cantate Domino canticum novum.", "verse_new", "96 (95), 1"],
  ["Servite Domino in laetitia.", "verse_joy", "100 (99), 2"],
  ["Psallite Deo nostro, psallite.", "verse_sing", "47 (46), 7"],
  ["Omnis spiritus laudet Dominum.", "verse_breath", "150, 6"],
];

const node = (tag, className, textContent = "") => Object.assign(document.createElement(tag), { className, textContent });

/** One verse a day beside a candle, computed offline. */
export function verseCard() {
  const [latin, key, reference] = VERSES[Math.floor(Date.now() / 86400000) % VERSES.length];
  const card = node("figure", "verse");
  const text = node("blockquote", "");
  text.append(node("p", "latin", latin), node("p", "", t[key]), node("small", "", `${t.psalm} ${reference}`));
  const candle = node("span", "candle");
  candle.setAttribute("aria-hidden", "true");
  card.append(text, candle);
  return card;
}

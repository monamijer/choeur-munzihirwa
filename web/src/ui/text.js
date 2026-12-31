// Compare text the way people type it: without accents, capitals or ligatures.
export function fold(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae");
}

/** True when every word of the query appears somewhere in the texts. */
export function matches(query, ...texts) {
  const haystack = fold(texts.join(" "));
  return fold(query).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

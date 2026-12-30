// Seasons of the Roman calendar, computed on the phone so it works offline.
const day = (year, month, date) => Date.UTC(year, month - 1, date);
const DAY = 86400000;

export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return day(year, Math.floor(n / 31), (n % 31) + 1);
}

// First Sunday of Advent: the fourth Sunday before Christmas
function adventStart(year) {
  const christmas = day(year, 12, 25);
  return christmas - ((new Date(christmas).getUTCDay() || 7) + 21) * DAY;
}

export function season(date = new Date()) {
  const year = date.getFullYear();
  const today = day(year, date.getMonth() + 1, date.getDate());
  const christmas = day(year, 12, 25);
  const advent = adventStart(year);
  // The Christmas season ends on the Sunday after 6 January.
  const epiphany = day(year, 1, 6);
  const baptism = epiphany + (7 - new Date(epiphany).getUTCDay()) * DAY;
  if (today >= christmas || today <= baptism) return "christmas";
  if (today >= advent) return "advent";
  const pascha = easter(year);
  if (today >= pascha - 46 * DAY && today < pascha) return "lent";
  if (today >= pascha && today <= pascha + 49 * DAY) return "easter";
  return "ordinary";
}

// Feasts that change the colour of a day in Ordinary Time, by "month-day"
const FIXED_FEASTS = new Map([
  ["2-2", "white"], ["6-24", "white"], ["6-29", "red"], ["8-6", "white"], ["8-15", "white"],
  ["9-14", "red"], ["11-1", "white"], ["11-2", "violet"], ["11-9", "white"],
]);

// Holy Week by distance from Easter: null when the day is not in it
function holyWeekColour(offset) {
  if (offset === -7 || offset === -2) return "red"; // Palm Sunday, Good Friday
  if (offset === -3) return "white"; // Holy Thursday
  if (offset >= -6 && offset <= -1) return "violet"; // Monday to Wednesday, Holy Saturday
  return null;
}

function lentColour(date, offset) {
  const holyWeek = holyWeekColour(offset);
  if (holyWeek) return holyWeek;
  if (offset === -21) return "rose"; // Laetare Sunday
  const key = `${date.getMonth() + 1}-${date.getDate()}`;
  // Saint Joseph and the Annunciation, unless they fall on a Sunday
  if (date.getDay() !== 0 && (key === "3-19" || key === "3-25")) return "white";
  return "violet";
}

function adventColour(date, advent, today) {
  if (today === advent + 14 * DAY) return "rose"; // Gaudete Sunday
  const key = `${date.getMonth() + 1}-${date.getDate()}`;
  const sunday = date.getDay() === 0;
  // The Immaculate Conception moves to Monday when 8 December is a Sunday
  if ((key === "12-8" && !sunday) || (key === "12-9" && new Date(date.getFullYear(), 11, 8).getDay() === 0)) return "white";
  return "violet";
}

function ordinaryColour(date, offset, advent, today) {
  // Trinity, Corpus Christi (Sunday), Sacred Heart, Christ the King
  if ([56, 63, 68].includes(offset) || today === advent - 7 * DAY) return "white";
  return FIXED_FEASTS.get(`${date.getMonth() + 1}-${date.getDate()}`) ?? "green";
}

/**
 * Colour of the vestments for a day: seasons and the main feasts of the Roman calendar,
 * computed on the phone. Memorials of saints are not included, so a weekday may differ.
 */
export function colour(date = new Date()) {
  const year = date.getFullYear();
  const today = day(year, date.getMonth() + 1, date.getDate());
  const offset = (today - easter(year)) / DAY;
  const advent = adventStart(year);
  switch (season(date)) {
    case "lent":
      return lentColour(date, offset);
    case "easter":
      return offset === 49 ? "red" : "white"; // Pentecost
    case "advent":
      return adventColour(date, advent, today);
    case "christmas": {
      // Saint Stephen and the Holy Innocents, unless they fall on a Sunday
      const key = `${date.getMonth() + 1}-${date.getDate()}`;
      return date.getDay() !== 0 && (key === "12-26" || key === "12-28") ? "red" : "white";
    }
    default:
      return ordinaryColour(date, offset, advent, today);
  }
}

/** Page of the day's readings on the AELF site, the French-language reference for the Mass. */
export function readingsUrl(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `https://www.aelf.org/${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}/afrique/messe`;
}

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

export function season(date = new Date()) {
  const year = date.getFullYear();
  const today = day(year, date.getMonth() + 1, date.getDate());
  const christmas = day(year, 12, 25);
  const advent = christmas - ((new Date(christmas).getUTCDay() || 7) + 21) * DAY;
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

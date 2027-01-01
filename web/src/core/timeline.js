/** Groups ceremonies by calendar year: newest year first, newest ceremony first inside it. */
export function groupByYear(groups) {
  const years = new Map();
  for (const group of [...groups].sort((a, b) => b.date.localeCompare(a.date))) {
    const year = group.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year).push(group);
  }
  return [...years].map(([year, items]) => ({ year, groups: items }));
}

/** Whole years and months between two ISO dates; the end defaults to today. */
export function termLength(startIso, endIso = null, today = new Date()) {
  const start = new Date(`${startIso}T12:00:00Z`);
  const end = endIso ? new Date(`${endIso}T12:00:00Z`) : today;
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  // A month only counts once its day has come
  if (end.getUTCDate() < start.getUTCDate()) months -= 1;
  months = Math.max(0, months);
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** Presidents newest first, so the running term comes on top. */
export function newestFirst(terms) {
  return [...terms].sort((a, b) => b.started_on.localeCompare(a.started_on));
}

// The choices offered for the attendance report: this month, this year, then each earlier year
export function periodChoices(years) {
  const current = years[years.length - 1];
  const earlier = years.slice(0, -1).reverse();
  return [
    { period: "month", year: current },
    { period: "year", year: current },
    ...earlier.map((year) => ({ period: "year", year })),
  ];
}

export function periodQuery({ period, year }) {
  return period === "month" ? "period=month" : `period=year&year=${year}`;
}

export function isSameChoice(first, second) {
  return first.period === second.period && (first.period === "month" || first.year === second.year);
}

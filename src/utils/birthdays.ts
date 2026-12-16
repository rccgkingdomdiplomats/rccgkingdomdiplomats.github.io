/** Days from `todayIso` to the next occurrence of a birthday. 29 Feb falls on 28 Feb in common years. */
export function daysUntilBirthday(dob: string, todayIso: string): number {
  const [, m, d] = dob.split('-').map(Number);
  const [y, tm, td] = todayIso.split('-').map(Number);
  const now = Date.UTC(y, tm - 1, td);
  const occurrence = (year: number) => {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return Date.UTC(year, m - 1, m === 2 && d === 29 && !leap ? 28 : d);
  };
  let next = occurrence(y);
  if (next < now) next = occurrence(y + 1);
  return Math.round((next - now) / 86_400_000);
}

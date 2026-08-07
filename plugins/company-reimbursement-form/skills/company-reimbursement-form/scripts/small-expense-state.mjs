/**
 * Shared state operations for the weekly small-expense reimbursement pool.
 * Dates are calendar dates in Asia/Shanghai, so date-only values are handled
 * without converting through the machine's local time zone.
 */
export function mondayFor(occurrenceDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(occurrenceDate));
  if (!match) throw new Error(`Invalid occurrenceDate: ${occurrenceDate}`);

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`Invalid occurrenceDate: ${occurrenceDate}`);
  }

  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

export function listOpenWeeks(state) {
  return Object.entries(state?.weeks ?? {})
    .filter(([, week]) => week?.status === "open" && Array.isArray(week.items) && week.items.length > 0)
    .map(([weekStart, week]) => ({
      weekStart,
      items: week.items,
      itemCount: week.items.length,
      totalCents: week.items.reduce((sum, item) => sum + Number(item.amountCents), 0),
    }))
    .sort((left, right) => left.weekStart.localeCompare(right.weekStart));
}

export function listOpenItems(state) {
  return listOpenWeeks(state)
    .flatMap((week) => week.items)
    .sort((left, right) => String(left.occurrenceDate).localeCompare(String(right.occurrenceDate))
      || String(left.sourceId).localeCompare(String(right.sourceId)));
}

export function assertWeekIntegrity(state) {
  for (const [weekStart, week] of Object.entries(state?.weeks ?? {})) {
    if (!Array.isArray(week?.items)) continue;
    for (const item of week.items) {
      const expectedWeekStart = mondayFor(item.occurrenceDate);
      if (weekStart !== expectedWeekStart) {
        throw new Error(`Expense ${item.occurrenceDate} belongs under week ${expectedWeekStart}, not ${weekStart}.`);
      }
    }
  }
}

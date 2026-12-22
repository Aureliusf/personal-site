// Shared by the AI usage page and scripts/update-ai-usage.mjs, so the script only names models that
// the page lists.
export const TOP_MODELS = 10;
export const OTHER_MODELS = 'Other models';

/** The page's tabs. `from` and `to` are indexes into the data; `to` can be past its end. */
export function usagePeriods(until, dayCount) {
  const last = dayCount - 1;
  const monday = last - ((new Date(until).getUTCDay() + 6) % 7);
  return [
    { id: 'last-7', label: '7 days', from: last - 6, to: last },
    { id: 'this-week', label: 'This week', from: monday, to: monday + 6 },
    { id: 'last-30', label: '30 days', from: 0, to: last },
  ];
}

/** The period's models with the most tokens, whichever harnesses ran them. */
export function topModels(rows, { from, to }) {
  const totals = new Map();
  for (const { model, family, days } of rows) {
    if (model === OTHER_MODELS) continue;
    const entry = totals.get(model) ?? { name: model, family, total: 0 };
    for (const tokens of days.slice(from, to + 1)) entry.total += tokens;
    totals.set(model, entry);
  }
  return [...totals.values()]
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, TOP_MODELS);
}

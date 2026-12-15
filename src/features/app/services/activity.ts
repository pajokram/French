export interface Counts {
  attempts: number;
  correct: number;
}
export type Activity = Record<string, Counts>;
export type Period = 'days' | 'weeks' | 'months';

export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function recordActivity(activity: Activity, now: number, correct: boolean): Activity {
  const key = dayKey(new Date(now));
  const previous = activity[key] ?? { attempts: 0, correct: 0 };
  return {
    ...activity,
    [key]: {
      attempts: previous.attempts + 1,
      correct: previous.correct + Number(correct),
    },
  };
}

const shortDay = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const shortMonth = new Intl.DateTimeFormat('de-DE', { month: 'short' });
const fullMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' });
const fullDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

// Work in local calendar dates, including when a day lasts 23 or 25 hours.
function offset(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function activityChart(activity: Activity, period: Period, now: number) {
  const today = offset(new Date(now), 0);
  const count = { days: 7, weeks: 8, months: 12 }[period];
  const monday = offset(today, -((today.getDay() + 6) % 7));
  const bars = Array.from({ length: count }, (_, i) => {
    const delta = i + 1 - count;
    let start = offset(today, delta);
    let end = start;
    let label = shortDay.format(start).replace('.', '');
    let title = fullDate.format(start);
    if (period === 'weeks') {
      start = offset(monday, delta * 7);
      end = delta === 0 ? today : offset(start, 6);
      label = shortDate.format(start);
      title =
        start.getTime() === end.getTime()
          ? fullDate.format(start)
          : label + ' – ' + shortDate.format(end);
    } else if (period === 'months') {
      start = new Date(today.getFullYear(), today.getMonth() + delta, 1, 12);
      end = delta === 0 ? today : new Date(start.getFullYear(), start.getMonth() + 1, 0, 12);
      label = shortMonth.format(start).slice(0, 3);
      title = fullMonth.format(start);
    }

    let attempts = 0;
    let correct = 0;
    for (let day = start; day <= end; day = offset(day, 1)) {
      const entry = activity[dayKey(day)];
      if (
        entry &&
        Number.isSafeInteger(entry.attempts) &&
        Number.isSafeInteger(entry.correct) &&
        entry.attempts >= entry.correct &&
        entry.correct >= 0
      ) {
        attempts += entry.attempts;
        correct += entry.correct;
      }
    }
    return { start, label, title, attempts, correct };
  });

  const attempts = bars.reduce((total, bar) => total + bar.attempts, 0);
  const correct = bars.reduce((total, bar) => total + bar.correct, 0);
  const peak = Math.max(2, ...bars.map((bar) => bar.attempts));
  const scale = 2 * Math.ceil(peak / 2);
  return {
    bars,
    attempts,
    correct,
    scale,
    accuracy: attempts ? Math.round((100 * correct) / attempts) : null,
    range:
      period === 'months'
        ? bars[0].label +
          ' ' +
          bars[0].start.getFullYear() +
          ' – ' +
          bars[count - 1].label +
          ' ' +
          today.getFullYear()
        : shortDate.format(bars[0].start) + ' – ' + shortDate.format(today),
  };
}

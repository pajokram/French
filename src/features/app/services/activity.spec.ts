import { activityChart, dayKey, recordActivity } from './activity';

describe('Lernverlauf', () => {
  it('zählt jede gewertete Aufgabe am lokalen Kalendertag', () => {
    const now = new Date(2026, 0, 1, 0, 5).getTime();
    const previous = recordActivity({}, now - 600000, false);
    const first = recordActivity(previous, now, true);
    const activity = recordActivity(first, now, false);
    expect(activity['2025-12-31']).toEqual({ attempts: 1, correct: 0 });
    expect(activity['2026-01-01']).toEqual({ attempts: 2, correct: 1 });
    expect(first['2026-01-01'].attempts).toBe(1);
    const data = activityChart(activity, 'days', now);
    expect(data.bars.length).toBe(7);
    expect(data.attempts).toBe(3);
    expect(data.accuracy).toBe(33);
    expect(data.bars.at(-1)?.correct).toBe(1);
  });

  it('erhält sieben Kalendertage über die Zeitumstellung hinweg', () => {
    const data = activityChart(
      {
        '2026-03-23': { attempts: 5, correct: 5 },
        '2026-03-24': { attempts: 1, correct: 1 },
        '2026-03-29': { attempts: 2, correct: 2 },
      },
      'days',
      new Date(2026, 2, 30, 0, 1).getTime(),
    );
    expect(dayKey(data.bars[0].start)).toBe('2026-03-24');
    expect(data.bars.map((b) => b.attempts)).toEqual([1, 0, 0, 0, 0, 2, 0]);
  });

  it('trennt Kalenderwochen am Montag und ignoriert zukünftige Tage', () => {
    const data = activityChart(
      {
        '2026-12-13': { attempts: 2, correct: 1 },
        '2026-12-14': { attempts: 1, correct: 1 },
        '2026-12-15': { attempts: 4, correct: 0 },
      },
      'weeks',
      new Date(2026, 11, 14).getTime(),
    );
    expect(data.bars.length).toBe(8);
    expect(data.bars.at(-2)?.attempts).toBe(2);
    expect(data.bars.at(-1)?.attempts).toBe(1);
    expect(data.accuracy).toBe(67);
  });

  it('fasst zwölf Monate inklusive Schalttag zusammen', () => {
    const data = activityChart(
      {
        '2024-01-31': { attempts: 1, correct: 1 },
        '2024-02-01': { attempts: 1, correct: 1 },
        '2024-02-29': { attempts: 3, correct: 2 },
        '2025-01-01': { attempts: 2, correct: 0 },
      },
      'months',
      new Date(2025, 0, 1).getTime(),
    );
    expect(data.bars.length).toBe(12);
    expect(data.bars[0].attempts).toBe(4);
    expect(data.attempts).toBe(6);
    expect(data.accuracy).toBe(50);
  });

  it('erfindet für eine leere Historie keine Trefferquote', () => {
    const data = activityChart({}, 'days', Date.now());
    expect(data.accuracy).toBeNull();
    expect(data.scale).toBeGreaterThan(0);
  });
});

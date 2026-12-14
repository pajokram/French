import { computed, Injectable, signal } from '@angular/core';
import { Activity, recordActivity } from './activity';
import { packSize } from './packs';
import { Gap } from '../../../shared/course';

export interface RecordCard {
  attempts: number;
  correct: number;
  streak: number;
  due: number;
  lastSentence: number;
  forms: { word: string; attempts: number; correct: number }[];
}
export type History = Record<number, RecordCard>;
interface Profile {
  history: History;
  vocabulary: number[];
  seen: number[];
  activity?: Activity;
}

// Keep existing achievements and migrate the old stars exactly once on save.
export function readProfile(raw: string): Profile {
  const data = JSON.parse(raw) as Partial<Profile> & { favorites?: number[] };
  const vocabulary = data.vocabulary ?? data.favorites ?? [];
  const seen = data.seen ?? [];
  if (
    !Array.isArray(vocabulary) ||
    !Array.isArray(seen) ||
    !data.history ||
    Object.values(data.history).some(
      (card) => !Number.isFinite(card.due) || !Array.isArray(card.forms),
    )
  ) {
    throw new Error('Ungültiger Lernstand');
  }
  return { history: data.history, activity: data.activity, vocabulary, seen };
}
const storageKey = 'french-course.learning.v1';
const minutes = [10, 1440, 4320, 10080, 20160, 43200];

export function grade(
  previous: RecordCard | undefined,
  gap: Gap,
  ok: boolean,
  now: number,
): RecordCard {
  const streak = ok ? (previous?.streak ?? 0) + 1 : 0;
  const forms = [...(previous?.forms ?? [])];
  const word = gap.answer.toLowerCase();
  const i = forms.findIndex((form) => form.word === word);
  const old = forms[i];
  forms[i < 0 ? forms.length : i] = {
    word,
    attempts: (old?.attempts ?? 0) + 1,
    correct: (old?.correct ?? 0) + Number(ok),
  };
  return {
    attempts: (previous?.attempts ?? 0) + 1,
    correct: (previous?.correct ?? 0) + Number(ok),
    streak,
    forms,
    lastSentence: gap.example.row.id,
    due: now + minutes[Math.min(streak, minutes.length - 1)] * 60000,
  };
}

export function shuffled<T>(items: T[]): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

// One task per headword. Freeze the queue so that grading cannot move the current task.
export function planRound(pool: Gap[], history: History, now: number) {
  const chosen = new Map<number, Gap>();
  for (const gap of shuffled(pool)) {
    const id = gap.term.id;
    if (gap.disabled) continue;
    if (!chosen.has(id) || chosen.get(id)?.example.row.id === history[id]?.lastSentence)
      chosen.set(id, gap);
  }
  function priority(gap: Gap) {
    const card = history[gap.term.id];
    return card ? card.due - now : 0;
  }
  return [...chosen.values()].sort((a, b) => priority(a) - priority(b)).slice(0, packSize);
}

@Injectable({ providedIn: 'root' })
export class Learning {
  readonly unavailable = signal(false);
  private readonly profile = signal<Profile>(this.read());
  readonly history = computed(() => this.profile().history);
  readonly activity = computed(() => this.profile().activity ?? {});
  readonly hasUndated = computed(() => {
    const total = Object.values(this.history()).reduce((sum, card) => sum + card.attempts, 0);
    const dated = Object.values(this.activity()).reduce(
      (sum, day) => sum + (day?.attempts ?? 0),
      0,
    );
    return total > dated;
  });
  readonly vocabulary = computed(
    () => new Set([...this.profile().vocabulary, ...this.profile().seen]),
  );

  // Older profiles only contain statistics. A previous attempt need not
  // have reached the solution, so keep pack completion separate.
  readonly seen = computed(() => new Set(this.profile().seen));

  complete(id: number) {
    if (!this.seen().has(id)) this.save({ ...this.profile(), seen: [...this.seen(), id] });
  }

  private read(): Profile {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return readProfile(raw);
    } catch {
      this.unavailable.set(true);
    }
    return { history: {}, vocabulary: [], seen: [] };
  }

  private save(profile: Profile) {
    this.profile.set(profile);
    try {
      localStorage.setItem(storageKey, JSON.stringify(profile));
      this.unavailable.set(false);
    } catch {
      this.unavailable.set(true);
    }
  }

  addWord(id: number) {
    if (this.vocabulary().has(id)) return;
    this.save({ ...this.profile(), vocabulary: [...this.profile().vocabulary, id] });
  }

  record(gap: Gap, ok: boolean) {
    const id = gap.term.id;
    const history = this.history();
    const now = Date.now();
    this.save({
      ...this.profile(),
      history: { ...history, [id]: grade(history[id], gap, ok, now) },
      activity: recordActivity(this.activity(), now, ok),
    });
  }
}

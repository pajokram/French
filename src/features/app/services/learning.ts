import { shuffled } from '../../../shared/helpers/shuffle';

import { computed, Injectable, signal } from '@angular/core';
import { Activity, recordActivity } from './activity';
import { PackFilter, parsePackFilter, exampleKey, groupByWord, packSize } from './packs';
import { Gap } from '../../../shared/course';

export interface RecordCard {
  attempts: number;
  correct: number;
  correctByCue?: Record<number, number>;
  streak: number;
  due: number;
  lastSentence: number;
  forms: { word: string; attempts: number; correct: number }[];
}
export type History = Record<number, RecordCard>;
interface Profile {
  packSeed?: number;
  level?: PackFilter;
  history: History;
  vocabulary: number[];
  seen: number[];
  previewed?: number[];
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
  const packSeed = Number.isSafeInteger(data.packSeed) ? data.packSeed : undefined;
  return {
    history: data.history,
    activity: data.activity,
    vocabulary,
    seen,
    previewed: Array.isArray(data.previewed) ? data.previewed.filter(Number.isSafeInteger) : [],
    packSeed,
    level: parsePackFilter(data.level),
  };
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
  const correctByCue = { ...previous?.correctByCue };
  if (ok) correctByCue[gap.cue.id] = (correctByCue[gap.cue.id] ?? 0) + 1;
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
    correctByCue,
    streak,
    forms,
    lastSentence: gap.example.row.id,
    due: now + minutes[Math.min(streak, minutes.length - 1)] * 60000,
  };
}

// Mixed rounds (collection and reviews) can also contain both directions of the same sentence.
export function planRound(pool: Gap[], history: History, now: number, guided = false) {
  const options = groupByWord(shuffled(pool));
  const priority = (id: number) => history[id]?.due ?? now;
  const ids = [...options.keys()].sort((a, b) => priority(a) - priority(b));
  const assigned = new Map<string, Gap>();

  // If a word has no free example, try moving the current owner to another sentence.
  // Earlier, higher-priority words always keep a place in the round.
  function assign(id: number, visited: Set<string>): boolean {
    const candidates = options.get(id)!;
    const last = history[id]?.lastSentence;
    const repeated = (gap: Gap) => Number(gap.example.row.id === last);
    if (guided && !history[id]?.streak) {
      const length = (g: Gap) => g.example.fr.text.length + g.example.de.text.length;
      candidates.sort((a, b) => length(a) - length(b));
    }
    candidates.sort((a, b) => repeated(a) - repeated(b));
    const free = candidates.find((gap) => !assigned.has(exampleKey(gap)));
    if (free) {
      assigned.set(exampleKey(free), free);
      return true;
    }
    for (const gap of candidates) {
      const key = exampleKey(gap);
      if (visited.has(key)) continue;
      visited.add(key);
      if (assign(assigned.get(key)!.term.id, visited)) {
        assigned.set(key, gap);
        return true;
      }
    }
    return false;
  }

  for (const id of ids) {
    assign(id, new Set());
    if (assigned.size === packSize) break;
  }
  return [...assigned.values()].sort((a, b) => priority(a.term.id) - priority(b.term.id));
}

@Injectable({ providedIn: 'root' })
export class Learning {
  readonly unavailable = signal(false);
  private readonly profile = signal<Profile>(this.read());
  readonly level = computed(() => this.profile().level);
  readonly packSeed = computed(() => this.profile().packSeed);

  initializePacks() {
    if (this.packSeed() !== undefined || this.unavailable()) return;
    this.save({ ...this.profile(), packSeed: Math.floor(Math.random() * 0x100000000) });
  }

  chooseLevel(level: PackFilter | undefined) {
    this.save({ ...this.profile(), level });
  }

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

  // Only keep previewed words until their first completed pack exercise.
  readonly previewed = computed(() => new Set(this.profile().previewed));

  rememberPreview(ids: number[]) {
    this.save({ ...this.profile(), previewed: [...new Set([...this.previewed(), ...ids])] });
  }

  complete(id: number) {
    if (this.seen().has(id)) return;
    this.save({
      ...this.profile(),
      seen: [...this.seen(), id],
      previewed: this.profile().previewed?.filter((word) => word !== id),
    });
  }

  private read(): Profile {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return readProfile(raw);
    } catch {
      this.unavailable.set(true);
    }
    return { history: {}, vocabulary: [], seen: [], level: 'start' };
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

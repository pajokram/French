import { Lang } from '../../../shared/contract/contract';
import { Level, parseLevel } from '../../../shared/levels';
import { Gap } from '../../../shared/course';

export type PackFilter = Level | 'verbs';
export function parsePackFilter(value: unknown): PackFilter | undefined {
  return value === 'verbs' ? value : parseLevel(value);
}

// In both directions it is the French word that determines the verb collection.
export function filterPackGaps(gaps: Gap[], filter?: PackFilter) {
  if (!filter) return gaps;
  if (filter === 'verbs') {
    return gaps.filter(({ term, cue }) => {
      const french = term.lang === 'fr' ? term : cue;
      return french.category === 'verb' && french.tags?.includes('Grundverben');
    });
  }
  return gaps.filter((gap) => gap.term.level === filter);
}

export const packSize = 8;
export interface Pack {
  ids: number[];
  gaps: Gap[];
}

// Compare the visible sentence pair, including when two rows use different markup or IDs.
export function exampleKey({ example }: Gap): string {
  const normalize = (text: string) =>
    text.normalize('NFC').trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
  return normalize(example.fr.text) + '\n' + normalize(example.de.text);
}

export function groupByWord(gaps: Gap[], lang?: Lang) {
  const byWord = new Map<number, Gap[]>();
  for (const gap of gaps) {
    if (gap.disabled || (lang && gap.term.lang !== lang)) continue;
    const entries = byWord.get(gap.term.id) ?? [];
    entries.push(gap);
    byWord.set(gap.term.id, entries);
  }
  return byWord;
}

// Fisher–Yates with a per-profile seed keeps a partially solved pack stable across reloads.
function shuffleIds(ids: number[], seed: number) {
  let state = seed;
  for (let i = ids.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 0x100000000) * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
}

export function makePacks(gaps: Gap[], lang: Lang, seed?: number): Pack[] {
  const byWord = groupByWord(gaps, lang);
  const packs: Pack[] = [];
  const open: { pack: Pack; reserved: Set<string> }[] = [];
  const ids = [...byWord.keys()].sort((a, b) => a - b);
  if (seed !== undefined) shuffleIds(ids, seed);
  for (const id of ids) {
    const options = byWord.get(id)!;
    // Reserve all variants together so even a resumed pack cannot reuse an earlier sentence.
    const keys = options.map(exampleKey);
    let slot = open.find(({ reserved }) => keys.every((key) => !reserved.has(key)));
    if (!slot) {
      slot = { pack: { ids: [], gaps: [] }, reserved: new Set() };
      packs.push(slot.pack);
      open.push(slot);
    }
    slot.pack.ids.push(id);
    slot.pack.gaps.push(...options);
    for (const key of keys) slot.reserved.add(key);
    if (slot.pack.ids.length === packSize) open.splice(open.indexOf(slot), 1);
  }
  return packs;
}

export function packState(packs: Pack[], seen: ReadonlySet<number>) {
  const first = packs.findIndex((pack) => pack.ids.some((id) => !seen.has(id)));
  const unlocked = new Set<number>();
  const current = first < 0 ? packs.length - 1 : first;
  for (const pack of packs.slice(0, current + 1)) {
    for (const id of pack.ids) unlocked.add(id);
  }
  return { current, unlocked, finished: first < 0 && packs.length > 0 };
}

export function pending(pack: Pack, seen: ReadonlySet<number>) {
  const remaining = pack.gaps.filter((g) => !seen.has(g.term.id));
  return remaining.length ? remaining : pack.gaps;
}

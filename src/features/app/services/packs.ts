import { Lang } from '../../../shared/contract/contract';
import { Gap } from '../../../shared/course';

export const packSize = 8;
export interface Pack {
  ids: number[];
  gaps: Gap[];
}

// Group by target, not by sentence. Editing topics or adding more examples
// for an existing word must never move that word into another pack.
export function makePacks(gaps: Gap[], lang: Lang): Pack[] {
  const byWord = new Map<number, Gap[]>();
  for (const gap of gaps) {
    if (gap.disabled || gap.term.lang !== lang) continue;
    const entries = byWord.get(gap.term.id) ?? [];
    entries.push(gap);
    byWord.set(gap.term.id, entries);
  }
  const words = [...byWord.keys()].sort((a, b) => a - b);
  const packs: Pack[] = [];
  for (let i = 0; i < words.length; i += packSize) {
    const ids = words.slice(i, i + packSize);
    packs.push({ ids, gaps: ids.flatMap((id) => byWord.get(id)!) });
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

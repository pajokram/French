import { Gap } from '../../../shared/course';
import {
  collections,
  inCollection,
  PackFilter,
  Stage,
  stages,
  termStage,
} from '../../../shared/learning-categories';
import { parseLevel } from '../../../shared/levels';

export function frenchTerm(gap: Gap) {
  return gap.term.lang === 'fr' ? gap.term : gap.cue;
}

export function stageFor(gap: Gap, order: ReadonlyMap<number, number>): Stage {
  return termStage(frenchTerm(gap), !!gap.wordOnly, order);
}

export function filterPackGaps(
  gaps: Gap[],
  filter?: PackFilter,
  order = new Map<number, number>(),
) {
  if (!filter) return gaps;
  if (parseLevel(filter)) return gaps.filter((gap) => gap.term.level === filter);
  const collection = collections.find((item) => item.id === filter);
  if (collection) return gaps.filter((gap) => inCollection(frenchTerm(gap), collection));
  return gaps.filter((gap) => stageFor(gap, order) === filter);
}

export function pathProgress(gaps: Gap[], order: Map<number, number>, seen: ReadonlySet<number>) {
  const words = new Map(stages.map(({ id }) => [id, new Set<number>()]));
  for (const gap of gaps) {
    if (!gap.disabled) words.get(stageFor(gap, order))!.add(gap.term.id);
  }
  return stages.map((stage) => {
    const ids = words.get(stage.id)!;
    let done = 0;
    for (const id of ids) if (seen.has(id)) done++;
    return { ...stage, done, total: ids.size };
  });
}

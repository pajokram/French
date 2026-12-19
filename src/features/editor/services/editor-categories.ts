import { computed, Signal, signal } from '@angular/core';
import { Course, readingRanks } from '../../../shared/course';
import { loadReadingIds } from '../../../shared/course-files';
import {
  collections,
  inCollection,
  PackFilter,
  parsePackFilter,
  stages,
  termStage,
} from '../../../shared/learning-categories';
import { parseLevel } from '../../../shared/levels';

// Keep the choice when switching lists, separate from the editable CSV tables.
export class EditorCategories {
  private readonly selection = signal<PackFilter | 'unassigned' | ''>('');
  readonly selected = this.selection.asReadonly();
  private readonly ids = signal<number[] | undefined>(undefined);
  private readonly status = signal<'idle' | 'loading' | 'failed'>('idle');
  private readonly stage = computed(() => stages.find((s) => s.id === this.selected()));
  readonly loading = computed(() => !!this.stage() && this.status() === 'loading');
  readonly failed = computed(() => !!this.stage() && this.status() === 'failed');
  private readonly order = computed(() => readingRanks(this.ids() ?? [], this.course().byId));

  constructor(private readonly course: Signal<Course>) {}

  async select(value: string) {
    this.selection.set(value === 'unassigned' ? value : (parsePackFilter(value) ?? ''));
    if (!this.stage() || this.ids() || this.status() === 'loading') return;
    this.status.set('loading');
    try {
      this.ids.set(await loadReadingIds());
      this.status.set('idle');
    } catch {
      this.status.set('failed');
    }
  }

  // Match sentence annotations directly. A shared German translation must not
  // pull a different French synonym into the same stage or topic.
  readonly references = computed(() => {
    const filter = this.selected();
    if (!filter) return null;
    const ids = new Set<number>();
    if (this.stage() && !this.ids()) return ids;
    const course = this.course();
    const collection = collections.find((item) => item.id === filter);
    const level = parseLevel(filter);
    const order = this.stage() ? this.order() : undefined;
    for (const term of course.byId.values()) {
      if (level || filter === 'unassigned') {
        if (term.level === level) ids.add(term.id);
      } else if (term.lang === 'fr') {
        if (collection && inCollection(term, collection)) ids.add(term.id);
        if (
          order &&
          (term.level || term.tags?.includes('Lesewortschatz')) &&
          termStage(term, order) === filter
        )
          ids.add(term.id);
      }
    }
    return ids;
  });

  readonly words = computed(() => {
    const refs = this.references();
    if (!refs || this.selected() === 'unassigned' || parseLevel(this.selected())) return refs;
    const words = new Set(refs);
    const translations = this.course().translations;
    for (const id of refs) {
      for (const partner of translations.get(id) ?? []) words.add(partner.id);
    }
    return words;
  });
}

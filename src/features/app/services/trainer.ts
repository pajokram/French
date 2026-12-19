import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { buildCourse, Course, Gap } from '../../../shared/course';
import { loadCourse } from '../../../shared/course-files';
import { TermRow } from '../../../shared/contract/contract';
import { Voice } from '../../../shared/voice';
import { editorLink } from '../../../shell/editor-routes';
import { collections, stages } from '../../../shared/learning-categories';
import { pathProgress } from './learning-path';
import { Learning, planRound } from './learning';
import { filterPackGaps, parsePackFilter, makePacks, packState, pending } from './packs';

export type Tab = 'Üben' | 'Vokabeln' | 'Entdecken' | 'Fortschritt';
export type RoundKind = 'Pack' | 'Meine Vokabeln' | 'Wiederholung' | 'Einzelübung';
export function vocabularyFor(course: Course, saved: ReadonlySet<number>) {
  const words: TermRow[] = [];
  const included = new Set<number>();
  for (const id of saved) {
    const term = course.byId.get(id);
    if (!term || included.has(id)) continue;
    words.push(term);
    included.add(id);
    for (const other of course.translations.get(id) ?? []) included.add(other.id);
  }
  // Match the actual cue/answer pair, not every synonym of a translation.
  const gaps = course
    .practiceGaps()
    .filter(
      (g) =>
        (saved.has(g.term.id) && (g.wordOnly || course.difficulty.suitable(g.example, g.term))) ||
        (saved.has(g.cue.id) && (g.wordOnly || course.difficulty.suitable(g.example, g.cue))),
    );
  return { words, included, gaps };
}

export function correctCount(trainer: Trainer, id: number) {
  const history = trainer.learning.history();
  const translations = trainer.course().translations;
  let count = history[id]?.correct ?? 0;
  for (const other of translations.get(id) ?? []) {
    const reverse = history[other.id];
    if (!reverse) continue;
    // Older attempts have no cue. Only attribute them when the translation is unique.
    count +=
      translations.get(other.id)?.length === 1
        ? reverse.correct
        : (reverse.correctByCue?.[id] ?? 0);
  }
  return count;
}

/** Shared only by the learner views. The editor keeps its own draft course. */
@Injectable()
export class Trainer implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly learning = inject(Learning);
  readonly voice = inject(Voice);
  readonly mode = signal<'fr-de' | 'de-fr'>(
    this.route.snapshot.queryParamMap.get('mode') === 'fr-de' ? 'fr-de' : 'de-fr',
  );
  readonly editor = editorLink;
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly tab = signal<Tab>('Üben');
  readonly searchQuery = signal('');
  readonly course = signal<Course>(buildCourse([], [], [], { relations: [], disabled: [] }));
  readonly reviews = computed(() => {
    const history = this.learning.history();
    const now = this.now();
    return this.course()
      .practiceGaps()
      .filter((g) => !g.disabled && history[g.term.id]?.due <= now);
  });
  readonly vocabulary = computed(() => vocabularyFor(this.course(), this.learning.vocabulary()));
  readonly stage = computed(() => stages.find((s) => s.id === this.learning.level()));
  readonly direction = computed(() => (this.mode() === 'de-fr' ? 'fr' : 'de'));
  readonly path = computed(() => {
    const { practiceGaps, readingOrder } = this.course();
    const lang = this.direction();
    return pathProgress(
      practiceGaps().filter((g) => g.term.lang === lang),
      readingOrder,
      this.learning.seen(),
    );
  });
  readonly nextStage = computed(() => {
    const index = this.path().findIndex((s) => s.id === this.stage()?.id);
    return index < 0
      ? undefined
      : this.path()
          .slice(index + 1)
          .find((s) => s.done < s.total);
  });
  readonly packs = computed(() => {
    const { practiceGaps, readingOrder } = this.course();
    const filter = this.learning.level();
    const ordered = this.stage() || collections.some((choice) => choice.id === filter);
    return makePacks(
      filterPackGaps(practiceGaps(), filter, readingOrder),
      this.direction(),
      this.learning.packSeed(),
      ordered ? readingOrder : undefined,
    );
  });
  readonly state = computed(() => packState(this.packs(), this.learning.seen()));
  readonly packIndex = signal(0);
  readonly pack = computed(() => this.packs()[this.packIndex()]);
  readonly kind = signal<RoundKind>('Pack');
  readonly round = signal<Gap[]>([]);
  readonly preview = signal(false);
  readonly index = signal(0);
  readonly current = computed(() => this.round()[this.index()]);
  readonly score = signal(0);
  readonly solved = signal(false);
  readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 30000);

  async load() {
    try {
      const { terms, links, sentences, extras } = await loadCourse();
      this.course.set(buildCourse(terms, links, sentences, extras));
      this.learning.initializePacks();
      this.openPack(this.state().current);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy() {
    clearInterval(this.timer);
    this.voice.stop();
  }

  navigate(tab: Tab) {
    this.voice.stop();
    this.searchQuery.set('');
    this.tab.set(tab);
  }

  changeLevel(value: string) {
    this.learning.chooseLevel(parsePackFilter(value));
    this.openPack(this.state().current);
  }

  switchMode() {
    this.mode.update((mode) => (mode === 'de-fr' ? 'fr-de' : 'de-fr'));
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { mode: this.mode() },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.openPack(this.state().current);
  }

  openPack(index: number) {
    const pack = this.packs()[index];
    if (!pack) {
      this.kind.set('Pack');
      this.round.set([]);
      this.preview.set(false);
      this.navigate('Üben');
      return;
    }
    if (index > this.state().current) return;
    this.packIndex.set(index);
    this.begin(pending(pack, this.learning.seen()), 'Pack');
  }

  practiceVocabulary() {
    this.begin(this.vocabulary().gaps, 'Meine Vokabeln');
  }

  wordExercises(id: number) {
    const course = this.course();
    const word = course.byId.get(id);
    if (!word) return [];
    const gaps = course
      .practiceGaps()
      .filter(
        (g) =>
          (g.term.id === id || g.cue.id === id) &&
          (g.wordOnly || course.difficulty.suitable(g.example, word)),
      );
    const direct = gaps.filter((g) => !g.disabled && g.term.id === id);
    return direct.length ? direct : gaps.filter((g) => !g.disabled && g.cue.id === id);
  }

  practiceWord(exercises: Gap[]) {
    this.begin(exercises, 'Einzelübung');
  }

  review() {
    this.begin(this.reviews(), 'Wiederholung');
  }

  private begin(pool: Gap[], kind: RoundKind) {
    const history = this.learning.history();
    const round = planRound(pool, history, Date.now(), kind === 'Pack' && !!this.stage());
    if (!round.length) return;
    this.navigate('Üben');
    this.kind.set(kind);
    this.preview.set(
      kind === 'Pack' &&
        this.pack().ids.every((id) => !this.learning.seen().has(id)) &&
        round.some((gap) => !this.learning.previewed().has(gap.term.id)),
    );
    // New identity resets a partially answered card even on an immediate restart.
    this.round.set(round.map((g) => ({ ...g })));
    this.solved.set(false);
    this.index.set(0);
    this.score.set(0);
  }

  startQuestions() {
    if (!this.preview()) return;
    this.preview.set(false);
    this.learning.rememberPreview(this.round().map((gap) => gap.term.id));
  }

  solve(gap: Gap) {
    this.solved.set(true);
    if (this.kind() !== 'Pack') return;
    if (this.stage() && !this.learning.history()[gap.term.id]?.streak) {
      this.learning.addWord(gap.term.id);
      return;
    }
    this.learning.complete(gap.term.id);
  }

  grade(gap: Gap, ok: boolean) {
    this.learning.record(gap, ok);
    this.now.set(Date.now());
    if (ok) this.score.update((n) => n + 1);
  }

  next() {
    if (!this.solved()) return;
    this.voice.stop();
    this.solved.set(false);
    this.index.update((i) => i + 1);
  }
}

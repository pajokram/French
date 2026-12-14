import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { TermLinksService } from '../../../services/termLinks.service';
import { TermsService } from '../../../services/terms.service';
import { SentencesService } from '../../../services/sentence.service';
import { buildCourse, Course, Extras, Gap, loadExtras } from '../../../shared/course';
import { TermRow } from '../../../shared/contract/contract';
import { Voice } from '../../../shared/voice';
import { editorLink } from '../../../shell/editor-routes';
import { WordService } from './word.service';
import { PracticeRouteStateService } from './route-state.service';
import { Learning, planRound } from './learning';
import { makePacks, packState, pending } from './packs';

export type Tab = 'Suche' | 'Üben' | 'Meine Vokabeln' | 'Fortschritt';
export type RoundKind = 'Pack' | 'Meine Vokabeln' | 'Wiederholung' | 'Einzelübung';
export const categories = {
  noun: 'Substantiv',
  verb: 'Verb',
  expression: 'Ausdruck',
  adjective: 'Adjektiv',
  other: 'Sonstiges',
};
export const packNumber = (index: number) => String(index + 1).padStart(2, '0');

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
  const gaps = course.gaps.filter(
    (g) => !g.disabled && (saved.has(g.term.id) || saved.has(g.cue.id)),
  );
  return { words, included, gaps };
}

/** Shared only by the learner views. The editor keeps its own draft course. */
@Injectable()
export class Trainer implements OnDestroy {
  private readonly terms = inject(TermsService);
  private readonly links = inject(TermLinksService);
  private readonly sentences = inject(SentencesService);
  private readonly route = inject(PracticeRouteStateService);
  private readonly extras = signal<Extras>({ relations: [], disabled: [] });
  readonly learning = inject(Learning);
  readonly voice = inject(Voice);
  readonly mode = inject(WordService).mode;
  readonly editor = editorLink;
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly tab = signal<Tab>('Üben');
  readonly course = computed(() =>
    buildCourse(this.terms.terms(), this.links.links(), this.sentences.sentences(), this.extras()),
  );
  readonly reviews = computed(() => {
    const history = this.learning.history();
    const now = this.now();
    return this.course().gaps.filter((g) => !g.disabled && history[g.term.id]?.due <= now);
  });
  readonly vocabulary = computed(() => vocabularyFor(this.course(), this.learning.vocabulary()));
  readonly packs = computed(() =>
    makePacks(this.course().gaps, this.mode() === 'de-fr' ? 'fr' : 'de'),
  );
  readonly state = computed(() => packState(this.packs(), this.learning.seen()));
  readonly packIndex = signal(0);
  readonly pack = computed(() => this.packs()[this.packIndex()]);
  readonly kind = signal<RoundKind>('Pack');
  readonly round = signal<Gap[]>([]);
  readonly index = signal(0);
  readonly current = computed(() => this.round()[this.index()]);
  readonly score = signal(0);
  readonly solved = signal(false);
  readonly now = signal(Date.now());
  private readonly timer = setInterval(() => this.now.set(Date.now()), 30000);

  async load() {
    try {
      const [, , , extras] = await Promise.all([
        this.terms.loadAll(),
        this.links.loadAll(),
        this.sentences.loadAll(),
        loadExtras(),
      ]);
      this.extras.set(extras);
      this.mode.set(this.route.mode() === 'fr-de' ? 'fr-de' : 'de-fr');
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
    this.tab.set(tab);
  }

  switchMode() {
    this.mode.update((mode) => (mode === 'de-fr' ? 'fr-de' : 'de-fr'));
    this.route.patch({ mode: this.mode() });
    this.openPack(this.state().current);
  }

  openPack(index: number) {
    const pack = this.packs()[index];
    if (!pack || index > this.state().current) return;
    this.packIndex.set(index);
    this.begin(pending(pack, this.learning.seen()), 'Pack');
  }

  practiceVocabulary() {
    this.begin(this.vocabulary().gaps, 'Meine Vokabeln');
  }

  practiceWord(id: number) {
    const gaps = this.vocabulary().gaps.filter((g) => g.term.id === id || g.cue.id === id);
    const direct = gaps.filter((g) => g.term.id === id);
    this.begin(direct.length ? direct : gaps, 'Einzelübung');
  }

  review() {
    this.begin(this.reviews(), 'Wiederholung');
  }

  private begin(pool: Gap[], kind: RoundKind) {
    const round = planRound(pool, this.learning.history(), Date.now());
    if (!round.length) return;
    this.navigate('Üben');
    this.kind.set(kind);
    // New identity resets a partially answered card even on an immediate restart.
    this.round.set(round.map((g) => ({ ...g })));
    this.solved.set(false);
    this.index.set(0);
    this.score.set(0);
  }

  solve(gap: Gap) {
    this.solved.set(true);
    if (this.kind() === 'Pack') this.learning.complete(gap.term.id);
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

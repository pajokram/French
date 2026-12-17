import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  viewChild,
} from '@angular/core';
import { gsap } from 'gsap';
import { MatIcon } from '@angular/material/icon';
import { TermLabel } from './term-label';
import { CardIllustration } from './card-illustration';
import { fold, Gap } from './course';
import { Lang } from './contract/contract';
import { sentenceRecording, termRecording, Voice } from './voice';
import { reducedMotion } from './motion';
import { RecordingButton } from './recording-button';
import { SentenceCredit } from './sentence-credit';
import { shuffled } from './helpers/shuffle';

const isLetter = (char: string) => /^\p{L}$/u.test(char);

export function letters(answer: string) {
  const chars = Array.from(answer).filter(isLetter);
  const result = shuffled(chars);
  if (result.join('') === chars.join('')) result.push(result.shift()!);
  return result;
}

// Both input methods consume the same tiles, including repeated letters.
// A plain key may stand in for the accented letter in the current slot.
export function tileForKey(key: string, tiles: string[], selected: number[], expected: string) {
  const available = (i: number) => !selected.includes(i);
  if (
    key === fold(key) &&
    (fold(expected) === key || (key === 'o' && expected.toLowerCase() === 'œ'))
  ) {
    return tiles.findIndex((tile, i) => available(i) && tile === expected);
  }
  return tiles.findIndex((tile, i) => available(i) && tile.toLowerCase() === key);
}

@Component({
  selector: 'gap-card',
  imports: [MatIcon, RecordingButton, TermLabel, CardIllustration, SentenceCredit],
  templateUrl: './gap-card.html',
  host: {
    class: 'block w-full min-h-0 flex-1 touch-manipulation focus:outline-none',
    tabindex: '-1',
    '(document:keydown)': 'onKey($event)',
  },
})
export class GapCard {
  readonly gap = input.required<Gap>();
  readonly graded = output<boolean>();
  readonly solved = output<void>();
  readonly openWord = output<number>();
  readonly advance = output<void>();
  readonly preview = input(false);
  readonly last = input(false);
  private readonly feedback = viewChild<ElementRef<HTMLElement>>('feedback');
  private readonly answer = viewChild<ElementRef<HTMLElement>>('answer');
  readonly keyboard = input(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly voice = inject(Voice);
  readonly termRecording = termRecording;
  readonly source = computed(() => this.gap().cue.lang);
  readonly target = computed(() => this.gap().term.lang);
  readonly tiles = computed(() => letters(this.gap().answer));
  readonly answerLetters = computed(() => Array.from(this.gap().answer).filter(isLetter));
  // Two grid tracks per letter allow a half-tile offset on the final row.
  readonly tileLayout = computed(() => {
    const count = this.tiles().length;
    const columns =
      count > 18
        ? 7
        : count > 15
          ? 6
          : [3, 6].includes(count)
            ? 3
            : [4, 7, 8, 11, 12].includes(count)
              ? 4
              : 5;
    const grids: Record<number, string> = {
      3: 'max-w-40 grid-cols-6 gap-2',
      4: 'max-w-54 grid-cols-8 gap-2',
      5: 'max-w-68 grid-cols-10 gap-2',
      6: 'max-w-[320px] grid-cols-12 gap-1.5',
      7: 'max-w-[360px] grid-cols-14 gap-1',
    };
    const lastRow = count % columns || columns;
    return {
      grid: grids[columns],
      firstInLastRow: count - lastRow,
      start: [
        'col-start-1',
        'col-start-2',
        'col-start-3',
        'col-start-4',
        'col-start-5',
        'col-start-6',
        'col-start-7',
      ][columns - lastRow],
    };
  });
  readonly selected = linkedSignal<Gap, number[]>({ source: this.gap, computation: () => [] });
  readonly result = linkedSignal<Gap, boolean | null>({
    source: this.gap,
    computation: () => null,
  });
  readonly revealed = linkedSignal({ source: this.gap, computation: () => false });
  readonly slots = computed(() => {
    let n = 0;
    return Array.from(this.gap().answer).map((char) => {
      const index = isLetter(char) ? n++ : -1;
      return { index, value: index < 0 ? char : this.tiles()[this.selected()[index]] };
    });
  });
  readonly complete = computed(() => this.selected().length === this.tiles().length);
  readonly done = computed(
    () =>
      this.revealed() ||
      (this.complete() &&
        this.slots()
          .map((slot) => slot.value)
          .join('') === this.gap().answer),
  );

  constructor() {
    // Animate only newly rendered content. Neither the card nor the sentence rows move.
    afterRenderEffect((onCleanup) => {
      const feedback = this.feedback()?.nativeElement;
      const answer = this.answer()?.nativeElement;
      if (!feedback || !answer || reducedMotion()) return;
      const reveal = gsap.timeline({
        defaults: { ease: 'power2.out', clearProps: 'opacity,transform' },
      });
      reveal
        .from(answer, { opacity: 0, scale: 0.9, duration: 0.24 })
        .from(feedback, { opacity: 0, y: 8, duration: 0.24 }, 0.06);
      onCleanup(() => reveal.revert());
    });
  }

  onKey(event: KeyboardEvent) {
    if (
      !this.keyboard() ||
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      document.querySelector('dialog[open]')
    )
      return;
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || target.closest('input, textarea, select'))
    )
      return;

    if (this.done()) {
      if (
        event.key === 'Enter' &&
        !(target instanceof HTMLElement && target.closest('a, button, summary'))
      ) {
        event.preventDefault();
        if (!event.repeat) this.advance.emit();
      }
      return;
    }
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      this.undo(this.selected().length - 1);
      return;
    }
    if (!isLetter(event.key) || this.complete() || event.repeat) return;
    const expected = this.answerLetters()[this.selected().length];
    const index = tileForKey(event.key.toLowerCase(), this.tiles(), this.selected(), expected);
    if (index >= 0) {
      event.preventDefault();
      // Enter after typing must not reactivate the last clicked navigation button.
      if (target instanceof HTMLElement && target.closest('a, button')) {
        this.host.nativeElement.focus({ preventScroll: true });
      }
      this.pick(index);
    }
  }

  pick(index: number) {
    if (this.complete() || this.done() || this.selected().includes(index)) return;
    this.selected.update((ids) => [...ids, index]);
    if (this.complete()) this.finish(this.done());
  }

  undo(index: number) {
    if (!this.done()) this.selected.update((ids) => ids.filter((_, i) => i !== index));
  }

  reveal() {
    this.revealed.set(true);
    this.finish(false);
  }

  recording(lang: Lang) {
    const gap = this.gap();
    return gap.wordOnly
      ? termRecording(gap.term.lang === lang ? gap.term : gap.cue)
      : sentenceRecording(gap.example.row, lang);
  }

  private finish(ok: boolean) {
    if (this.result() === null) {
      this.result.set(ok);
      if (!this.preview()) this.graded.emit(ok);
    }
    if (!this.done()) return;
    const path = this.recording('fr');
    this.solved.emit();
    if (path) this.voice.play(path);
  }
}

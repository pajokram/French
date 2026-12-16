import {
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  output,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIcon } from '@angular/material/icon';
import { TermLabel } from '../../shared/term-label';
import { CardIllustration } from '../../shared/card-illustration';
import { languages } from '../../shared/course';
import { DialogMotion, EnterMotion } from '../../shared/motion';
import { RecordingButton } from '../../shared/recording-button';
import { sentenceRecording, termRecording } from '../../shared/voice';
import { WordProgress } from './word-progress';
import { categoryLabels as categories } from '../../shared/contract/contract';
import { correctCount, Trainer } from './services/trainer';
import { beautifyGenus } from '../../shared/helpers/language';
import { AddWord } from './add-word';
import { SentenceCredit } from '../../shared/sentence-credit';

@Component({
  selector: 'word-dialog',
  imports: [
    TermLabel,
    WordProgress,
    CardIllustration,
    DialogMotion,
    EnterMotion,
    DatePipe,
    MatIcon,
    RecordingButton,
    AddWord,
    SentenceCredit,
  ],
  templateUrl: './word-dialog.html',
})
export class WordDialog {
  readonly trainer = inject(Trainer);
  readonly openNetwork = output<number>();
  readonly languages = languages;
  readonly genus = beautifyGenus;
  readonly categories = categories;
  readonly sentenceRecording = sentenceRecording;
  readonly termRecording = termRecording;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detail');
  readonly trail = signal<number[]>([]);
  readonly word = computed(() => this.trainer.course().byId.get(this.trail().at(-1) ?? -1));
  private readonly content = viewChild<ElementRef<HTMLElement>>('content');
  readonly examples = computed(
    () => this.trainer.course().examples.get(this.word()?.id ?? -1) ?? [],
  );
  readonly exampleIndex = linkedSignal({ source: this.word, computation: () => 0 });
  readonly correctCount = computed(() => correctCount(this.trainer, this.word()?.id ?? -1));

  changeExample(delta: number) {
    this.trainer.voice.stop();
    this.exampleIndex.update((index) => index + delta);
  }

  readonly canPractice = computed(() => {
    const id = this.word()?.id;
    return this.trainer.vocabulary().gaps.some((g) => g.term.id === id || g.cue.id === id);
  });

  open(id: number) {
    if (!this.trainer.course().byId.has(id)) return;
    this.trainer.voice.stop();
    const el = this.dialog().nativeElement;
    this.trail.set(el.open ? [...this.trail(), id] : [id]);
    if (!el.open) el.showModal();
    this.content()?.nativeElement.scrollTo(0, 0);
    this.exampleIndex.set(0);
  }

  back() {
    this.trainer.voice.stop();
    this.trail.update((ids) => ids.slice(0, -1));
    this.content()?.nativeElement.scrollTo(0, 0);
  }
}

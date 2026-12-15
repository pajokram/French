import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIcon } from '@angular/material/icon';
import { TermLabel } from '../../shared/term-label';
import { CardIllustration } from '../../shared/card-illustration';
import { languages } from '../../shared/course';
import { DialogMotion, EnterMotion } from '../../shared/motion';
import { RecordingButton } from '../../shared/recording-button';
import { sentenceRecording, termRecording } from '../../shared/voice';
import { categories, Trainer } from './services/trainer';
import { beautifyGenus } from './helpers/utils';
import { AddWord } from './vocabulary';

@Component({
  selector: 'word-dialog',
  imports: [
    TermLabel,
    CardIllustration,
    DialogMotion,
    EnterMotion,
    DatePipe,
    MatIcon,
    RecordingButton,
    AddWord,
  ],
  templateUrl: './word-dialog.html',
})
export class WordDialog {
  readonly trainer = inject(Trainer);
  readonly languages = languages;
  readonly genus = beautifyGenus;
  readonly categories = categories;
  readonly sentenceRecording = sentenceRecording;
  readonly termRecording = termRecording;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('detail');
  readonly trail = signal<number[]>([]);
  readonly word = computed(() => this.trainer.course().byId.get(this.trail().at(-1) ?? -1));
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
    el.scrollTop = 0;
  }

  back() {
    this.trainer.voice.stop();
    this.trail.update((ids) => ids.slice(0, -1));
    this.dialog().nativeElement.scrollTop = 0;
  }
}

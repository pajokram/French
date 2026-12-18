import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { Lang } from '../../../../../shared/contract/contract';
import { filename, Recording } from '../../../services/editor-recordings';
import { EditorStore } from '../../../services/editor-store.service';
import { TTSService } from '../../../services/tts.service';

@Component({
  selector: 'editor-audio',
  imports: [MatIcon],
  templateUrl: './editor-audio.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': '$event.stopPropagation()', class: 'inline-flex min-w-0' },
})
export class EditorAudio {
  private readonly store = inject(EditorStore);
  private readonly destroy = inject(DestroyRef);
  readonly tts = inject(TTSService);
  readonly kind = input.required<Recording['kind']>();
  readonly recordingId = input.required<number>();
  readonly lang = input.required<Lang>();
  readonly compact = input(false, { transform: booleanAttribute });
  readonly recording = computed<Recording>(() => ({
    kind: this.kind(),
    id: this.recordingId(),
    lang: this.lang(),
  }));
  readonly status = computed(() => this.store.audioStatus(this.recording()));
  readonly playing = signal(false);
  readonly generating = signal<Recording | null>(null);
  private audio?: HTMLAudioElement;

  constructor() {
    effect(() => {
      if (this.tts.batchActive()) this.stop();
    });
    effect((onCleanup) => {
      const recording = this.recording();
      const recordings = this.store.recordings;
      if (!this.compact() && !recordings.indexed && !untracked(() => recordings.has(recording))) {
        void recordings.check(recording).catch(() => false);
      }
      onCleanup(() => this.stop());
    });
  }

  private stop() {
    this.audio?.pause();
    this.audio = undefined;
    this.playing.set(false);
  }

  toggle() {
    if (this.playing()) this.stop();
    else this.play();
  }

  private play() {
    this.stop();
    const audio = new Audio('/sounds/' + filename(this.recording()));
    this.audio = audio;
    this.playing.set(true);
    audio.onended = () => {
      if (this.audio === audio) this.stop();
    };
    audio.play().catch(() => {
      if (this.audio !== audio) return;
      this.stop();
      this.tts.error.set('Diese Aufnahme konnte nicht abgespielt werden.');
    });
  }

  async generate() {
    this.stop();
    const target = this.recording();
    this.generating.set(target);
    const result =
      target.kind === 'term'
        ? await this.tts.generateTermAudio(target.id)
        : await this.tts.generateSentenceAudio(target.id, target.lang);
    this.generating.set(null);
    if (result.success && !this.destroy.destroyed && this.recording() === target) this.play();
  }
}

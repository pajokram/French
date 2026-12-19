import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  Renderer2,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Lang } from '../../../../../shared/contract/contract';
import { EditorAutosave } from '../../../services/editor-autosave';
import { filename, Recording } from '../../../services/editor-recordings';
import { EditorStore } from '../../../services/editor-store.service';
import { TTSService } from '../../../services/tts.service';

type BatchMode = 'generate' | 'review';

interface Batch {
  mode: BatchMode;
  recordings: Recording[];
  delay: number;
  index: number;
  skipped: number;
}

@Component({
  selector: 'editor-audio-batch',
  imports: [FormsModule],
  templateUrl: './audio-batch.component.html',
})
export class AudioBatchComponent {
  private readonly store = inject(EditorStore);
  private readonly autosave = inject(EditorAutosave);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly tts = inject(TTSService);
  readonly kind = input.required<Recording['kind']>();
  readonly recordings = input.required<readonly Recording[]>();
  readonly editRecording = output<number>();

  readonly expanded = signal(false);
  readonly mode = linkedSignal<BatchMode>(() =>
    this.kind() === 'sentence' ? 'generate' : 'review',
  );
  readonly language = linkedSignal<Lang | 'both'>(() => (this.mode() === 'review' ? 'both' : 'fr'));
  readonly delay = signal<number | null>(5);
  readonly validDelay = computed(() => {
    const delay = this.delay();
    return delay !== null && Number.isInteger(delay) && delay >= 1 && delay <= 120;
  });
  readonly batch = signal<Batch | null>(null);
  readonly phase = signal<
    'generating' | 'playing' | 'waiting' | 'saving' | 'error' | 'playback-error'
  >('generating');
  readonly secondsLeft = signal(0);
  readonly summary = signal('');
  readonly current = computed(() => {
    const batch = this.batch();
    return batch?.recordings[batch.index];
  });
  readonly currentText = computed(() => {
    const recording = this.current();
    return recording && this.tts.recordingText(recording);
  });
  readonly takeSource = signal<string | null>(null);
  readonly reviewingStale = computed(() => {
    const recording = this.current();
    return (
      this.batch()?.mode === 'review' &&
      !this.takeSource() &&
      !!recording &&
      this.store.audioStatus(recording) === 'stale'
    );
  });
  readonly canReview = computed(() => this.phase() !== 'generating' && this.phase() !== 'saving');
  readonly candidates = computed(() => {
    const language = this.kind() === 'sentence' ? this.language() : 'both';
    const mode = this.mode();
    return this.recordings().filter((recording) => {
      if (language !== 'both' && recording.lang !== language) return false;
      const status = this.store.audioStatus(recording);
      return mode === 'review'
        ? status !== 'missing'
        : status !== 'current' && !!this.tts.recordingText(recording)?.trim();
    });
  });

  private audio?: HTMLAudioElement;
  private playbackUrl?: string;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    const unlisten = inject(Renderer2).listen(
      'document',
      'keydown',
      (event: KeyboardEvent) => this.handleShortcut(event),
      { capture: true },
    );
    inject(DestroyRef).onDestroy(() => {
      unlisten();
      this.stop();
    });
  }

  private handleShortcut(event: KeyboardEvent) {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      this.host.closest('[inert]')
    ) {
      return;
    }

    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="dialog"], [role="alertdialog"], .cdk-overlay-container',
      )
    ) {
      return;
    }

    const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
    const buttons = this.host.querySelectorAll<HTMLButtonElement>(
      'button[aria-keyshortcuts]:enabled',
    );
    const button = Array.from(buttons).find(
      (candidate) => candidate.getAttribute('aria-keyshortcuts') === key,
    );
    if (!button) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    button.click();
  }

  toggle(mode: BatchMode) {
    if (this.batch()) return;
    const sameMode = this.mode() === mode;
    if (!sameMode) this.summary.set('');
    this.mode.set(mode);
    this.expanded.set(!sameMode || !this.expanded());
  }

  start() {
    const recordings = this.candidates();
    const delay = this.delay();
    if (delay === null || !this.validDelay() || !recordings.length || !this.tts.startBatch()) {
      return;
    }
    this.summary.set('');
    const batch = { mode: this.mode(), recordings, delay, index: 0, skipped: 0 };
    this.batch.set(batch);
    this.startCurrent(batch);
  }

  retry() {
    const batch = this.batch();
    if (batch && this.canReview()) void this.generate(batch);
  }

  editCurrent() {
    const recording = this.current();
    if (recording) this.editRecording.emit(recording.id);
  }

  skip() {
    const batch = this.batch();
    if (batch && this.canReview()) this.advance(batch, true);
  }

  stop(message = 'Audio-Automatik gestoppt.') {
    if (!this.batch()) return;
    this.clearPlayback();
    this.audio = undefined;
    this.batch.set(null);
    this.tts.stopBatch();
    this.summary.set(message);
  }

  private startCurrent(batch: Batch) {
    if (batch.mode === 'generate') {
      void this.generate(batch);
      return;
    }
    const recording = batch.recordings[batch.index];
    this.takeSource.set(null);
    this.playbackUrl = '/sounds/' + filename(recording);
    this.listen();
  }

  private async generate(batch: Batch) {
    this.clearPlayback();
    this.takeSource.set(null);
    this.playbackUrl = undefined;
    this.phase.set('generating');
    const recording = batch.recordings[batch.index];
    const result = await this.tts.generatePreview(recording);
    if (this.batch() !== batch) return;
    if (!result.success || !result.source) {
      this.phase.set('error');
      return;
    }
    this.takeSource.set(result.source);
    this.playbackUrl = '/sounds/' + filename(recording) + '?generated=' + Date.now();
    this.listen();
  }

  listen() {
    const batch = this.batch();
    if (!batch || !this.playbackUrl) return;
    this.clearPlayback();
    this.phase.set('playing');
    const audio = (this.audio ??= new Audio());
    const playbackError = () => {
      if (audio.onerror !== playbackError) return;
      this.clearPlayback();
      this.phase.set('playback-error');
    };
    audio.onerror = playbackError;
    audio.onended = () => {
      this.clearPlayback();
      this.phase.set('waiting');
      const deadline = Date.now() + batch.delay * 1000;
      const update = () => {
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          const source = this.takeSource();
          if (source) void this.approve(batch, source);
          else this.advance(batch, false);
        } else {
          this.secondsLeft.set(Math.ceil(remaining / 1000));
          this.timer = setTimeout(update, Math.min(remaining, 1000));
        }
      };
      update();
    };
    audio.src = this.playbackUrl;
    void audio.play().catch(playbackError);
  }

  private async approve(batch: Batch, source: string) {
    const recording = batch.recordings[batch.index];
    if (!this.tts.approvePreview(recording, source)) {
      this.phase.set('error');
      return;
    }
    this.phase.set('saving');
    const saved = await this.autosave.flush();
    if (this.batch() !== batch) return;
    if (saved) this.advance(batch, false);
    else this.stop('Audio-Automatik gestoppt. Die Freigabe konnte noch nicht gespeichert werden.');
  }

  private advance(batch: Batch, skip: boolean) {
    const index = batch.index + 1;
    const skipped = batch.skipped + Number(skip);
    if (index >= batch.recordings.length) {
      const completed = batch.mode === 'review' ? 'kontrolliert' : 'freigegeben';
      this.stop(`Fertig. ${index - skipped} ${completed}, ${skipped} übersprungen.`);
      return;
    }
    const next = { ...batch, index, skipped };
    this.batch.set(next);
    this.startCurrent(next);
  }

  private clearPlayback() {
    clearTimeout(this.timer);
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.pause();
    }
  }
}

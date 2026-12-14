import { Injectable, signal } from '@angular/core';
import { Lang, SentenceRow, TermRow } from './contract/contract';

export function termRecording(term: TermRow): string | undefined {
  return term.has_audio ? `sounds/term_${term.lang}${term.id}.mp3` : undefined;
}

export function sentenceRecording(row: SentenceRow, lang: Lang): string | undefined {
  const available = lang === 'fr' ? row.has_audio_fr : row.has_audio_de;
  return available ? `sounds/${lang}${row.id}.mp3` : undefined;
}

/** Only play files marked as available in the course data. */
@Injectable({ providedIn: 'root' })
export class Voice {
  private current?: HTMLAudioElement;
  private readonly missing = signal(new Set<string>());
  readonly error = signal(false);

  available(path?: string): path is string {
    return !!path && !this.missing().has(path);
  }

  stop() {
    this.current?.pause();
    this.current = undefined;
    this.error.set(false);
  }

  play(path?: string) {
    this.stop();
    if (!this.available(path)) return;
    const audio = new Audio(path);
    this.current = audio;
    audio.play().catch((error) => {
      if (audio !== this.current) return;
      this.error.set(true);
      // A blocked autoplay attempt must still allow a manual retry.
      if (error.name === 'NotSupportedError' || audio.error) {
        this.missing.update((files) => new Set(files).add(path));
      }
    });
  }
}

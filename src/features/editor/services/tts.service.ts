import { inject, Injectable, signal } from '@angular/core';
import { Lang } from '../../../shared/contract/contract';
import { label } from '../../../shared/course';
import { EditorAutosave } from './editor-autosave';
import { DATA_SERVER, EditorStore } from './editor-store.service';

const models = [
  { id: 'chirp-3-hd', label: 'Chirp 3 HD' },
  { id: 'gemini-2.5-flash-tts', label: 'Gemini 2.5 Flash' },
  { id: 'gemini-2.5-pro-tts', label: 'Gemini 2.5 Pro' },
] as const;
type SpeechModel = (typeof models)[number]['id'];
type GenerationRequest =
  | { kind: 'sentence'; id: number; lang: Lang; model: SpeechModel }
  | { kind: 'term'; id: number; model: SpeechModel };

export type TTSResult = {
  success: boolean;
  path?: string;
  error?: string;
};

@Injectable()
export class TTSService {
  private readonly store = inject(EditorStore);
  private readonly autosave = inject(EditorAutosave);
  readonly busy = signal(false);
  readonly models = models;
  readonly sentenceModel = signal<SpeechModel>('chirp-3-hd');
  readonly termModel = signal<SpeechModel>('chirp-3-hd');
  readonly selectors = [
    { label: 'Sätze', selected: this.sentenceModel },
    { label: 'Wörter', selected: this.termModel },
  ] as const;
  readonly error = signal<string | null>(null);

  generateSentenceAudio(id: number, lang: Lang) {
    return this.generate(
      { kind: 'sentence', id, lang, model: this.sentenceModel() },
      () => this.store.sentences().find((row) => row.id === id)?.[lang],
      () => this.store.markSentenceAudioGenerated(lang, id),
    );
  }

  generateTermAudio(id: number) {
    const term = this.store.termById().get(id);
    return this.generate(
      { kind: 'term', id, model: this.termModel() },
      () => {
        const current = this.store.termById().get(id);
        return current && label(current);
      },
      () => {
        if (term) this.store.markTermAudioGenerated(term.lang, id);
      },
    );
  }

  // Invoked only by an explicit microphone click. Retries apply to CSV writes only.
  private async generate(
    request: GenerationRequest,
    text: () => string | undefined,
    mark: () => void,
  ): Promise<TTSResult> {
    if (this.busy()) return { success: false, error: 'Eine Aufnahme wird bereits erstellt.' };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (!(await this.autosave.flush()))
        return { success: false, error: 'Änderungen noch nicht gespeichert.' };
      const source = text();
      if (!source?.trim()) return { success: false, error: 'Kein Text vorhanden.' };
      const { kind, ...payload } = request;
      const response = await fetch(DATA_SERVER + '/generate/' + kind, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (response.status === 404) {
        return this.failure('Bitte den lokalen Datenserver für die Modellauswahl neu starten.');
      }
      const result: TTSResult = await response.json();
      if (!response.ok || !result.success) {
        return this.failure(result.error || 'Die Aufnahme konnte nicht erzeugt werden.');
      }
      if (text() !== source)
        return { success: false, error: 'Text inzwischen geändert. Aufnahme ist veraltet.' };
      mark();
      await this.autosave.flush();
      return result;
    } catch {
      return this.failure('Aufnahme fehlgeschlagen. Prüfe den lokalen Datenserver.');
    } finally {
      this.busy.set(false);
    }
  }

  private failure(error: string): TTSResult {
    this.error.set(error);
    return { success: false, error };
  }
}

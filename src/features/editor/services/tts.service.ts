import { inject, Injectable, signal } from '@angular/core';
import { Lang } from '../../../shared/contract/contract';
import { label } from '../../../shared/course';
import { EditorAutosave } from './editor-autosave';
import { DATA_SERVER, EditorStore } from './editor-store.service';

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

  generateSentenceAudio(id: number, lang: Lang) {
    return this.generate(
      `sentence?id=${id}&lang=${lang}`,
      () => this.store.sentences().find((row) => row.id === id)?.[lang],
      () => this.store.markSentenceAudioGenerated(lang, id),
    );
  }

  generateTermAudio(id: number) {
    const term = this.store.termById().get(id);
    return this.generate(
      `term?id=${id}`,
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
    endpoint: string,
    text: () => string | undefined,
    mark: () => void,
  ): Promise<TTSResult> {
    if (this.busy()) return { success: false, error: 'Eine Aufnahme wird bereits erstellt.' };
    this.busy.set(true);
    try {
      if (!(await this.autosave.flush()))
        return { success: false, error: 'Änderungen noch nicht gespeichert.' };
      const source = text();
      if (!source?.trim()) return { success: false, error: 'Kein Text vorhanden.' };
      const response = await fetch(DATA_SERVER + '/generate/' + endpoint, { cache: 'no-store' });
      const result: TTSResult = await response.json();
      if (!response.ok || !result.success) return { success: false, error: result.error };
      if (text() !== source)
        return { success: false, error: 'Text inzwischen geändert. Aufnahme ist veraltet.' };
      mark();
      await this.autosave.flush();
      return result;
    } catch {
      return { success: false, error: 'Aufnahme fehlgeschlagen. Prüfe den lokalen Datenserver.' };
    } finally {
      this.busy.set(false);
    }
  }
}

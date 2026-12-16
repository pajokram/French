import { inject, Injectable, signal } from '@angular/core';
import { Lang } from '../../../shared/contract/contract';
import { label } from '../../../shared/course';
import { EditorAutosave } from './editor-autosave';
import { Recording } from './editor-recordings';
import { DATA_SERVER, DATA_SERVER_HINT, EditorStore } from './editor-store.service';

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
  readonly error = signal<string | null>(null);

  generateSentenceAudio(id: number, lang: Lang) {
    return this.generate({ kind: 'sentence', id, lang });
  }

  generateTermAudio(id: number) {
    const term = this.store.termById().get(id);
    if (!term) return Promise.resolve(this.failure('Vokabel nicht gefunden.'));
    return this.generate({ kind: 'term', id, lang: term.lang });
  }

  private source({ kind, id, lang }: Recording) {
    if (kind === 'sentence') return this.store.course().bySentence.get(id)?.[lang].text;
    const term = this.store.termById().get(id);
    return term?.lang === lang ? label(term) : undefined;
  }

  // Confirmation only checks the local file and publishes its CSV flag.
  async confirm(recording: Recording) {
    if (this.busy() || this.store.audioStatus(recording) !== 'stale') return;
    this.busy.set(true);
    this.error.set(null);
    const source = this.source(recording);
    try {
      if (!(await this.store.recordings.check(recording))) {
        this.error.set('Die Aufnahme ist nicht mehr vorhanden.');
      } else if (!source?.trim() || this.source(recording) !== source) {
        this.error.set('Bitte prüfe den aktuellen Text und bestätige die Aufnahme erneut.');
      } else {
        this.store.approveRecording(recording);
        await this.autosave.flush();
      }
    } catch {
      this.error.set('Die vorhandene Aufnahme konnte nicht geprüft werden.');
    } finally {
      this.busy.set(false);
    }
  }

  // Only an explicit click may start synthesis. Retries apply to CSV writes only.
  private async generate(recording: Recording): Promise<TTSResult> {
    if (this.busy()) return { success: false, error: 'Eine Aufnahme wird bereits erstellt.' };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (!(await this.autosave.flush())) return this.failure('Änderungen noch nicht gespeichert.');
      const source = this.source(recording);
      if (!source?.trim()) return this.failure('Kein Text vorhanden.');
      const { kind, id, lang } = recording;
      const response = await fetch(DATA_SERVER + '/generate/' + kind, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kind === 'term' ? { id } : { id, lang }),
      }).catch(() => null);
      if (!response) return this.failure(DATA_SERVER_HINT);
      if (response.status === 404) {
        return this.failure(
          'Audioerzeugung nicht verfügbar. Bitte den lokalen Datenserver neu starten.',
        );
      }
      const result: TTSResult = await response.json();
      if (!response.ok || !result.success) {
        return this.failure(result.error || 'Die Aufnahme konnte nicht erzeugt werden.');
      }
      this.store.recordings.remember(recording);
      if (this.source(recording) !== source)
        return this.failure('Text inzwischen geändert. Aufnahme ist veraltet.');
      this.store.approveRecording(recording);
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

import { signal } from '@angular/core';
import { Lang, SentenceRow, TermRow } from '../../../shared/contract/contract';

export interface Recording {
  kind: 'sentence' | 'term';
  id: number;
  lang: Lang;
}

export function filename({ kind, id, lang }: Recording) {
  return (kind === 'term' ? 'term_' : '') + lang + id + '.mp3';
}

// The CSV flags control publication in the learner. A local MP3 can still
// exist after an edit, even if it has never been approved for the new text.
export class EditorRecordings {
  private readonly files = signal<ReadonlySet<string>>(new Set());
  indexed = false;

  has(recording: Recording) {
    return this.files().has(filename(recording));
  }

  remember(recording: Recording) {
    if (!this.has(recording)) this.files.update((files) => new Set(files).add(filename(recording)));
  }

  async load(dataServer: string) {
    try {
      const path = '/sounds/index.json';
      let response = await fetch(path, { cache: 'no-store' });
      // An already running Angular proxy may predate the audio index.
      if (response.status === 404) {
        response = await fetch(dataServer + path, { cache: 'no-store' });
      }
      if (!response.ok) return null;
      const names: unknown = await response.json();
      return Array.isArray(names) && names.every((name) => typeof name === 'string')
        ? new Set<string>(names)
        : null;
    } catch {
      return null;
    }
  }

  reset(files: Set<string> | null, terms: TermRow[], sentences: SentenceRow[]) {
    this.indexed = files !== null;
    const available = files ?? new Set<string>();
    // Older development servers only serve individual files. Keep the editor
    // usable there and check unapproved files on demand in the detail view.
    const approved = (name: string) => {
      if (!files) available.add(name);
      return available.has(name);
    };
    for (const term of terms) {
      if (term.has_audio)
        term.has_audio = approved(filename({ kind: 'term', id: term.id, lang: term.lang }));
    }
    for (const row of sentences) {
      if (row.has_audio_fr)
        row.has_audio_fr = approved(filename({ kind: 'sentence', id: row.id, lang: 'fr' }));
      if (row.has_audio_de)
        row.has_audio_de = approved(filename({ kind: 'sentence', id: row.id, lang: 'de' }));
    }
    this.files.set(available);
  }

  async check(recording: Recording) {
    const name = filename(recording);
    const response = await fetch('/sounds/' + name, { method: 'HEAD', cache: 'no-store' });
    if (response.status !== 404 && !response.ok) throw new Error('Aufnahme nicht erreichbar.');
    if (
      response.ok &&
      response.headers.get('Content-Type')?.startsWith('audio/') &&
      response.headers.get('Content-Length') !== '0'
    ) {
      this.remember(recording);
      return true;
    }
    if (this.has(recording))
      this.files.update((files) => {
        const next = new Set(files);
        next.delete(name);
        return next;
      });
    return false;
  }
}

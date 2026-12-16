import {
  afterRenderEffect,
  Component,
  inject,
  Injectable,
  input,
  resource,
  signal,
} from '@angular/core';
import { parseCSV } from './helpers/csv-utils';

// Keep the full attribution index out of the initial course load and share it across views.
@Injectable({ providedIn: 'root' })
class SentenceSources {
  readonly requested = signal(false);
  readonly index = resource({
    params: () => (this.requested() ? 'data/quellen.csv' : undefined),
    loader: async ({ params, abortSignal }) => {
      const response = await fetch(params, { signal: abortSignal });
      if (!response.ok) throw new Error('Quellenverzeichnis nicht verfügbar');
      const rows = parseCSV(await response.text()).filter((row) => row['Inhalt'] === 'Tatoeba');
      if (!rows.length) throw new Error('Einzelbelege fehlen');
      return new Map(rows.map((row) => [Number(row['ID im Kurs']), row]));
    },
  });
}

@Component({
  selector: 'sentence-credit',
  templateUrl: './sentence-credit.html',
  host: { class: 'block text-xs leading-relaxed text-neutral-600' },
})
export class SentenceCredit {
  readonly sentenceId = input.required<number>();
  readonly sources = inject(SentenceSources);
  private readonly expanded = signal<HTMLDetailsElement | null>(null);

  constructor() {
    // The exercise feedback scrolls independently on smaller screens.
    afterRenderEffect(() => {
      const details = this.expanded();
      if (details && !this.sources.index.isLoading()) {
        details.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  toggle(details: HTMLDetailsElement) {
    this.expanded.set(details.open ? details : null);
    if (details.open) this.sources.requested.set(true);
  }
}

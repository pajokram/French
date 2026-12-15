import { Component, inject, Injectable, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatIcon } from '@angular/material/icon';
import { CardIllustration } from '../../../../shared/card-illustration';

@Injectable({ providedIn: 'root' })
class IllustrationLibrary {
  readonly files = signal<string[]>([]);
  readonly loading = signal(false);
  readonly error = signal(false);
  readonly revision = signal(0);

  constructor() {
    void this.refresh();
  }

  async refresh() {
    if (this.loading()) return;
    this.loading.set(true);
    try {
      const response = await fetch('illustrations/index.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Bildverzeichnis nicht verfügbar');
      this.files.set(await response.json());
      this.revision.update((value) => value + 1);
      this.error.set(false);
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}

@Component({
  selector: 'illustration-picker',
  imports: [FormsModule, MatIcon, CardIllustration],
  template: `
    <div class="flex items-center gap-2">
      <label class="min-w-0 flex-1 text-xs font-semibold text-neutral-700">
        Zeichnung
        <select
          class="mt-1 block h-10 w-full rounded-xl border border-neutral-300 bg-white px-2 text-base font-normal"
          [ngModel]="file() ?? ''"
          (ngModelChange)="fileChange.emit($event || undefined)"
        >
          <option value="">Keine Zeichnung</option>
          @if (file(); as current) {
            @if (!library.files().includes(current)) {
              <option [value]="current">{{ current }}</option>
            }
          }
          @for (name of library.files(); track name) {
            <option [value]="name">{{ name }}</option>
          }
        </select>
      </label>
      <button
        type="button"
        class="grid size-10 shrink-0 place-items-center self-end rounded-xl hover:bg-neutral-100"
        title="Zeichnungen aktualisieren"
        aria-label="Zeichnungen aktualisieren"
        [disabled]="library.loading()"
        (click)="library.refresh()"
      >
        <mat-icon [class.animate-spin]="library.loading()">refresh</mat-icon>
      </button>
      <card-illustration #preview class="size-14" [file]="file()" [revision]="library.revision()" />
    </div>
    <p class="mt-1 text-xs text-neutral-600">
      SVG oder PNG in <code>public/illustrations/</code> ablegen und Liste aktualisieren.
    </p>
    @if (library.error()) {
      <p class="text-xs text-rose-700" role="alert">
        Bildliste fehlt. Bitte den lokalen Entwicklungsserver neu starten.
      </p>
    } @else if (file(); as current) {
      @if (!library.loading() && (!library.files().includes(current) || preview.failed())) {
        <p class="text-xs text-rose-700" role="alert">
          Zeichnung nicht gefunden oder nicht lesbar.
        </p>
      }
    }
  `,
})
export class IllustrationPicker {
  readonly library = inject(IllustrationLibrary);
  readonly file = input<string>();
  readonly fileChange = output<string | undefined>();
}

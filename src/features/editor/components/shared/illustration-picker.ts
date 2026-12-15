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
  templateUrl: './illustration-picker.html',
})
export class IllustrationPicker {
  readonly library = inject(IllustrationLibrary);
  readonly file = input<string>();
  readonly fileChange = output<string | undefined>();
}

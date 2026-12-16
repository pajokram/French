import { computed, effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { DATA_SERVER, DATA_SERVER_HINT, EditorStore } from './editor-store.service';

type Tables = Record<string, string>;

@Injectable()
export class EditorAutosave implements OnDestroy {
  private readonly store = inject(EditorStore);
  private readonly files = computed(() => this.store.exportCSVs());
  private readonly saved = signal<Tables | null>(null);
  private readonly unsynced = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private writing?: Promise<boolean>;
  private destroyed = false;
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly merging = signal(false);
  readonly reloadRequired = signal(false);
  readonly dirty = computed(() => {
    const saved = this.saved();
    if (!saved) return [];
    return Object.entries(this.files()).filter(([name, content]) => saved[name] !== content);
  });

  constructor() {
    effect(() => {
      const pending = this.dirty().length > 0;
      untracked(() => {
        if (this.writing) return;
        clearTimeout(this.timer);
        if (pending) this.schedule(500);
        else if (!this.reloadRequired()) this.error.set(null);
      });
    });
  }

  async load() {
    this.saved.set(null);
    await this.store.loadAll();
    this.saved.set(this.files());
    this.unsynced.clear();
    for (const name of Object.keys(this.files())) this.unsynced.add(name);
    this.reloadRequired.set(false);
    this.error.set(null);
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.writing) return this.writing;
    if (!this.dirty().length) return Promise.resolve(!!this.saved());
    this.saving.set(true);
    this.error.set(null);
    this.writing = this.writeChanges().finally(() => {
      this.writing = undefined;
      this.saving.set(false);
      if (!this.destroyed && this.dirty().length) this.schedule(this.error() ? 5000 : 500);
    });
    return this.writing;
  }

  // Acknowledge only the exact snapshot sent. Re-read after each response so a
  // second edit (even an undo during a request) is never lost or sent out of order.
  private async writeChanges(): Promise<boolean> {
    while (this.dirty().length) {
      const [filename, content] = this.dirty()[0];
      // On the first save after loading, the server needs the exact version
      // this tab opened. Later saves use the previous successful submission.
      const baseline = this.unsynced.has(filename) ? this.saved()?.[filename] : undefined;
      try {
        const response = await fetch(DATA_SERVER + '/save/csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename, content, baseline }),
        });
        if (!response.ok || !(await response.json()).success) throw new Error(filename);
        this.unsynced.delete(filename);
        this.saved.update((files) => ({ ...files, [filename]: content }));
      } catch (error) {
        const hint =
          error instanceof TypeError ? DATA_SERVER_HINT : 'Prüfe den lokalen Datenserver.';
        this.error.set(`${filename} nicht gespeichert. Neuer Versuch in 5 Sekunden. ${hint}`);
        return false;
      }
    }
    return true;
  }

  async merge(ids: number[]) {
    this.merging.set(true);
    try {
      if (!(await this.flush())) return false;
      const response = await fetch(DATA_SERVER + '/merge/terms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ term_ids: ids }),
      });
      if (!response.ok) throw new Error(await response.text());
      const result = await response.json();
      this.reloadRequired.set(true);
      await this.load();
      this.store.selectedTerm.set(Number(result.target_id));
      return true;
    } catch (error) {
      this.error.set(
        this.reloadRequired()
          ? 'Bitte lade den Editor neu, um die zusammengeführten Daten zu sehen.'
          : 'Zusammenführen fehlgeschlagen. ' + String(error),
      );
      return false;
    } finally {
      this.merging.set(false);
    }
  }

  ngOnDestroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
  }
}

import { Component, HostListener, ViewChild, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIcon } from '@angular/material/icon';
import { ViewEditorSentencesComponent } from './view-editor-sentences/view-editor-sentences.component';
import { ViewEditorTermsComponent } from './view-editor-terms/view-editor-terms.component';
import { EditorStore } from '../services/editor-store.service';
import { EditorAutosave } from '../services/editor-autosave';
import { CourseLoader } from '../../../shared/course-loader';
import { EnterMotion } from '../../../shared/motion';
import { TTSService } from '../services/tts.service';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

@Component({
  standalone: true,
  selector: 'app-bilingual-sentence-editor',
  providers: [EditorStore, EditorAutosave, TTSService],
  imports: [
    CourseLoader,
    EnterMotion,
    NgClass,
    FormsModule,
    MatIcon,
    ViewEditorTermsComponent,
    ViewEditorSentencesComponent,
  ],
  templateUrl: './editor.component.html',
  host: { class: 'w-full h-full flex items-center justify-center' },
})
export class EditorComponent {
  readonly store = inject(EditorStore);
  readonly autosave = inject(EditorAutosave);
  readonly tts = inject(TTSService);

  state = signal<LoadState>('idle');
  error = signal<string | null>(null);

  viewMode = signal<'sentences' | 'terms' | 'lessons'>('terms');

  setViewMode(mode: 'sentences' | 'terms' | 'lessons') {
    this.viewMode.set(mode);
  }

  openSentence(id: number) {
    if (id) {
      this.store.selectedSentence.set(id);
    } else {
      const term = this.store.termById().get(this.store.selectedTerm() ?? -1);
      const example = term && this.store.course().examples.get(term.id)?.[0];
      const unit = term?.unitId ?? example?.row.unitId ?? this.store.units()[0]?.id;
      if (unit) this.store.createSentence(unit, term);
    }
    this.viewMode.set('sentences');
  }

  editLesson(id: number, name: string) {
    if (name.trim())
      this.store.units.update((rows) =>
        rows.map((u) => (u.id === id ? { ...u, name: name.trim() } : u)),
      );
  }

  addLesson(group_id: number, name: string) {
    if (!name.trim() || !group_id) return;
    const id = Math.max(0, ...this.store.units().map((u) => u.id)) + 1;
    this.store.units.update((rows) => [...rows, { id, group_id, name: name.trim() }]);
  }

  constructor() {
    this.load();
  }

  async load() {
    if (this.state() === 'loading') {
      return;
    }
    this.state.set('loading');
    this.error.set(null);

    try {
      await this.autosave.load();
      this.state.set('ready');

      const term = Number(new URLSearchParams(location.search).get('term'));
      if (this.store.termById().has(term)) this.store.selectedTerm.set(term);
    } catch (error: any) {
      this.state.set('error');
      this.error.set(String(error?.message ?? error));
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange() {
    if (document.hidden) void this.autosave.flush();
  }

  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent) {
    if (
      this.autosave.dirty().length ||
      this.autosave.saving() ||
      this.autosave.merging() ||
      this.tts.busy()
    ) {
      void this.autosave.flush();
      event.preventDefault();
      event.returnValue = true;
    }
  }

  async leave(event: MouseEvent) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (this.tts.busy() || this.autosave.merging()) return;
    if (this.state() !== 'ready' || (await this.autosave.flush())) location.assign('./');
  }

  @ViewChild('termsComp') termsComponentRef!: ViewEditorTermsComponent;

  get selectedTermIds() {
    return this.termsComponentRef?.selectedTermIds() ?? new Set();
  }
  get canMergeTerms() {
    return this.selectedTermIds.size > 1;
  }
  mergeSelectedTerms() {
    this.termsComponentRef?.mergeSelectedTerms();
  }

  protected readonly Number = Number;
}

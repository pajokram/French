import { IllustrationPicker } from '../shared/illustration-picker';
import { GapPreview } from '../gap-preview';
import { Component, inject, computed, signal, output } from '@angular/core';
import { EditorStore } from '../../services/editor-store.service';
import { categoryLabels, termCategories } from '../../../../shared/contract/contract';
import { CategoryFilter } from '../shared/category-filter';
import { openTasks } from '../editor-tasks';
import { FormsModule } from '@angular/forms';
import { SentenceSideEditorComponent } from './sentence-side-editor/sentence-side-editor.component';
import { SentencePairsTableComponent } from './sentences-table/sentences-table.component';
import { TermEditorComponent } from '../shared/term-editor/term-editor.component';

@Component({
  selector: 'app-sentences-view',
  templateUrl: './view-editor-sentences.component.html',
  imports: [
    CategoryFilter,
    GapPreview,
    TermEditorComponent,
    IllustrationPicker,
    SentencePairsTableComponent,
    FormsModule,
    SentenceSideEditorComponent,
  ],
})
export class ViewEditorSentencesComponent {
  readonly store = inject(EditorStore);

  selectedSentenceId = this.store.selectedSentence;
  selectedTermId = this.store.selectedTerm;
  openTerm = output<void>();
  quality = signal<string>(openTasks);
  query = signal('');
  topic = signal('');
  readonly wordClass = signal('');
  readonly wordClasses = termCategories;
  readonly categoryLabels = categoryLabels;

  sentences = this.store.sentences;

  readonly filteredSentences = computed(() => {
    const topic = this.topic();
    const wordClass = this.wordClass();
    const references = this.store.categories.references();
    if (!topic && !wordClass && !references) return this.sentences();
    const course = this.store.course();
    const matches = new Set<number>();
    for (const [id, examples] of course.examples) {
      if (references && !references.has(id)) continue;
      if (topic && !course.topics.get(id)?.includes(topic)) continue;
      if (wordClass && course.byId.get(id)?.category !== wordClass) continue;
      examples.forEach((ex) => matches.add(ex.row.id));
    }
    return this.sentences().filter((s) => matches.has(s.id));
  });

  selectedSentence = computed(() => {
    const sentenceId = this.selectedSentenceId();
    if (sentenceId == null) {
      return null;
    }
    return this.sentences().find((sentence) => sentence.id === sentenceId) ?? null;
  });

  createSentence() {
    this.quality.set(openTasks);
    this.topic.set('');
    this.wordClass.set('');
    this.store.createSentence();
  }

  selectSentence(id: number) {
    this.selectedSentenceId.set(id);
  }

  onEditTerm(termId: number) {
    this.selectedTermId.set(termId);
  }

  clearSelectedTerm() {
    this.selectedTermId.set(null);
  }
}

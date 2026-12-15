import { IllustrationPicker } from '../shared/illustration-picker';
import { GapPreview } from '../gap-preview';
import { Component, inject, computed, signal, output } from '@angular/core';
import { EditorStore } from '../../services/editor-store.service';
import { SentenceRow } from '../../../../shared/contract/contract';
import { FormsModule } from '@angular/forms';
import { SentenceSideEditorComponent } from './sentence-side-editor/sentence-side-editor.component';
import { SentencePairsTableComponent } from './sentences-table/sentences-table.component';
import { TermEditorComponent } from '../shared/term-editor/term-editor.component';

@Component({
  selector: 'app-sentences-view',
  templateUrl: './view-editor-sentences.component.html',
  imports: [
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
  quality = signal('');
  topic = signal('');

  sentences = this.store.sentences;

  filteredSentences = computed((): SentenceRow[] => {
    const course = this.store.course();
    const topic = this.topic();
    const matches = new Set<number>();
    if (topic) {
      for (const [id, examples] of course.examples) {
        if (course.topics.get(id)?.includes(topic))
          examples.forEach((ex) => matches.add(ex.row.id));
      }
    }
    return this.sentences()
      .filter((s) => {
        if (topic && !matches.has(s.id)) return false;
        switch (this.quality()) {
          case 'invalid':
            return course.invalid.has(s.id);
          case 'unresolved':
            return course.unresolved.has(s.id) || !s.fr.includes('|#') || !s.de.includes('|#');
          case 'audio':
            return !s.has_audio_fr || !s.has_audio_de;
          default:
            return true;
        }
      })
      .sort((a, b) => b.id - a.id);
  });

  selectedSentence = computed(() => {
    const sentenceId = this.selectedSentenceId();
    if (sentenceId == null) {
      return null;
    }
    return this.sentences().find((sentence) => sentence.id === sentenceId) ?? null;
  });

  createSentence() {
    this.quality.set('');
    this.topic.set('');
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

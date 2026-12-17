import { Component, inject, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { collections, stages } from '../../../../shared/learning-categories';
import { levels } from '../../../../shared/levels';
import { EditorStore } from '../../services/editor-store.service';

@Component({
  selector: 'editor-category-filter',
  imports: [FormsModule],
  templateUrl: './category-filter.html',
  host: { class: 'block min-w-0' },
})
export class CategoryFilter {
  readonly filter = inject(EditorStore).categories;
  readonly stages = stages;
  readonly collections = collections;
  readonly levels = levels;
  readonly changed = output<void>();
}

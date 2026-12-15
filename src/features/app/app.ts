import { Component, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { CourseLoader } from '../../shared/course-loader';
import { EnterMotion, SelectionMotion } from '../../shared/motion';
import { Tab, Trainer } from './services/trainer';
import { PracticeComponent } from './practice';
import { VocabularyComponent } from './vocabulary';
import { ProgressComponent } from './progress';
import { WordDialog } from './word-dialog';

@Component({
  selector: 'app',
  imports: [
    MatIcon,
    CourseLoader,
    EnterMotion,
    SelectionMotion,
    PracticeComponent,
    VocabularyComponent,
    ProgressComponent,
    WordDialog,
  ],
  providers: [Trainer],
  templateUrl: './app.html',
  host: { class: 'flex h-full w-full flex-col overflow-hidden bg-white text-neutral-950' },
})
export class AppComponent {
  readonly trainer = inject(Trainer);
  readonly tabs: { name: Tab; icon: string }[] = [
    { name: 'Suche', icon: 'search' },
    { name: 'Üben', icon: 'school' },
    { name: 'Meine Vokabeln', icon: 'book' },
    { name: 'Fortschritt', icon: 'trending_up' },
  ];

  constructor() {
    void this.trainer.load();
  }
}

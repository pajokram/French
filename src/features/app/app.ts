import { Component, inject } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { CourseLoader } from '../../shared/course-loader';
import { EnterMotion, SelectionMotion } from '../../shared/motion';
import { Tab, Trainer } from './services/trainer';
import { Discovery } from './services/discovery';
import { DiscoverComponent } from './discover';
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
    DiscoverComponent,
    VocabularyComponent,
    ProgressComponent,
    WordDialog,
  ],
  providers: [Trainer, Discovery],
  templateUrl: './app.html',
  host: { class: 'flex h-full w-full flex-col overflow-hidden bg-white text-neutral-950' },
})
export class AppComponent {
  readonly trainer = inject(Trainer);
  readonly discovery = inject(Discovery);
  readonly tabs: { name: Tab; icon: string }[] = [
    { name: 'Üben', icon: 'school' },
    { name: 'Vokabeln', icon: 'book' },
    { name: 'Entdecken', icon: 'explore' },
    { name: 'Fortschritt', icon: 'trending_up' },
  ];

  constructor() {
    void this.trainer.load();
  }
}

import { Component, computed, inject } from '@angular/core';
import { ActivityChartComponent } from './activity-chart';
import { Trainer } from './services/trainer';

@Component({
  selector: 'app-progress',
  imports: [ActivityChartComponent],
  templateUrl: './progress.html',
  host: {
    class:
      'my-auto flex min-h-0 flex-col gap-4 overflow-y-auto sm:gap-5 [@media(max-height:700px)]:gap-2',
  },
})
export class ProgressComponent {
  readonly trainer = inject(Trainer);
  readonly learning = this.trainer.learning;
  readonly dueCount = computed(
    () => new Set(this.trainer.reviews().map((gap) => gap.term.id)).size,
  );
  readonly totals = computed(() => {
    const terms = this.trainer.course().byId;
    let studied = 0;
    let correct = 0;
    let attempts = 0;
    for (const [id, card] of Object.entries(this.learning.history())) {
      if (!terms.has(Number(id))) continue;
      studied++;
      correct += card.correct;
      attempts += card.attempts;
    }
    return { studied, accuracy: attempts ? Math.round((100 * correct) / attempts) : 0 };
  });
}

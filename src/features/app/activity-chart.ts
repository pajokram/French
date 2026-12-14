import { Component, computed, input, signal } from '@angular/core';
import { EnterMotion, SelectionMotion } from '../../shared/motion';
import { Activity, activityChart, Period } from './services/activity';

@Component({
  selector: 'app-activity-chart',
  imports: [EnterMotion, SelectionMotion],
  templateUrl: './activity-chart.html',
  host: {
    class:
      'block shrink-0 rounded-2xl border border-neutral-300 bg-white p-4 sm:p-6 [@media(max-height:700px)]:p-3',
  },
})
export class ActivityChartComponent {
  activity = input.required<Activity>();
  now = input.required<number>();
  periods: { id: Period; label: string }[] = [
    { id: 'days', label: '7 Tage' },
    { id: 'weeks', label: '8 Wochen' },
    { id: 'months', label: '12 Monate' },
  ];
  period = signal<Period>('days');
  chart = computed(() => activityChart(this.activity(), this.period(), this.now()));
  selection = signal<number | null>(null);
  selected = computed(() => {
    const bars = this.chart().bars;
    const index = this.selection();
    return index === null ? bars.at(-1)! : bars[index];
  });

  changePeriod(period: Period) {
    this.selection.set(null);
    this.period.set(period);
  }
}

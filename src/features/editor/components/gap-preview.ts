import {Component,computed,inject,input,signal} from '@angular/core';
import {GapCard} from '../../../shared/gap-card';
import {EditorStore} from '../services/editor-store.service';

@Component({
  selector:'gap-preview',
  imports:[GapCard],
  template:`
    @for (g of gaps(); track g.key) {
      <div class="my-2 rounded-xl border border-slate-200 p-3 text-sm">
        <div class="flex flex-wrap justify-between gap-2">
          <label><input type="checkbox" [checked]="!g.disabled" (change)="store.toggleGap(g.key)">
            {{ g.term.lang.toUpperCase() }} · {{ g.answer }} üben</label>
          <button class="text-blue-700" (click)="show.set(show() === g.key ? '' : g.key)">
            {{ show() === g.key ? 'Schließen' : 'Testen' }}</button>
        </div>
        <p class="my-2 text-slate-600">{{ g.before }}<b>___</b>{{ g.after }}</p>
        @if (show() === g.key) {<gap-card [gap]="g" [preview]="true"/>}
      </div>
    } @empty {
      <p class="text-xs text-slate-500">Keine eindeutige Einzelwortlücke. Verknüpfungen und Übersetzung prüfen.</p>
    }
  `
})
export class GapPreview {
  store = inject(EditorStore);
  sentence = input.required<number>();
  term = input<number|null>(null);
  show = signal('');
  gaps = computed(() => this.store.course().gaps.filter(g => g.example.row.id === this.sentence() &&
    (!this.term() || this.term() === g.term.id)));
}

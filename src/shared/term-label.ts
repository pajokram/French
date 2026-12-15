import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TermRow } from './contract/contract';
import { articlePrefix } from './course';
import { parseTermDisplayMarkup } from './helpers/term-display-markup';

@Component({
  selector: 'term-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.lang]': 'term().lang' },
  template: `
    @for (part of parts(); track $index) {
      @if (part.kind === 'hint') {
        <span class="text-[0.88em] font-normal text-neutral-500">{{ part.text }}</span>
      } @else {
        <ng-container>{{ part.text }}</ng-container>
      }
    }
  `,
})
export class TermLabel {
  readonly term = input.required<TermRow>();
  readonly parts = computed(() => {
    const term = this.term();
    const parts = parseTermDisplayMarkup(term.term_text.trim());
    const article = articlePrefix(term);
    return article ? [{ kind: 'hint', text: article }, ...parts] : parts;
  });
}

@Component({
  selector: 'term-translations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TermLabel],
  template: `
    @for (term of terms(); track term.id) {
      @if (!$first) {
        <span> · </span>
      }
      <term-label [term]="term" />
    }
  `,
})
export class TermTranslations {
  readonly terms = input<readonly TermRow[]>();
}

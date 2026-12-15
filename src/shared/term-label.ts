import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TermRow } from './contract/contract';
import { articlePrefix } from './course';
import { parseTermDisplayMarkup } from './helpers/term-display-markup';

@Component({
  selector: 'term-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.lang]': 'term().lang' },
  templateUrl: './term-label.html',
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

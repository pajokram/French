import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TermRow } from './contract/contract';
import { TermLabel } from './term-label';
@Component({
  selector: 'term-translations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TermLabel],
  templateUrl: './term-translations.html',
})
export class TermTranslations {
  readonly terms = input<readonly TermRow[]>();
}

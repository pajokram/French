import { Component, inject, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TermRow } from '../../shared/contract/contract';
import { label } from '../../shared/course';
import { Trainer } from './services/trainer';
@Component({
  selector: 'add-word',
  imports: [MatIcon],
  host: { class: 'inline-flex shrink-0' },
  templateUrl: './add-word.html',
})
export class AddWord {
  readonly trainer = inject(Trainer);
  readonly term = input.required<TermRow>();
  readonly label = label;
}

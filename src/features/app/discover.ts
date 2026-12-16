import { Component, computed, inject, output, signal } from '@angular/core';
import { WordMap } from './word-map';
import { NetworkNode } from './services/network-layout';
import { MatIcon } from '@angular/material/icon';
import { label } from '../../shared/course';
import { RecordingButton } from '../../shared/recording-button';
import { TermLabel } from '../../shared/term-label';
import { TermTranslations } from '../../shared/term-translations';
import { termRecording } from '../../shared/voice';
import { AddWord } from './add-word';
import { Trainer } from './services/trainer';
import { Discovery } from './services/discovery';

@Component({
  selector: 'app-discover',
  imports: [MatIcon, WordMap, TermLabel, TermTranslations, AddWord, RecordingButton],
  templateUrl: './discover.html',
  host: { class: 'flex flex-1 min-h-0 flex-col mx-auto w-full my-auto gap-2 py-1' },
})
export class DiscoverComponent {
  readonly depths = [2, 3] as const;
  readonly trainer = inject(Trainer);
  readonly explore = inject(Discovery);
  readonly openWord = output<number>();
  readonly label = label;
  readonly termRecording = termRecording;
  readonly hover = signal<NetworkNode | null>(null);
  readonly hint = computed(() => {
    const node = this.hover();
    if (!node || !node.depth) {
      const current = this.explore.current();
      const back = current?.path?.get(current.id);
      return back
        ? back.reason + ' · ' + label(back.term)
        : 'Punkt auswählen oder das Netz verschieben';
    }
    const translation = this.trainer.course().translations.get(node.term.id)?.[0];
    const pair = translation ? label(node.term) + ' · ' + label(translation) : label(node.term);
    return pair + ' · ' + node.reason + ' · ' + label(node.parent);
  });
  readonly topics = computed(() =>
    this.trainer.course().topicNames.filter((name) => this.explore.network().topics.has(name)),
  );
  readonly categories = computed(() => [...this.explore.network().categories.keys()].sort());
  constructor() {
    void this.explore.load();
  }

  choose(node: NetworkNode) {
    if (node.depth === 0) this.openWord.emit(node.term.id);
    else this.explore.follow(node);
  }
}

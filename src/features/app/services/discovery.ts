import { computed, inject, Injectable, signal } from '@angular/core';
import { TermRow } from '../../../shared/contract/contract';
import { neighborhood, NetworkNode, pathBack } from './network-layout';
import { Trainer } from './trainer';
import { Associations, loadAssociations, Neighbor, WordNetwork } from './word-network';

interface Visit {
  id: number;
  filter: string;
  path?: ReadonlyMap<number, Neighbor>;
}

@Injectable()
export class Discovery {
  private readonly trainer = inject(Trainer);
  private readonly associations = signal<Associations | null>(null);
  private readonly history = signal<Visit[]>([]);
  readonly failed = signal(false);
  readonly loading = signal(false);
  readonly network = computed(
    () => new WordNetwork(this.trainer.course(), this.associations() ?? new Map()),
  );
  readonly current = computed(() => this.history().at(-1));
  readonly center = computed(
    () => this.network().french(this.current()?.id ?? -1) ?? this.network().start(),
  );
  readonly filter = computed(() => this.current()?.filter ?? '');
  readonly canGoBack = computed(() => this.history().length > 1);
  readonly depth = signal<2 | 3>(3);
  readonly graph = computed(() => {
    const center = this.center();
    if (!center || this.loading()) return null;
    const network = this.network();
    const filter = this.filter();
    return neighborhood(
      center,
      this.depth(),
      (term) => network.neighbors(term, filter),
      this.current()?.path,
    );
  });

  async load() {
    if (this.loading() || this.associations()) return;
    this.loading.set(true);
    this.failed.set(false);
    try {
      this.associations.set(await loadAssociations());
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  open(id: number) {
    const term = this.network().french(id);
    if (!term) return;
    this.visit(term, '');
    this.trainer.navigate('Entdecken');
  }

  private visit(term: TermRow, filter: string, path?: ReadonlyMap<number, Neighbor>) {
    this.trainer.voice.stop();
    const previous = this.center();
    const visits = this.history().slice(-49);
    if (!visits.length && previous && this.trainer.tab() === 'Entdecken') {
      visits.push({ id: previous.id, filter: '' });
    }
    if (previous?.id === term.id && filter === this.filter() && visits.length) return;
    this.history.set([...visits, { id: term.id, filter, path }]);
  }

  follow(node: NetworkNode) {
    const graph = this.graph();
    if (graph) this.visit(node.term, this.filter(), pathBack(graph, node));
  }

  back() {
    if (!this.canGoBack()) return;
    this.trainer.voice.stop();
    this.history.update((visits) => visits.slice(0, -1));
  }

  chooseFilter(filter: string) {
    const center = this.center();
    if (center && (!filter || this.network().group(filter)?.includes(center))) {
      this.visit(center, filter);
    } else {
      this.shuffle(filter);
    }
  }

  shuffle(filter = this.filter()) {
    const pool = this.network().group(filter) ?? this.network().terms;
    const saved = this.trainer.vocabulary().included;
    const current = this.center();
    const fresh = pool.filter((t) => t !== current && !saved.has(t.id));
    const choices = fresh.length ? fresh : pool.filter((t) => t !== current);
    const pick = choices[Math.floor(Math.random() * choices.length)] ?? pool[0];
    if (pick) this.visit(pick, filter);
  }
}

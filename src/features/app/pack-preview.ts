import {
  afterRenderEffect,
  Component,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { gsap } from 'gsap';
import { Gap } from '../../shared/course';
import { reducedMotion } from '../../shared/motion';
import { TermLabel } from '../../shared/term-label';

@Component({
  selector: 'pack-preview',
  imports: [MatIcon, TermLabel],
  templateUrl: './pack-preview.html',
  host: {
    class: 'flex min-h-0 flex-1 flex-col gap-4 [@media(max-height:740px)]:gap-2',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
})
export class PackPreview {
  readonly words = input.required<Gap[]>();
  readonly active = input.required<boolean>();
  readonly start = output<void>();
  readonly visible = signal(!document.hidden);
  readonly reduced = reducedMotion();
  readonly paused = linkedSignal({ source: this.words, computation: () => this.reduced });
  private readonly rows = viewChildren<ElementRef<HTMLElement>>('row');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly progress = viewChild.required<ElementRef<HTMLElement>>('progress');
  private timeline?: gsap.core.Timeline;

  constructor() {
    afterRenderEffect((onCleanup) => {
      const words = this.words();
      const list = this.list().nativeElement;
      list.scrollTop = 0;
      if (this.reduced) return;
      const duration = Math.max(3, words.length * 0.8);
      const overflow = list.scrollHeight - list.clientHeight;
      const timeline = gsap.timeline({ paused: true, onComplete: () => this.start.emit() });
      this.timeline = timeline;
      timeline.from(
        this.rows().map((row) => row.nativeElement),
        {
          x: -6,
          opacity: 0,
          ease: 'power2.out',
          duration: 0.32,
          stagger: 0.09,
        },
      );
      timeline.from(this.progress().nativeElement, { scaleX: 0, ease: 'none', duration }, 0);
      if (overflow > 0) {
        timeline.to(list, { scrollTop: overflow, duration: duration - 2, ease: 'sine.inOut' }, 1);
      }
      onCleanup(() => timeline.revert());
    });

    afterRenderEffect(() => {
      // A replacement pack gets its own timeline even if playback was already active.
      this.words();
      const playing = this.active() && this.visible() && !this.paused();
      this.timeline?.paused(!playing);
    });
  }

  onVisibilityChange() {
    this.visible.set(!document.hidden);
  }

  pause() {
    this.paused.set(true);
    // Keep every word legible even when paused during the staggered entrance.
    if (this.timeline && this.timeline.time() < 1) this.timeline.time(1);
  }
}

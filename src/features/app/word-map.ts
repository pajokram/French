import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { gsap } from 'gsap';
import { reducedMotion } from '../../shared/motion';
import { layout, NetworkGraph, NetworkNode, Point, Positions } from './services/network-layout';
import { Camera, overview, panBy, project, projectGraph, zoomAt } from './services/network-view';

@Component({
  selector: 'word-map',
  imports: [MatIcon],
  templateUrl: './word-map.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative block min-h-0 flex-1 overflow-hidden' },
})
export class WordMap {
  readonly graph = input.required<NetworkGraph>();
  readonly saved = input.required<ReadonlySet<number>>();
  readonly choose = output<NetworkNode>();
  readonly preview = output<NetworkNode | null>();
  readonly active = signal<number | null>(null);
  readonly dragging = signal(false);
  readonly camera = signal<Camera>({ x: 0, y: 0, scale: 1 });
  private readonly world = signal<Positions>(new Map());
  // Leave the force simulation independent of orientation and screen size.
  private readonly positions = computed(() => {
    const { width, height } = this.size();
    const stretch = (ratio: number) => Math.max(1, Math.min(1.6, ratio));
    const sx = stretch(width / Math.max(1, height)),
      sy = stretch(height / Math.max(1, width));
    return new Map([...this.world()].map(([id, p]) => [id, { x: p.x * sx, y: p.y * sy }]));
  });
  private readonly size = signal({ width: 0, height: 0 });
  private readonly surface = viewChild.required<ElementRef<HTMLElement>>('surface');
  private readonly pointers = new Map<number, Point>();
  private origin?: Point;
  private ignoreClick = false;
  private movement?: gsap.core.Tween;
  private adjusted = false;
  private rootId?: number;
  readonly view = computed(() => {
    const pos = this.positions();
    const graph = this.graph();
    if (!pos.size || graph.nodes.some((n) => !pos.has(n.term.id))) return null;
    const camera = this.camera();
    const size = this.size();
    const { points, edges } = projectGraph(graph, pos, camera, size, this.active());
    return {
      // The graph starts at the center. SVG paints the last node on top.
      points: points.reverse(),
      edges,
      pitch: 32 * camera.scale,
      origin: project({ x: 0, y: 0 }, camera, size),
    };
  });

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      const graph = this.graph();
      untracked(() => this.updateGraph(graph));
    });
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        const initial = !this.size().width;
        this.size.set({ width, height });
        if (initial || !this.adjusted) this.reset(false);
      });
      observer.observe(this.surface().nativeElement);
      destroy.onDestroy(() => observer.disconnect());
    });
    destroy.onDestroy(() => this.movement?.kill());
  }

  private updateGraph(graph: NetworkGraph) {
    this.hover(null);
    const id = graph.nodes[0].term.id;
    const previous = this.world();
    const inView = previous.has(id);
    const sameCenter = id === this.rootId;
    this.rootId = id;
    this.world.set(layout(graph, inView ? previous : undefined));
    if (!inView || (sameCenter && !this.adjusted)) {
      this.reset(inView);
    } else if (!sameCenter) {
      this.moveTo({ ...this.positions().get(id)!, scale: this.camera().scale });
    }
  }

  private moveTo(destination: Camera, animated = true) {
    this.movement?.kill();
    if (!animated || reducedMotion()) {
      this.camera.set(destination);
      return;
    }
    const position = { ...this.camera() };
    this.movement = gsap.to(position, {
      ...destination,
      duration: 0.36,
      ease: 'power2.out',
      onUpdate: () => this.camera.set({ x: position.x, y: position.y, scale: position.scale }),
    });
  }

  reset(animated = true) {
    const positions = this.positions();
    const center = positions.get(this.graph().nodes[0].term.id);
    if (!center || !this.size().width) return;
    this.adjusted = false;
    const target = overview(positions, center, this.size());
    this.moveTo(target, animated);
  }

  zoom(factor: number, anchor: Point = { x: 0, y: 0 }) {
    this.adjusted = true;
    this.moveTo(zoomAt(this.camera(), factor, anchor), false);
  }

  private relative(point: Point) {
    const rect = this.surface().nativeElement.getBoundingClientRect();
    return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
  }

  wheel(event: WheelEvent) {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.size().height : 1;
    const speed = event.ctrlKey ? 0.01 : 0.0016;
    this.zoom(
      Math.exp(-event.deltaY * unit * speed),
      this.relative({ x: event.clientX, y: event.clientY }),
    );
  }

  hover(node: NetworkNode | null) {
    if (node && this.dragging()) return;
    if ((node?.term.id ?? null) === this.active()) return;
    this.active.set(node?.term.id ?? null);
    this.preview.emit(node);
  }

  pointerDown(event: PointerEvent) {
    if (event.button !== 0 || this.pointers.size >= 2) return;
    this.movement?.kill();
    const p = { x: event.clientX, y: event.clientY };
    if (!this.pointers.size) {
      this.origin = p;
      this.ignoreClick = false;
    } else {
      this.dragging.set(true);
      this.hover(null);
    }
    this.pointers.set(event.pointerId, p);
    // Both the label and the button belong to the same draggable point.
    const target =
      (event.target as Element).closest('button, [data-depth]') ?? this.surface().nativeElement;
    if (event.isTrusted) target.setPointerCapture(event.pointerId);
  }

  pointerMove(event: PointerEvent) {
    const old = this.pointers.get(event.pointerId);
    if (!old || !this.origin) return;
    const next = { x: event.clientX, y: event.clientY };
    if (!this.dragging() && Math.hypot(next.x - this.origin.x, next.y - this.origin.y) < 5) return;
    this.dragging.set(true);
    this.hover(null);
    this.adjusted = true;
    const other = [...this.pointers.values()].find((p) => p !== old);
    this.pointers.set(event.pointerId, next);
    const dx = next.x - old.x,
      dy = next.y - old.y;
    if (!other) {
      this.camera.update((camera) => panBy(camera, dx, dy));
      return;
    }
    const distance = (p: Point) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
    const midpoint = this.relative({ x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 });
    const zoomed = zoomAt(this.camera(), distance(next) / distance(old), midpoint);
    this.camera.set(panBy(zoomed, dx / 2, dy / 2));
  }

  pointerUp(event: PointerEvent) {
    if (!this.pointers.delete(event.pointerId)) return;
    this.ignoreClick = this.dragging() || event.type === 'pointercancel';
    if (this.pointers.size) return;
    this.dragging.set(false);
    this.origin = undefined;
  }

  focus(event: FocusEvent, node: NetworkNode) {
    this.hover(node);
    if (this.pointers.size || !(event.target as Element).matches(':focus-visible')) return;
    const point = this.positions().get(node.term.id);
    if (!point) return;
    const { x, y } = project(point, this.camera(), this.size());
    const { width, height } = this.size();
    if (x < 15 || x > width - 15 || y < 15 || y > height - 15) {
      this.moveTo({ ...point, scale: this.camera().scale });
    }
  }

  select(event: MouseEvent, node: NetworkNode) {
    if (event.detail && this.ignoreClick) return;
    this.choose.emit(node);
  }

  keydown(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [70, 0],
      ArrowRight: [-70, 0],
      ArrowUp: [0, 70],
      ArrowDown: [0, -70],
    };
    const delta = moves[event.key];
    if (delta) {
      this.adjusted = true;
      this.moveTo(panBy(this.camera(), ...delta), false);
    } else if (event.key === 'Home') this.reset();
    else if (event.key === '+' || event.key === '=') this.zoom(1.25);
    else if (event.key === '-') this.zoom(0.8);
    else return;
    event.preventDefault();
  }
}

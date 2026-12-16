import { TermRow } from '../../../shared/contract/contract';
import { layout, neighborhood, pathBack } from './network-layout';
import { overview, panBy, project, projectGraph, zoomAt } from './network-view';

describe('Bewegliches Wortnetz', () => {
  const word = (id: number): TermRow => ({
    id,
    lang: 'fr',
    term_text: 'mot ' + id,
    has_audio: false,
  });
  const links: Record<number, number[]> = {
    1: [2, 3, 2, 1],
    2: [1, 3, 4],
    3: [4, 2],
    4: [5],
    5: [6],
  };
  const neighbors = (term: TermRow) =>
    (links[term.id] ?? []).map((id) => ({ term: word(id), reason: 'Thema' }));

  it('findet die kürzeste Verbindung und begrenzt das Netz auf zwei oder drei Schritte', () => {
    const two = neighborhood(word(1), 2, neighbors);
    const three = neighborhood(word(1), 3, neighbors);
    expect(two.nodes.map((n) => n.term.id)).toEqual([1, 2, 3, 4]);
    expect(three.nodes.map((n) => n.depth)).toEqual([0, 1, 1, 2, 3]);
    expect(three.nodes[4].parent.id).toBe(4);
    expect(three.edges.map((e) => [e.from, e.to])).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
      [1, 3],
      [2, 3],
      [3, 4],
    ]);
  });

  it('erhält den Rückweg auch bei einseitigen Zuordnungen über drei Schritte', () => {
    const graph = neighborhood(word(1), 3, neighbors);
    const path = pathBack(graph, graph.nodes[4]);
    const next = neighborhood(word(5), 3, neighbors, path);
    expect(next.nodes.filter((n) => n.term.id !== 6).map((n) => n.term.id)).toEqual([
      5, 4, 2, 1, 3,
    ]);
    expect(next.nodes.find((n) => n.term.id === 1)?.depth).toBe(3);
  });

  it('behält beim Weitergehen den Ort des neu gewählten Worts bei', () => {
    const graph = neighborhood(word(1), 3, neighbors);
    const points = layout(graph);
    const next = layout(neighborhood(word(2), 3, neighbors), points);
    expect(next.get(2)).toEqual(points.get(2));
    expect(next.get(1)).toBeDefined();
    expect(points).toEqual(layout(graph));
  });

  it('begrenzt auch stark vernetzte Bereiche und platziert alle Punkte im sichtbaren Ausschnitt', () => {
    const graph = neighborhood(word(1), 3, (term) =>
      Array.from({ length: 50 }, (_, i) => ({ term: word(term.id * 100 + i), reason: 'Thema' })),
    );
    expect(graph.nodes.length).toBeLessThan(120);
    const size = { width: 320, height: 350 };
    const positions = layout(graph);
    const camera = overview(positions, positions.get(1)!, size);
    const scene = projectGraph(graph, positions, camera, size, null);
    expect(
      scene.points.every((p) => p.x > 0 && p.x < size.width && p.y > 0 && p.y < size.height),
    ).toBeTrue();
    expect(scene.points[0].caption).toBeTrue();
    expect(scene.points.some((p) => !p.caption)).toBeTrue();
  });

  it('zoomt auf den Mauszeiger und verschiebt in Bildschirmpixeln', () => {
    const size = { width: 700, height: 440 };
    const camera = { x: 87, y: 62, scale: 0.66 };
    const point = { x: 209, y: 38 };
    const before = project(point, camera, size);
    const zoomed = zoomAt(camera, 2, {
      x: before.x - size.width / 2,
      y: before.y - size.height / 2,
    });
    const after = project(point, panBy(zoomed, 48, -12), size);
    expect(after.x).toBeCloseTo(before.x + 48);
    expect(after.y).toBeCloseTo(before.y - 12);
    expect(zoomAt(camera, 100, { x: 0, y: 0 }).scale).toBe(4);
    expect(zoomAt(camera, 0, { x: 0, y: 0 }).scale).toBeGreaterThan(0);
  });
});

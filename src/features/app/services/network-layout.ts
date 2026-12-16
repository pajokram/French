import { TermRow } from '../../../shared/contract/contract';
import { Neighbor } from './word-network';

export interface Point {
  x: number;
  y: number;
}

export interface NetworkNode extends Neighbor {
  depth: number;
  parent: TermRow;
}

export interface NetworkGraph {
  nodes: NetworkNode[];
  edges: { from: number; to: number; branch: boolean }[];
}

// The strongest matches aren't necessarily symmetric. Preserve the route
// we just travelled, even when the new center ranks other matches higher.
export function pathBack(graph: NetworkGraph, start: NetworkNode) {
  const path = new Map<number, Neighbor>();
  let node: NetworkNode | undefined = start;
  while (node && node.depth > 0) {
    const parent: TermRow = node.parent;
    path.set(node.term.id, { term: parent, reason: node.reason });
    node = graph.nodes.find((n) => n.term.id === parent.id);
  }
  return path;
}

// Expand breadth first so repeated words enter at their nearest distance.
// Keep a small number of the strongest links per word, even on very large topics.
const branchLimits = [9, 6, 4];
const maxNodes = 112;

export function neighborhood(
  center: TermRow,
  depth: 2 | 3,
  neighbors: (word: TermRow) => Neighbor[],
  path?: ReadonlyMap<number, Neighbor>,
): NetworkGraph {
  const nodes: NetworkNode[] = [{ term: center, depth: 0, parent: center, reason: '' }];
  const known = new Map([[center.id, 0]]);
  const edges: NetworkGraph['edges'] = [];
  const pairs = new Set<number>();

  for (const [from, node] of nodes.entries()) {
    if (node.depth === depth) break;
    const back = path?.get(node.term.id);
    const matches = neighbors(node.term);
    const links = back ? [back, ...matches.filter((m) => m.term.id !== back.term.id)] : matches;
    for (const { term, reason } of links.slice(0, branchLimits[node.depth])) {
      let to = known.get(term.id);
      const branch = to === undefined;
      if (to === undefined) {
        if (nodes.length === maxNodes) continue;
        to = nodes.length;
        known.set(term.id, to);
        nodes.push({ term, reason, depth: node.depth + 1, parent: node.term });
      }
      const key = Math.min(from, to) * maxNodes + Math.max(from, to);
      if (from === to || pairs.has(key) || Math.abs(node.depth - nodes[to].depth) > 1) continue;
      pairs.add(key);
      edges.push({ from, to, branch });
    }
  }
  return { nodes, edges };
}

interface Particle extends Point {
  dx: number;
  dy: number;
  anchor?: Point;
}

export type Positions = Map<number, Point>;

// Relax the small visible subgraph in world coordinates. Previously visible
// points act as soft anchors, so following a link doesn't rotate the whole map.
export function layout(graph: NetworkGraph, previous?: Positions): Positions {
  const positions: Positions = new Map();
  const origin = previous?.get(graph.nodes[0].term.id) ?? { x: 0, y: 0 };
  const particles: Particle[] = graph.nodes.map(({ term, parent, depth }, i) => {
    const anchor = previous?.get(term.id);
    const base = positions.get(parent.id) ?? origin;
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const radius = depth === 0 ? 0 : depth === 1 ? 145 : 80;
    const point = anchor ?? {
      x: base.x + radius * Math.cos(angle),
      y: base.y + radius * Math.sin(angle),
    };
    const body = { ...point, dx: 0, dy: 0, anchor };
    positions.set(term.id, body);
    return body;
  });

  for (let step = 0; step < 95; step++) {
    for (const p of particles) {
      p.dx = p.dy = 0;
    }
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = Math.max(dx * dx + dy * dy, 1);
        // Leave extra space for the larger center dot and its caption.
        const distance = Math.sqrt(d2);
        const clearance = i === 0 ? 56 : 24;
        const separation = (700 / d2 + Math.max(0, clearance - distance) * 0.6) / distance;
        a.dx += dx * separation;
        a.dy += dy * separation;
        b.dx -= dx * separation;
        b.dy -= dy * separation;
      }
    }
    for (const { from, to, branch } of graph.edges) {
      const a = particles[from],
        b = particles[to];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const ideal = from === 0 ? 110 : 64;
      const spring = (1 - ideal / Math.max(1, Math.hypot(dx, dy))) * (branch ? 0.13 : 0.055);
      a.dx += dx * spring;
      a.dy += dy * spring;
      b.dx -= dx * spring;
      b.dy -= dy * spring;
    }
    const cooling = 1 - step / 95;
    for (let i = 1; i < particles.length; i++) {
      const p = particles[i];
      const anchor = p.anchor ?? origin;
      const strength = p.anchor ? 0.19 : 0.006;
      p.dx += (anchor.x - p.x) * strength;
      p.dy += (anchor.y - p.y) * strength;
      const speed = Math.min(cooling, 14 / Math.max(1, Math.hypot(p.dx, p.dy)));
      p.x += p.dx * speed;
      p.y += p.dy * speed;
    }
  }
  return new Map(
    graph.nodes.map(({ term }, i) => [term.id, { x: particles[i].x, y: particles[i].y }]),
  );
}

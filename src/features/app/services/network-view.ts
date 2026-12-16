import { label } from '../../../shared/course';
import { NetworkGraph, Point, Positions } from './network-layout';

export interface Camera extends Point {
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

// The camera is the world point at the center of the viewport.
export function project(point: Point, camera: Camera, size: Size): Point {
  return {
    x: (point.x - camera.x) * camera.scale + size.width / 2,
    y: (point.y - camera.y) * camera.scale + size.height / 2,
  };
}

export function zoomAt(camera: Camera, factor: number, anchor: Point): Camera {
  const scale = Math.max(0.18, Math.min(4, camera.scale * factor));
  const difference = 1 / camera.scale - 1 / scale;
  return { x: camera.x + anchor.x * difference, y: camera.y + anchor.y * difference, scale };
}

export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x - dx / camera.scale, y: camera.y - dy / camera.scale };
}

export function overview(positions: Positions, center: Point, size: Size): Camera {
  const points = [...positions.values()];
  const width = Math.max(1, ...points.map((p) => Math.abs(p.x - center.x)));
  const height = Math.max(1, ...points.map((p) => Math.abs(p.y - center.y)));
  const scale = Math.min((size.width / 2 - 24) / width, (size.height / 2 - 30) / height);
  return { ...center, scale: Math.max(0.18, Math.min(scale, 1.8)) };
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
function intersects(a: Box, b: Box) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

// Labels stay screen-sized while the map moves underneath. Give the selected
// and hovered words priority, then fill gaps from near to far.
export function projectGraph(
  graph: NetworkGraph,
  positions: Positions,
  camera: Camera,
  size: Size,
  active: number | null,
) {
  const points = graph.nodes.map((node) => {
    const { x, y } = project(positions.get(node.term.id)!, camera, size);
    const selected = node.depth === 0;
    const highlighted = active === node.term.id;
    const radius = selected
      ? 9
      : highlighted
        ? 7
        : [0, 5.5, 4, 3][node.depth] * Math.min(1, Math.max(0.7, camera.scale + 0.25));
    const title = label(node.term);
    return {
      node,
      x,
      y,
      radius,
      selected,
      highlighted,
      title,
      caption: false,
      offsetX: 0,
      offsetY: 0,
    };
  });
  const boxes = points.map((p) => ({
    left: p.x - p.radius - 3,
    right: p.x + p.radius + 3,
    top: p.y - p.radius - 3,
    bottom: p.y + p.radius + 3,
  }));
  const edges = graph.edges.map(({ from, to, branch }) => ({
    from: points[from],
    to: points[to],
    branch,
    highlighted: points[from].highlighted || points[to].highlighted,
  }));
  const order = points.slice().sort((a, b) => Number(b.highlighted) - Number(a.highlighted));
  for (const p of order) {
    const important = p.selected || p.highlighted;
    if (
      !important &&
      ((p.node.depth === 3 && camera.scale < 1.1) || (p.node.depth === 2 && camera.scale < 0.49))
    )
      continue;
    const half = Math.min(88, p.title.length * (important ? 4 : 3.2) + (important ? 10 : 6));
    const margin = p.radius + 5;
    const offsets = [
      [0, margin + 10],
      [0, -margin - 10],
      [margin + half, 0],
      [-margin - half, 0],
    ];
    for (const [dx, dy] of offsets) {
      const box = {
        left: p.x + dx - half,
        right: p.x + dx + half,
        top: p.y + dy - 10,
        bottom: p.y + dy + 10,
      };
      if (box.left < 2 || box.right > size.width - 2 || box.top < 0 || box.bottom > size.height)
        continue;
      if (boxes.some((b) => intersects(b, box))) continue;
      p.caption = true;
      p.offsetX = dx;
      p.offsetY = dy;
      boxes.push(box);
      break;
    }
    if (important && !p.caption) {
      p.caption = true;
      p.offsetY = p.y + margin + 20 > size.height ? -margin - 10 : margin + 10;
      p.offsetX = Math.max(half + 2 - p.x, Math.min(0, size.width - half - 2 - p.x));
      boxes.push({
        left: p.x + p.offsetX - half,
        right: p.x + p.offsetX + half,
        top: p.y + p.offsetY - 10,
        bottom: p.y + p.offsetY + 10,
      });
    }
  }
  return { points, edges };
}

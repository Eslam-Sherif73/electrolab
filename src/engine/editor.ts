import {
  GRID_SIZE,
  getComponentTerminals,
  getTerminalWorldPosition,
  snapToGridValue,
} from './components';
import type {
  CircuitComponent,
  CircuitState,
  Point,
  Rotation,
  ViewTransform,
  Wire,
  WireEndpoint,
} from './types';

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, maxSize = 60): HistoryStack<T> {
  const past = [...stack.past, stack.present];
  if (past.length > maxSize) past.shift();
  return { past, present: next, future: [] };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  const past = stack.past.slice(0, -1);
  return { past, present: previous, future: [stack.present, ...stack.future] };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  const future = stack.future.slice(1);
  return { past: [...stack.past, stack.present], present: next, future };
}

export function rotateCW(rotation: Rotation): Rotation {
  return (((rotation + 90) % 360) as Rotation);
}

export function snapPoint(p: Point, enabled: boolean): Point {
  if (!enabled) return p;
  return { x: snapToGridValue(p.x, GRID_SIZE), y: snapToGridValue(p.y, GRID_SIZE) };
}

export function screenToWorld(screenX: number, screenY: number, view: ViewTransform): Point {
  return {
    x: (screenX - view.x) / view.scale,
    y: (screenY - view.y) / view.scale,
  };
}

export function clampZoom(scale: number): number {
  return Math.min(2.6, Math.max(0.35, scale));
}

export function zoomAtPoint(
  view: ViewTransform,
  newScale: number,
  pivotScreenX: number,
  pivotScreenY: number
): ViewTransform {
  const clamped = clampZoom(newScale);
  const worldBefore = screenToWorld(pivotScreenX, pivotScreenY, view);
  return {
    scale: clamped,
    x: pivotScreenX - worldBefore.x * clamped,
    y: pivotScreenY - worldBefore.y * clamped,
  };
}

export interface NearestTerminalMatch {
  endpoint: WireEndpoint;
  point: Point;
  distance: number;
}

export function findNearestTerminal(
  worldPoint: Point,
  components: CircuitComponent[],
  maxDistance = 26,
  exclude?: WireEndpoint | null
): NearestTerminalMatch | null {
  let best: NearestTerminalMatch | null = null;
  for (const comp of components) {
    for (const term of getComponentTerminals(comp)) {
      if (exclude && exclude.componentId === comp.id && exclude.terminalId === term.id) {
        continue;
      }
      const pos = getTerminalWorldPosition(comp, term.id);
      const dist = Math.hypot(pos.x - worldPoint.x, pos.y - worldPoint.y);
      if (dist <= maxDistance && (!best || dist < best.distance)) {
        best = {
          endpoint: { componentId: comp.id, terminalId: term.id },
          point: pos,
          distance: dist,
        };
      }
    }
  }
  return best;
}

/** Computes a clean orthogonal (Manhattan) SVG polyline between two points. */
export function buildOrthogonalPath(a: Point, b: Point): Point[] {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);

  if (dx < 2 || dy < 2) {
    return [a, b];
  }

  // Prefer horizontal-then-vertical when wider, or Z-bend cleanly at midpoint
  if (dx >= dy) {
    const midX = snapToGridValue((a.x + b.x) / 2, GRID_SIZE / 2);
    return [a, { x: midX, y: a.y }, { x: midX, y: b.y }, b];
  }
  const midY = snapToGridValue((a.y + b.y) / 2, GRID_SIZE / 2);
  return [a, { x: a.x, y: midY }, { x: b.x, y: midY }, b];
}

export function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  return points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
}

export function getWirePolyline(wire: Wire, components: CircuitComponent[]): Point[] {
  const fromComp = components.find((c) => c.id === wire.from.componentId);
  const toComp = components.find((c) => c.id === wire.to.componentId);
  if (!fromComp || !toComp) return [];
  const a = getTerminalWorldPosition(fromComp, wire.from.terminalId);
  const b = getTerminalWorldPosition(toComp, wire.to.terminalId);
  return buildOrthogonalPath(a, b);
}

export function wireAlreadyExists(wires: Wire[], a: WireEndpoint, b: WireEndpoint): boolean {
  const same = (x: WireEndpoint, y: WireEndpoint) =>
    x.componentId === y.componentId && x.terminalId === y.terminalId;
  if (same(a, b)) return true;
  return wires.some(
    (w) => (same(w.from, a) && same(w.to, b)) || (same(w.from, b) && same(w.to, a))
  );
}

export function computeFitTransform(
  components: CircuitComponent[],
  viewportWidth: number,
  viewportHeight: number,
  padding = 96
): ViewTransform {
  if (components.length === 0 || viewportWidth < 100 || viewportHeight < 100) {
    return { x: viewportWidth / 2, y: viewportHeight / 2, scale: 1 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of components) {
    minX = Math.min(minX, c.x - 75);
    minY = Math.min(minY, c.y - 75);
    maxX = Math.max(maxX, c.x + 75);
    maxY = Math.max(maxY, c.y + 75);
  }
  const contentW = Math.max(120, maxX - minX);
  const contentH = Math.max(120, maxY - minY);
  const scale = clampZoom(
    Math.min(
      1.35,
      Math.min(
        (viewportWidth - padding * 2) / contentW,
        (viewportHeight - padding * 2) / contentH
      )
    )
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return {
    scale,
    x: viewportWidth / 2 - cx * scale,
    y: viewportHeight / 2 - cy * scale,
  };
}

export function removeComponentsFromCircuit(
  circuit: CircuitState,
  ids: Set<string>
): CircuitState {
  return {
    components: circuit.components.filter((c) => !ids.has(c.id)),
    wires: circuit.wires.filter(
      (w) => !ids.has(w.from.componentId) && !ids.has(w.to.componentId)
    ),
  };
}

export function getComponentsInRect(
  components: CircuitComponent[],
  rect: { x1: number; y1: number; x2: number; y2: number }
): string[] {
  const left = Math.min(rect.x1, rect.x2);
  const right = Math.max(rect.x1, rect.x2);
  const top = Math.min(rect.y1, rect.y2);
  const bottom = Math.max(rect.y1, rect.y2);
  return components
    .filter((c) => c.x >= left && c.x <= right && c.y >= top && c.y <= bottom)
    .map((c) => c.id);
}

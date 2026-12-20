import { COMPONENT_DEFINITIONS, getComponentTerminals, getTerminalWorldPosition } from './components';
import { COMPONENT_MODEL_REGISTRY, evalSquareWave } from './models';
import type {
  CircuitComponent,
  CircuitState,
  ComponentResult,
  Point,
  SimulationDiagnostic,
  SimulationResult,
  TransientMemory,
  Wire,
  WireResult,
} from './types';

class UnionFind {
  private parent = new Map<string, string>();
  add(x: string): void {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }
  find(x: string): string {
    let root = x;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }
  union(a: string, b: string): void {
    this.add(a);
    this.add(b);
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

export function terminalKey(compId: string, termId: string): string {
  return `${compId}:${termId}`;
}

export function createEmptyMemory(): TransientMemory {
  return {
    capVoltage: {},
    indCurrent: {},
    ffState: {},
    prevClockHigh: {},
    prevDHigh: {},
    blownFuses: {},
    relayClosed: {},
  };
}

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }
    if (maxVal < 1e-14 || !Number.isFinite(maxVal)) return null;
    if (maxRow !== col) {
      const tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;
    }
    const pivot = M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    const val = sum / M[i][i];
    if (!Number.isFinite(val)) return null;
    x[i] = val;
  }
  return x;
}

export interface SolveOptions {
  mode: 'dc' | 'transient';
  time?: number;
  dt?: number;
  memory?: TransientMemory;
}

interface InternalVoltageSource {
  compId: string;
  key: string;
  pNode: number;
  nNode: number;
  voltage: number;
  rowIdx: number;
}

interface DetectedNetwork {
  nodeCount: number;
  terminalNodes: Record<string, number>;
  nodeAnchors: Record<number, Point>;
  hasGround: boolean;
  disconnectedComponents: string[];
  nodeToTerminals: Record<number, string[]>;
}

function buildNetwork(circuit: CircuitState): DetectedNetwork {
  const uf = new UnionFind();
  const groundKeys: string[] = [];

  for (const comp of circuit.components) {
    for (const term of getComponentTerminals(comp)) {
      const k = terminalKey(comp.id, term.id);
      uf.add(k);
      if (comp.type === 'ground') groundKeys.push(k);
      if (comp.type === 'arduino' && term.id === 'gnd') groundKeys.push(k);
      if (comp.type === 'seven_seg' && term.id === 'gnd') groundKeys.push(k);
    }
  }

  for (const wire of circuit.wires) {
    const fromComp = circuit.components.find((c) => c.id === wire.from.componentId);
    const toComp = circuit.components.find((c) => c.id === wire.to.componentId);
    if (fromComp && toComp) {
      uf.union(terminalKey(wire.from.componentId, wire.from.terminalId), terminalKey(wire.to.componentId, wire.to.terminalId));
    }
  }

  const hasGround = groundKeys.length > 0;
  for (let i = 1; i < groundKeys.length; i++) uf.union(groundKeys[0], groundKeys[i]);
  const gndRoot = hasGround ? uf.find(groundKeys[0]) : null;

  const rootToNodeId = new Map<string, number>();
  let nextNodeId = 1;
  const terminalNodes: Record<string, number> = {};
  const nodeAnchors: Record<number, Point> = {};
  const nodeToTerminals: Record<number, string[]> = {};

  for (const comp of circuit.components) {
    for (const term of getComponentTerminals(comp)) {
      const k = terminalKey(comp.id, term.id);
      const root = uf.find(k);
      let nodeId: number;
      if (gndRoot !== null && root === gndRoot) {
        nodeId = 0;
      } else {
        if (!rootToNodeId.has(root)) rootToNodeId.set(root, nextNodeId++);
        nodeId = rootToNodeId.get(root)!;
      }
      terminalNodes[k] = nodeId;
      if (!nodeToTerminals[nodeId]) nodeToTerminals[nodeId] = [];
      nodeToTerminals[nodeId].push(k);
      if (!nodeAnchors[nodeId]) nodeAnchors[nodeId] = getTerminalWorldPosition(comp, term.id);
    }
  }

  const disconnectedSet = new Set<string>();
  for (const comp of circuit.components) {
    if (comp.type === 'ground' || comp.type === 'arduino' || COMPONENT_DEFINITIONS[comp.type].support === 'planned') continue;
    const terms = getComponentTerminals(comp);
    if (!terms.some((t) => (nodeToTerminals[terminalNodes[terminalKey(comp.id, t.id)]]?.length ?? 0) > 1)) {
      disconnectedSet.add(comp.id);
    }
  }

  return {
    nodeCount: nextNodeId - 1,
    terminalNodes,
    nodeAnchors,
    hasGround,
    disconnectedComponents: Array.from(disconnectedSet),
    nodeToTerminals,
  };
}

function computeWireCurrents(
  circuit: CircuitState,
  terminalNodes: Record<string, number>,
  nodeVoltages: Record<number, number>,
  terminalInjectedCurrent: Record<string, number>,
  shortedComponents: Set<string>
): Record<string, WireResult> {
  const wireResults: Record<string, WireResult> = {};
  const wiresByNode = new Map<number, Wire[]>();
  for (const wire of circuit.wires) {
    const nodeId = terminalNodes[terminalKey(wire.from.componentId, wire.from.terminalId)] ?? 0;
    if (!wiresByNode.has(nodeId)) wiresByNode.set(nodeId, []);
    wiresByNode.get(nodeId)!.push(wire);
  }

  for (const [nodeId, wires] of wiresByNode.entries()) {
    const voltage = nodeVoltages[nodeId] ?? 0;
    const adj = new Map<string, Array<{ neighbor: string; wire: Wire; dir: 1 | -1 }>>();
    for (const w of wires) {
      const a = terminalKey(w.from.componentId, w.from.terminalId);
      const b = terminalKey(w.to.componentId, w.to.terminalId);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a)!.push({ neighbor: b, wire: w, dir: 1 });
      adj.get(b)!.push({ neighbor: a, wire: w, dir: -1 });
      wireResults[w.id] = {
        wireId: w.id,
        nodeId,
        voltage,
        current: 0,
        isEnergized: Math.abs(voltage) > 0.05,
        isShorted: shortedComponents.has(w.from.componentId) && shortedComponents.has(w.to.componentId),
      };
    }

    const visited = new Set<string>();
    for (const start of adj.keys()) {
      if (visited.has(start)) continue;
      const dfs = (u: string, parentWireId: string | null): number => {
        visited.add(u);
        let netFlow = terminalInjectedCurrent[u] ?? 0;
        for (const edge of adj.get(u) ?? []) {
          if (edge.wire.id === parentWireId || visited.has(edge.neighbor)) continue;
          const childFlow = dfs(edge.neighbor, edge.wire.id);
          const signedCurrent = edge.dir === 1 ? -childFlow : childFlow;
          wireResults[edge.wire.id].current = signedCurrent;
          if (Math.abs(signedCurrent) > 1e-6) wireResults[edge.wire.id].isEnergized = true;
          netFlow += childFlow;
        }
        return netFlow;
      };
      dfs(start, null);
    }
  }
  return wireResults;
}

const NONLINEAR_TYPES = new Set([
  'diode',
  'zener_diode',
  'schottky_diode',
  'led',
  'npn',
  'pnp',
  'mosfet',
  'opamp',
  'comparator',
  'regulator_7805',
  'timer_555',
  'logic_gate',
  'd_flipflop',
  'relay',
  'transformer',
]);

export function solveCircuit(circuit: CircuitState, options: SolveOptions): SimulationResult {
  const mode = options.mode;
  const time = options.time ?? 0;
  const dt = Math.max(1e-6, options.dt ?? 0.01);
  const prevMem = options.memory ?? createEmptyMemory();
  const nextMem: TransientMemory = {
    capVoltage: { ...prevMem.capVoltage },
    indCurrent: { ...prevMem.indCurrent },
    ffState: { ...prevMem.ffState },
    prevClockHigh: { ...prevMem.prevClockHigh },
    prevDHigh: { ...(prevMem.prevDHigh ?? {}) },
    blownFuses: { ...prevMem.blownFuses },
    relayClosed: { ...prevMem.relayClosed },
  };

  if (circuit.components.length === 0) {
    return {
      ok: true,
      status: 'empty',
      time,
      mode,
      nodeVoltages: { 0: 0 },
      terminalNodes: {},
      nodeAnchors: {},
      components: {},
      wires: {},
      totalPowerSupplied: 0,
      totalPowerDissipated: 0,
      totalCurrent: 0,
      equivalentResistance: null,
      diagnostics: [
        {
          code: 'EMPTY_CIRCUIT',
          severity: 'info',
          title: 'Workspace is empty',
          message: 'Add components from the library or load an example circuit to begin simulation.',
        },
      ],
      memory: nextMem,
      iterations: 0,
      kclResidual: 0,
    };
  }

  const net = buildNetwork(circuit);
  const diagnostics: SimulationDiagnostic[] = [];

  if (!net.hasGround) {
    diagnostics.push({
      code: 'NO_GROUND',
      severity: 'error',
      title: 'Missing Ground reference',
      message: 'Modified Nodal Analysis requires at least one Ground (GND) component as the 0 V reference.',
    });
    const emptyComps: Record<string, ComponentResult> = {};
    for (const c of circuit.components) {
      emptyComps[c.id] = { componentId: c.id, voltageDrop: 0, current: 0, power: 0, terminalVoltages: {} };
    }
    const emptyWires: Record<string, WireResult> = {};
    for (const w of circuit.wires) {
      emptyWires[w.id] = { wireId: w.id, nodeId: 0, voltage: 0, current: 0, isEnergized: false, isShorted: false };
    }
    return {
      ok: false,
      status: 'error',
      time,
      mode,
      nodeVoltages: { 0: 0 },
      terminalNodes: net.terminalNodes,
      nodeAnchors: net.nodeAnchors,
      components: emptyComps,
      wires: emptyWires,
      totalPowerSupplied: 0,
      totalPowerDissipated: 0,
      totalCurrent: 0,
      equivalentResistance: null,
      diagnostics,
      memory: nextMem,
      iterations: 0,
      kclResidual: 0,
    };
  }

  const N = net.nodeCount;
  const voltageSources: InternalVoltageSource[] = [];
  const getNode = (comp: CircuitComponent, termId: string): number =>
    net.terminalNodes[terminalKey(comp.id, termId)] ?? 0;

  // Register independent voltage sources into MNA branch equations
  for (const comp of circuit.components) {
    switch (comp.type) {
      case 'dc_source':
      case 'battery':
        voltageSources.push({
          compId: comp.id,
          key: 'main',
          pNode: getNode(comp, 'pos'),
          nNode: getNode(comp, 'neg'),
          voltage: Number(comp.props.voltage) || 0,
          rowIdx: N + voltageSources.length,
        });
        break;
      case 'vcc_rail':
        voltageSources.push({
          compId: comp.id,
          key: 'vcc',
          pNode: getNode(comp, 'vcc'),
          nNode: 0,
          voltage: Number(comp.props.voltage) || 5,
          rowIdx: N + voltageSources.length,
        });
        break;
      case 'clock_gen': {
        const high = Number(comp.props.highVoltage ?? 5);
        const freq = Number(comp.props.frequency ?? 1.5);
        const v = mode === 'transient' ? evalSquareWave(time, freq, 50, 0, high) : high;
        voltageSources.push({
          compId: comp.id,
          key: 'clk',
          pNode: getNode(comp, 'out'),
          nNode: 0,
          voltage: v,
          rowIdx: N + voltageSources.length,
        });
        break;
      }
      case 'pulse_source': {
        const high = Number(comp.props.highVoltage ?? 5);
        const low = Number(comp.props.lowVoltage ?? 0);
        const freq = Number(comp.props.frequency ?? 1);
        const duty = Number(comp.props.duty ?? 50);
        const v = mode === 'transient' ? evalSquareWave(time, freq, duty, low, high) : high;
        voltageSources.push({
          compId: comp.id,
          key: 'main',
          pNode: getNode(comp, 'pos'),
          nNode: getNode(comp, 'neg'),
          voltage: v,
          rowIdx: N + voltageSources.length,
        });
        break;
      }
      case 'ac_source': {
        const amp = Number(comp.props.amplitude) || 0;
        const freq = Number(comp.props.frequency) || 1;
        const offset = Number(comp.props.offset) || 0;
        const v = mode === 'transient' ? offset + amp * Math.sin(2 * Math.PI * freq * time) : offset;
        voltageSources.push({
          compId: comp.id,
          key: 'main',
          pNode: getNode(comp, 'pos'),
          nNode: getNode(comp, 'neg'),
          voltage: v,
          rowIdx: N + voltageSources.length,
        });
        break;
      }
      case 'arduino': {
        const gndNode = getNode(comp, 'gnd');
        const addPin = (key: string, voltage: number) => {
          voltageSources.push({
            compId: comp.id,
            key,
            pNode: getNode(comp, key),
            nNode: gndNode,
            voltage,
            rowIdx: N + voltageSources.length,
          });
        };
        addPin('5v', 5.0);
        addPin('d13', comp.props.d13High ? 5.0 : 0.0);
        addPin('d2', comp.props.d2High ? 5.0 : 0.0);
        addPin('d3', comp.props.d3High ? 5.0 : 0.0);
        break;
      }
    }
  }

  // Detect direct short across a single voltage source
  const shortedComponents = new Set<string>();
  for (const vs of voltageSources) {
    if (vs.pNode === vs.nNode && Math.abs(vs.voltage) > 1e-6) {
      shortedComponents.add(vs.compId);
    }
  }

  if (shortedComponents.size > 0) {
    diagnostics.push({
      code: 'SHORT_CIRCUIT',
      severity: 'error',
      title: 'Short circuit detected',
      message: 'A voltage source has its positive and negative terminals wired directly together with zero resistance.',
      componentIds: Array.from(shortedComponents),
    });
    const compResults: Record<string, ComponentResult> = {};
    for (const c of circuit.components) {
      compResults[c.id] = {
        componentId: c.id,
        voltageDrop: 0,
        current: shortedComponents.has(c.id) ? Infinity : 0,
        power: 0,
        terminalVoltages: {},
        operatingState: shortedComponents.has(c.id) ? 'Short circuit' : undefined,
      };
    }
    const wireResults: Record<string, WireResult> = {};
    for (const w of circuit.wires) {
      const nodeId = net.terminalNodes[terminalKey(w.from.componentId, w.from.terminalId)] ?? 0;
      const isShort = shortedComponents.has(w.from.componentId) || shortedComponents.has(w.to.componentId);
      wireResults[w.id] = { wireId: w.id, nodeId, voltage: 0, current: 0, isEnergized: isShort, isShorted: isShort };
    }
    return {
      ok: false,
      status: 'error',
      time,
      mode,
      nodeVoltages: { 0: 0 },
      terminalNodes: net.terminalNodes,
      nodeAnchors: net.nodeAnchors,
      components: compResults,
      wires: wireResults,
      totalPowerSupplied: 0,
      totalPowerDissipated: 0,
      totalCurrent: 0,
      equivalentResistance: 0,
      diagnostics,
      memory: nextMem,
      iterations: 0,
      kclResidual: 0,
    };
  }

  const M = N + voltageSources.length;
  const hasNonlinear = circuit.components.some((c) => NONLINEAR_TYPES.has(c.type));
  const maxIter = hasNonlinear ? 45 : 1;
  const gMin = 1e-12;

  let sol = new Array<number>(M).fill(0);
  let iterations = 0;
  let converged = false;

  for (let iter = 0; iter < maxIter; iter++) {
    iterations = iter + 1;
    const A: number[][] = Array.from({ length: M }, () => new Array<number>(M).fill(0));
    const b: number[] = new Array<number>(M).fill(0);

    const getV = (nodeId: number): number => (nodeId === 0 ? 0 : sol[nodeId - 1] ?? 0);
    const stampG = (n1: number, n2: number, g: number): void => {
      if (n1 > 0) A[n1 - 1][n1 - 1] += g;
      if (n2 > 0) A[n2 - 1][n2 - 1] += g;
      if (n1 > 0 && n2 > 0) {
        A[n1 - 1][n2 - 1] -= g;
        A[n2 - 1][n1 - 1] -= g;
      }
    };
    const stampI = (n1: number, n2: number, currentFromN1ToN2: number): void => {
      if (n1 > 0) b[n1 - 1] -= currentFromN1ToN2;
      if (n2 > 0) b[n2 - 1] += currentFromN1ToN2;
    };
    const stampControlledOut = (
      outNode: number,
      vTarget: number,
      rOut: number,
      jacTerms?: Array<{ node: number; coeff: number }>,
      vDiffOffset = 0
    ): void => {
      if (outNode <= 0) return;
      const gOut = 1 / rOut;
      A[outNode - 1][outNode - 1] += gOut;
      b[outNode - 1] += (vTarget - vDiffOffset) * gOut;
      if (jacTerms) {
        for (const t of jacTerms) {
          if (t.node > 0) A[outNode - 1][t.node - 1] += t.coeff * gOut;
        }
      }
    };

    for (let node = 1; node <= N; node++) A[node - 1][node - 1] += gMin;

    const stampCtx = {
      mode,
      time,
      dt,
      prevMem,
      nextMem,
      getNode,
      getV,
      stampG,
      stampI,
      stampControlledOut,
    };

    for (const comp of circuit.components) {
      const model = COMPONENT_MODEL_REGISTRY[comp.type];
      if (model?.stamp) model.stamp(stampCtx, comp);
    }

    for (const vs of voltageSources) {
      const r = vs.rowIdx;
      if (vs.pNode > 0) {
        A[vs.pNode - 1][r] += 1;
        A[r][vs.pNode - 1] += 1;
      }
      if (vs.nNode > 0) {
        A[vs.nNode - 1][r] -= 1;
        A[r][vs.nNode - 1] -= 1;
      }
      b[r] += vs.voltage;
    }

    const nextSol = solveLinearSystem(A, b);
    if (!nextSol) {
      diagnostics.push({
        code: 'SINGULAR_MATRIX',
        severity: 'error',
        title: 'Circuit matrix cannot be solved',
        message: 'Check for conflicting parallel voltage sources or disconnected sub-circuits.',
      });
      break;
    }

    let maxDelta = 0;
    const damping = hasNonlinear ? (iter > 12 ? 0.5 : 0.75) : 1.0;
    for (let i = 0; i < M; i++) {
      const delta = nextSol[i] - sol[i];
      const clampedDelta = i < N && hasNonlinear ? Math.max(-3.0, Math.min(3.0, delta)) : delta;
      maxDelta = Math.max(maxDelta, Math.abs(delta));
      sol[i] = sol[i] + damping * clampedDelta;
    }

    if (maxDelta < 1e-6 || !hasNonlinear) {
      converged = true;
      break;
    }
  }

  if (!converged && hasNonlinear && diagnostics.length === 0) {
    diagnostics.push({
      code: 'CONVERGENCE_WARNING',
      severity: 'warning',
      title: 'Solution still settling',
      message: 'Nonlinear component model hit the iteration limit; check high-gain feedback loops.',
    });
  }

  const nodeVoltages: Record<number, number> = { 0: 0 };
  for (let node = 1; node <= N; node++) {
    const v = sol[node - 1];
    nodeVoltages[node] = Math.abs(v) < 1e-9 ? 0 : v;
  }
  const getNV = (nodeId: number): number => nodeVoltages[nodeId] ?? 0;

  const vsCurrents = new Map<string, number>();
  for (const vs of voltageSources) {
    vsCurrents.set(`${vs.compId}:${vs.key}`, -sol[vs.rowIdx]);
  }

  const componentResults: Record<string, ComponentResult> = {};
  const terminalInjectedCurrent: Record<string, number> = {};
  let totalPowerSupplied = 0;
  let totalPowerDissipated = 0;
  let totalCurrent = 0;

  const measureCtx = {
    mode,
    time,
    dt,
    prevMem,
    nextMem,
    getNode,
    getNV,
    getVsCurrent: (compId: string, key: string) => vsCurrents.get(`${compId}:${key}`) ?? 0,
    addInjected: (compId: string, termId: string, ampsLeaving: number) => {
      const k = terminalKey(compId, termId);
      terminalInjectedCurrent[k] = (terminalInjectedCurrent[k] ?? 0) + ampsLeaving;
    },
    addPowerSupplied: (w: number) => { totalPowerSupplied += w; },
    addPowerDissipated: (w: number) => { totalPowerDissipated += w; },
    addTotalCurrent: (a: number) => { totalCurrent += a; },
    pushDiagnostic: (d: SimulationDiagnostic) => { diagnostics.push(d); },
    markShorted: (id: string) => { shortedComponents.add(id); },
  };

  for (const comp of circuit.components) {
    const terms = getComponentTerminals(comp);
    const termV: Record<string, number> = {};
    for (const t of terms) termV[t.id] = getNV(getNode(comp, t.id));
    const model = COMPONENT_MODEL_REGISTRY[comp.type];
    const measured = model.measure(measureCtx, comp, termV);
    componentResults[comp.id] = {
      componentId: comp.id,
      terminalVoltages: termV,
      ...measured,
    };
  }

  let maxResidual = 0;
  for (let node = 1; node <= N; node++) {
    const terms = net.nodeToTerminals[node] ?? [];
    let sum = 0;
    for (const k of terms) sum += terminalInjectedCurrent[k] ?? 0;
    if (terms.length > 1) maxResidual = Math.max(maxResidual, Math.abs(sum));
  }

  if (net.disconnectedComponents.length > 0) {
    diagnostics.push({
      code: 'FLOATING_NODE',
      severity: 'warning',
      title: `${net.disconnectedComponents.length} unconnected component${net.disconnectedComponents.length > 1 ? 's' : ''}`,
      message: 'Connect all component terminals with wires so they participate in the circuit.',
      componentIds: net.disconnectedComponents,
    });
  }

  const dcSources = circuit.components.filter((c) => c.type === 'battery' || c.type === 'dc_source');
  for (const src of dcSources) {
    const v = Math.abs(Number(src.props.voltage) || 0);
    const res = componentResults[src.id];
    const hasOpenSwitch = circuit.components.some((c) => (c.type === 'switch' || c.type === 'push_button') && !c.props.closed);
    if (v > 0.1 && Math.abs(res.current) < 1e-6) {
      diagnostics.push({
        code: 'OPEN_CIRCUIT',
        severity: 'info',
        title: hasOpenSwitch ? `Open circuit at ${src.label} (Switch OFF)` : `Open circuit at ${src.label}`,
        message: hasOpenSwitch
          ? 'Current path is interrupted by an open switch.'
          : 'No complete conductive return path exists back to ground/negative.',
        componentIds: [src.id],
      });
    }
  }

  let equivalentResistance: number | null = null;
  if (
    dcSources.length === 1 &&
    circuit.components.every((c) => c.type !== 'ac_source' && c.type !== 'arduino' && c.type !== 'pulse_source' && c.type !== 'clock_gen' && c.type !== 'current_source')
  ) {
    const srcRes = componentResults[dcSources[0].id];
    if (Math.abs(srcRes.current) > 1e-6) {
      equivalentResistance = Math.abs(srcRes.voltageDrop / srcRes.current);
    }
  }

  const wireResults = computeWireCurrents(circuit, net.terminalNodes, nodeVoltages, terminalInjectedCurrent, shortedComponents);
  const hasError = diagnostics.some((d) => d.severity === 'error');
  const hasWarning = diagnostics.some((d) => d.severity === 'warning');

  return {
    ok: !hasError,
    status: hasError ? 'error' : hasWarning ? 'warning' : 'nominal',
    time,
    mode,
    nodeVoltages,
    terminalNodes: net.terminalNodes,
    nodeAnchors: net.nodeAnchors,
    components: componentResults,
    wires: wireResults,
    totalPowerSupplied,
    totalPowerDissipated,
    totalCurrent,
    equivalentResistance,
    diagnostics,
    memory: nextMem,
    iterations,
    kclResidual: maxResidual,
  };
}

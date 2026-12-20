import {
  COMPONENT_DEFINITIONS,
  computePhotoresistance,
  formatCurrent,
  formatPower,
  formatResistance,
  formatVoltage,
} from './components';
import type {
  CircuitComponent,
  ComponentResult,
  ComponentType,
  LogicGateKind,
  MultimeterMode,
  SimulationDiagnostic,
  TransientMemory,
} from './types';

export interface StampContext {
  mode: 'dc' | 'transient';
  time: number;
  dt: number;
  prevMem: TransientMemory;
  nextMem: TransientMemory;
  getNode: (comp: CircuitComponent, termId: string) => number;
  getV: (nodeId: number) => number;
  stampG: (n1: number, n2: number, g: number) => void;
  stampI: (n1: number, n2: number, currentFromN1ToN2: number) => void;
  stampControlledOut: (outNode: number, vTarget: number, rOut: number, jacTerms?: Array<{ node: number; coeff: number }>, vDiff?: number) => void;
}

export interface MeasureContext {
  mode: 'dc' | 'transient';
  time: number;
  dt: number;
  prevMem: TransientMemory;
  nextMem: TransientMemory;
  getNode: (comp: CircuitComponent, termId: string) => number;
  getNV: (nodeId: number) => number;
  getVsCurrent: (compId: string, key: string) => number;
  addInjected: (compId: string, termId: string, ampsLeavingCompIntoNet: number) => void;
  addPowerSupplied: (watts: number) => void;
  addPowerDissipated: (watts: number) => void;
  addTotalCurrent: (amps: number) => void;
  pushDiagnostic: (diag: SimulationDiagnostic) => void;
  markShorted: (compId: string) => void;
}

export interface ComponentModel {
  stamp?: (ctx: StampContext, comp: CircuitComponent) => void;
  measure: (ctx: MeasureContext, comp: CircuitComponent, termV: Record<string, number>) => Omit<ComponentResult, 'componentId' | 'terminalVoltages'>;
}

// ── Shared semiconductor math ─────────────────────────────────────────────────
export function evaluateDiode(
  vd: number,
  vf: number,
  ron = 2.0
): { id: number; gd: number; ieq: number; conducting: boolean } {
  const nVt = 0.055;
  const gOff = 1e-9; // 1 GΩ realistic off conductance
  const x = (vd - vf) / nVt;

  if (x <= -12) {
    return { id: gOff * vd, gd: gOff, ieq: 0, conducting: false };
  }
  if (x <= 0.5) {
    const iKnee = 0.015;
    const expTerm = Math.exp(x - 0.5);
    const id = iKnee * expTerm + gOff * vd;
    const gd = Math.max(gOff, (iKnee / nVt) * expTerm + gOff);
    const ieq = id - gd * vd;
    return { id, gd, ieq, conducting: id > 1e-5 };
  }
  const iKnee = 0.015;
  const slopeKnee = iKnee / nVt;
  const effectiveG = Math.max(slopeKnee, 1 / ron);
  const vKnee = vf + 0.5 * nVt;
  const id = iKnee + effectiveG * (vd - vKnee) + gOff * vd;
  const gd = effectiveG + gOff;
  const ieq = id - gd * vd;
  return { id, gd, ieq, conducting: true };
}

export function evaluateZener(
  vd: number,
  vf: number,
  vz: number
): { id: number; gd: number; ieq: number; mode: 'forward' | 'reverse_block' | 'breakdown' } {
  if (vd >= -vz + 0.8) {
    const fwd = evaluateDiode(vd, vf, 1.5);
    return { ...fwd, mode: fwd.conducting ? 'forward' : 'reverse_block' };
  }
  // Reverse breakdown region (vd < -vz)
  const rev = evaluateDiode(-vd, vz, 3.0);
  return {
    id: -rev.id,
    gd: rev.gd,
    ieq: -rev.ieq,
    mode: rev.conducting ? 'breakdown' : 'reverse_block',
  };
}

export function evalLogicGate(kind: LogicGateKind, aHigh: boolean, bHigh: boolean): boolean {
  switch (kind) {
    case 'AND': return aHigh && bHigh;
    case 'OR': return aHigh || bHigh;
    case 'NOT': return !aHigh;
    case 'NAND': return !(aHigh && bHigh);
    case 'NOR': return !(aHigh || bHigh);
    case 'XOR': return aHigh !== bHigh;
    default: return false;
  }
}

export function evalSquareWave(time: number, freq: number, dutyPct: number, vLow: number, vHigh: number): number {
  const f = Math.max(0.05, freq);
  const period = 1 / f;
  const phase = ((time % period) + period) % period / period;
  return phase < dutyPct / 100 ? vHigh : vLow;
}

const BCD_SEGMENTS: Record<number, string> = {
  0: 'abcdef',
  1: 'bc',
  2: 'abdeg',
  3: 'abcdg',
  4: 'bcfg',
  5: 'acdfg',
  6: 'acdefg',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
  10: 'abcefg', // A
  11: 'cdefg', // b
  12: 'adef', // C
  13: 'bcdeg', // d
  14: 'adefg', // E
  15: 'aefg', // F
};

export function decodeSevenSeg(comp: CircuitComponent, termV: Record<string, number>): Record<string, boolean> {
  const th = Number(comp.props.threshold ?? 2.0);
  const a = (termV.a ?? 0) >= th;
  const b = (termV.b ?? 0) >= th;
  const c = (termV.c ?? 0) >= th;
  const d = (termV.d ?? 0) >= th;
  const mode = String(comp.props.decodeMode ?? 'bcd');
  const active: Record<string, boolean> = { a: false, b: false, c: false, d: false, e: false, f: false, g: false };
  if (mode === 'direct') {
    active.a = a; active.b = b; active.c = c; active.d = d;
    return active;
  }
  const num = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
  const mask = BCD_SEGMENTS[num] ?? '';
  for (const ch of mask) active[ch] = true;
  return active;
}

function makeSimpleResistorModel(getR: (c: CircuitComponent) => number, labelFn?: (v: number, i: number, p: number, c: CircuitComponent) => Partial<Omit<ComponentResult, 'componentId' | 'terminalVoltages'>>): ComponentModel {
  return {
    stamp: (ctx, comp) => {
      const R = Math.max(1e-3, getR(comp));
      ctx.stampG(ctx.getNode(comp, 'a'), ctx.getNode(comp, 'b'), 1 / R);
    },
    measure: (ctx, comp, termV) => {
      const R = Math.max(1e-3, getR(comp));
      const v = (termV.a ?? 0) - (termV.b ?? 0);
      const i = v / R;
      const p = v * i;
      ctx.addPowerDissipated(Math.max(0, p));
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return {
        voltageDrop: v,
        current: i,
        power: p,
        ...(labelFn ? labelFn(v, i, p, comp) : {}),
      };
    },
  };
}

function makePlannedModel(): ComponentModel {
  return {
    measure: (ctx, comp) => {
      const def = COMPONENT_DEFINITIONS[comp.type];
      ctx.pushDiagnostic({
        code: 'PLANNED_COMPONENT',
        severity: 'info',
        title: `${comp.label} (${def.name}) is in development`,
        message: def.supportNote ?? 'This component is visible in the library and does not alter simulation math yet.',
        componentIds: [comp.id],
      });
      return {
        voltageDrop: 0,
        current: 0,
        power: 0,
        operatingState: 'In development',
      };
    },
  };
}

/**
 * Modular Simulation Model Registry.
 * New components register their own MNA stamp & measurement handlers without modifying the core solver.
 */
export const COMPONENT_MODEL_REGISTRY: Record<ComponentType, ComponentModel> = {
  // ── 1. Sources ──
  battery: {
    measure: (ctx, comp, termV) => {
      const v = (termV.pos ?? 0) - (termV.neg ?? 0);
      const i = ctx.getVsCurrent(comp.id, 'main');
      const p = -v * i;
      if (i > 0) ctx.addPowerSupplied(v * i);
      else ctx.addPowerDissipated(Math.abs(v * i));
      ctx.addTotalCurrent(Math.abs(i));
      if (Math.abs(i) > 10) {
        ctx.markShorted(comp.id);
        ctx.pushDiagnostic({
          code: 'SHORT_CIRCUIT',
          severity: 'error',
          title: `Excessive current at ${comp.label}`,
          message: `${comp.label} is delivering ${i.toFixed(2)} A, indicating a near-short path.`,
          componentIds: [comp.id],
        });
      }
      ctx.addInjected(comp.id, 'pos', i);
      ctx.addInjected(comp.id, 'neg', -i);
      return { voltageDrop: v, current: i, power: p, operatingState: Math.abs(i) < 1e-6 ? 'No load' : 'Supplying' };
    },
  },
  dc_source: {
    measure: (ctx, comp, termV) => COMPONENT_MODEL_REGISTRY.battery.measure(ctx, comp, termV),
  },
  ac_source: {
    measure: (ctx, comp, termV) => {
      const v = (termV.pos ?? 0) - (termV.neg ?? 0);
      const i = ctx.getVsCurrent(comp.id, 'main');
      if (v * i > 0) ctx.addPowerSupplied(v * i);
      ctx.addTotalCurrent(Math.abs(i));
      ctx.addInjected(comp.id, 'pos', i);
      ctx.addInjected(comp.id, 'neg', -i);
      return {
        voltageDrop: v,
        current: i,
        power: -v * i,
        operatingState: ctx.mode === 'transient' ? 'AC Active' : 'DC Bias (0 Hz)',
      };
    },
  },
  pulse_source: {
    measure: (ctx, comp, termV) => {
      const v = (termV.pos ?? 0) - (termV.neg ?? 0);
      const i = ctx.getVsCurrent(comp.id, 'main');
      if (v * i > 0) ctx.addPowerSupplied(v * i);
      ctx.addTotalCurrent(Math.abs(i));
      ctx.addInjected(comp.id, 'pos', i);
      ctx.addInjected(comp.id, 'neg', -i);
      const high = Number(comp.props.highVoltage ?? 5);
      return {
        voltageDrop: v,
        current: i,
        power: -v * i,
        operatingState: v > high * 0.5 ? 'Pulse HIGH' : 'Pulse LOW',
      };
    },
  },
  current_source: {
    stamp: (ctx, comp) => {
      const amps = (Number(comp.props.currentMa) || 0) * 1e-3;
      // Injects current from neg -> pos inside source (leaves neg, enters pos)
      ctx.stampI(ctx.getNode(comp, 'neg'), ctx.getNode(comp, 'pos'), amps);
    },
    measure: (ctx, comp, termV) => {
      const amps = (Number(comp.props.currentMa) || 0) * 1e-3;
      const v = (termV.pos ?? 0) - (termV.neg ?? 0);
      const p = -v * amps;
      if (v * amps > 0) ctx.addPowerSupplied(v * amps);
      ctx.addTotalCurrent(Math.abs(amps));
      ctx.addInjected(comp.id, 'pos', amps);
      ctx.addInjected(comp.id, 'neg', -amps);
      return { voltageDrop: v, current: amps, power: p, operatingState: 'Constant Current' };
    },
  },
  ground: {
    measure: () => ({ voltageDrop: 0, current: 0, power: 0, operatingState: '0.00 V Reference' }),
  },
  vcc_rail: {
    measure: (ctx, comp, termV) => {
      const v = termV.vcc ?? Number(comp.props.voltage ?? 5);
      const i = ctx.getVsCurrent(comp.id, 'vcc');
      if (i > 0) ctx.addPowerSupplied(v * i);
      ctx.addTotalCurrent(Math.abs(i));
      ctx.addInjected(comp.id, 'vcc', i);
      return { voltageDrop: v, current: i, power: -v * i, operatingState: `Rail ${v.toFixed(1)} V` };
    },
  },

  // ── 2. Passive ──
  resistor: makeSimpleResistorModel((c) => Number(c.props.resistance) || 1000),
  photoresistor: makeSimpleResistorModel(
    (c) => computePhotoresistance(Number(c.props.lightLevel ?? 50), Number(c.props.darkResistance ?? 50000)),
    (_v, _i, _p, c) => ({ operatingState: `Light ${Number(c.props.lightLevel ?? 50)}%` })
  ),
  potentiometer: {
    stamp: (ctx, comp) => {
      const totalR = Math.max(10, Number(comp.props.resistance) || 10000);
      const alpha = Math.max(0.01, Math.min(0.99, (Number(comp.props.wiper) || 50) / 100));
      const rAW = totalR * alpha;
      const rWB = totalR * (1 - alpha);
      const nA = ctx.getNode(comp, 'a');
      const nW = ctx.getNode(comp, 'w');
      const nB = ctx.getNode(comp, 'b');
      ctx.stampG(nA, nW, 1 / rAW);
      ctx.stampG(nW, nB, 1 / rWB);
    },
    measure: (ctx, comp, termV) => {
      const totalR = Math.max(10, Number(comp.props.resistance) || 10000);
      const alpha = Math.max(0.01, Math.min(0.99, (Number(comp.props.wiper) || 50) / 100));
      const rAW = totalR * alpha;
      const rWB = totalR * (1 - alpha);
      const iAW = ((termV.a ?? 0) - (termV.w ?? 0)) / rAW;
      const iWB = ((termV.w ?? 0) - (termV.b ?? 0)) / rWB;
      const p = iAW * iAW * rAW + iWB * iWB * rWB;
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'a', -iAW);
      ctx.addInjected(comp.id, 'w', iAW - iWB);
      ctx.addInjected(comp.id, 'b', iWB);
      return {
        voltageDrop: (termV.a ?? 0) - (termV.b ?? 0),
        current: iAW,
        power: p,
        branchCurrents: { Iaw: iAW, Iwb: iWB, Vwiper: termV.w ?? 0 },
        operatingState: `Wiper ${Math.round(alpha * 100)}%`,
      };
    },
  },
  capacitor: {
    stamp: (ctx, comp) => {
      const n1 = ctx.getNode(comp, 'a');
      const n2 = ctx.getNode(comp, 'b');
      if (ctx.mode === 'transient') {
        const C = Math.max(1e-12, (Number(comp.props.capacitance) || 100) * 1e-6);
        const gEq = C / ctx.dt;
        const vPrev = ctx.prevMem.capVoltage[comp.id] ?? 0;
        ctx.stampG(n1, n2, gEq);
        ctx.stampI(n1, n2, -gEq * vPrev);
      } else {
        ctx.stampG(n1, n2, 1e-12);
      }
    },
    measure: (ctx, comp, termV) => {
      const v = (termV.a ?? 0) - (termV.b ?? 0);
      let i = 0;
      if (ctx.mode === 'transient') {
        const C = Math.max(1e-12, (Number(comp.props.capacitance) || 100) * 1e-6);
        const vPrev = ctx.prevMem.capVoltage[comp.id] ?? 0;
        i = (C / ctx.dt) * (v - vPrev);
        ctx.nextMem.capVoltage[comp.id] = v;
      }
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return {
        voltageDrop: v,
        current: i,
        power: v * i,
        operatingState: Math.abs(i) < 1e-5 ? 'Charged (DC open)' : i > 0 ? 'Charging' : 'Discharging',
      };
    },
  },
  electrolytic_cap: {
    stamp: (ctx, comp) => COMPONENT_MODEL_REGISTRY.capacitor.stamp!(ctx, comp),
    measure: (ctx, comp, termV) => {
      const base = COMPONENT_MODEL_REGISTRY.capacitor.measure(ctx, comp, termV);
      if (base.voltageDrop < -0.5) {
        ctx.pushDiagnostic({
          code: 'REVERSE_POLARITY',
          severity: 'warning',
          title: `${comp.label} reverse polarity (${base.voltageDrop.toFixed(2)} V)`,
          message: 'Polarized capacitors can be damaged by reverse voltage. Rotate or swap terminals.',
          componentIds: [comp.id],
        });
      }
      return base;
    },
  },
  inductor: {
    stamp: (ctx, comp) => {
      const n1 = ctx.getNode(comp, 'a');
      const n2 = ctx.getNode(comp, 'b');
      if (ctx.mode === 'transient') {
        const L = Math.max(1e-9, (Number(comp.props.inductance) || 100) * 1e-3);
        const gEq = ctx.dt / L;
        const iPrev = ctx.prevMem.indCurrent[comp.id] ?? 0;
        ctx.stampG(n1, n2, gEq);
        ctx.stampI(n1, n2, iPrev);
      } else {
        ctx.stampG(n1, n2, 1 / 0.01);
      }
    },
    measure: (ctx, comp, termV) => {
      const v = (termV.a ?? 0) - (termV.b ?? 0);
      let i = v / 0.01;
      if (ctx.mode === 'transient') {
        const L = Math.max(1e-9, (Number(comp.props.inductance) || 100) * 1e-3);
        const iPrev = ctx.prevMem.indCurrent[comp.id] ?? 0;
        i = iPrev + (ctx.dt / L) * v;
        ctx.nextMem.indCurrent[comp.id] = i;
      }
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return {
        voltageDrop: v,
        current: i,
        power: v * i,
        operatingState: Math.abs(v) < 0.05 ? 'Steady (DC short)' : 'Magnetizing',
      };
    },
  },
  transformer: {
    stamp: (ctx, comp) => {
      const ratio = Math.max(0.05, Number(comp.props.ratio ?? 0.5));
      const nP1 = ctx.getNode(comp, 'p1');
      const nP2 = ctx.getNode(comp, 'p2');
      const nS1 = ctx.getNode(comp, 's1');
      const nS2 = ctx.getNode(comp, 's2');
      // Finite primary magnetizing resistance
      ctx.stampG(nP1, nP2, 1 / 500);
      const vp = ctx.getV(nP1) - ctx.getV(nP2);
      const vsTarget = vp * ratio;
      // Drive secondary via low-impedance dependent source referenced to s2
      const gOut = 1 / 2.0;
      ctx.stampG(nS1, nS2, gOut);
      ctx.stampI(nS2, nS1, vsTarget * gOut);
    },
    measure: (ctx, comp, termV) => {
      const ratio = Math.max(0.05, Number(comp.props.ratio ?? 0.5));
      const vp = (termV.p1 ?? 0) - (termV.p2 ?? 0);
      const vs = (termV.s1 ?? 0) - (termV.s2 ?? 0);
      const ip = vp / 500;
      const is = (vp * ratio - vs) / 2.0;
      ctx.addInjected(comp.id, 'p1', -ip);
      ctx.addInjected(comp.id, 'p2', ip);
      ctx.addInjected(comp.id, 's1', is);
      ctx.addInjected(comp.id, 's2', -is);
      return {
        voltageDrop: vs,
        current: is,
        power: vp * ip,
        branchCurrents: { Vpri: vp, Vsec: vs, Ip: ip, Is: is },
        operatingState: `Ratio 1:${ratio.toFixed(1)}`,
      };
    },
  },

  // ── 3. Switches & Protection ──
  switch: {
    stamp: (ctx, comp) => {
      const g = comp.props.closed ? 1 / 0.001 : 1e-12;
      ctx.stampG(ctx.getNode(comp, 'a'), ctx.getNode(comp, 'b'), g);
    },
    measure: (ctx, comp, termV) => {
      const closed = Boolean(comp.props.closed);
      const v = (termV.a ?? 0) - (termV.b ?? 0);
      const i = closed ? v / 0.001 : 0;
      ctx.addPowerDissipated(closed ? Math.max(0, v * i) : 0);
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return { voltageDrop: v, current: i, power: v * i, operatingState: closed ? 'Closed (ON)' : 'Open (OFF)' };
    },
  },
  push_button: {
    stamp: (ctx, comp) => COMPONENT_MODEL_REGISTRY.switch.stamp!(ctx, comp),
    measure: (ctx, comp, termV) => {
      const res = COMPONENT_MODEL_REGISTRY.switch.measure(ctx, comp, termV);
      return { ...res, operatingState: comp.props.closed ? 'Pressed' : 'Released' };
    },
  },
  spdt_switch: {
    stamp: (ctx, comp) => {
      const pos = String(comp.props.position ?? 'a');
      const nCom = ctx.getNode(comp, 'com');
      const nA = ctx.getNode(comp, 'a');
      const nB = ctx.getNode(comp, 'b');
      ctx.stampG(nCom, nA, pos === 'a' ? 1 / 0.001 : 1e-12);
      ctx.stampG(nCom, nB, pos === 'b' ? 1 / 0.001 : 1e-12);
    },
    measure: (ctx, comp, termV) => {
      const pos = String(comp.props.position ?? 'a');
      const targetV = pos === 'a' ? (termV.a ?? 0) : (termV.b ?? 0);
      const v = (termV.com ?? 0) - targetV;
      const i = v / 0.001;
      ctx.addInjected(comp.id, 'com', -i);
      ctx.addInjected(comp.id, pos === 'a' ? 'a' : 'b', i);
      return { voltageDrop: v, current: i, power: Math.abs(v * i), operatingState: `Routed → ${pos.toUpperCase()}` };
    },
  },
  relay: {
    stamp: (ctx, comp) => {
      const rc = Math.max(5, Number(comp.props.coilResistance ?? 100));
      const pickupA = (Number(comp.props.pickupMa ?? 30)) * 1e-3;
      const nC1 = ctx.getNode(comp, 'c1');
      const nC2 = ctx.getNode(comp, 'c2');
      ctx.stampG(nC1, nC2, 1 / rc);
      const iCoil = Math.abs(ctx.getV(nC1) - ctx.getV(nC2)) / rc;
      const energized = iCoil >= pickupA || Boolean(ctx.prevMem.relayClosed[comp.id] && iCoil >= pickupA * 0.7);
      ctx.stampG(ctx.getNode(comp, 's1'), ctx.getNode(comp, 's2'), energized ? 1 / 0.01 : 1e-12);
    },
    measure: (ctx, comp, termV) => {
      const rc = Math.max(5, Number(comp.props.coilResistance ?? 100));
      const pickupA = (Number(comp.props.pickupMa ?? 30)) * 1e-3;
      const vCoil = (termV.c1 ?? 0) - (termV.c2 ?? 0);
      const iCoil = vCoil / rc;
      const active = Math.abs(iCoil) >= pickupA;
      ctx.nextMem.relayClosed[comp.id] = active;
      const vCon = (termV.s1 ?? 0) - (termV.s2 ?? 0);
      const iCon = active ? vCon / 0.01 : 0;
      ctx.addPowerDissipated(Math.max(0, vCoil * iCoil + vCon * iCon));
      ctx.addInjected(comp.id, 'c1', -iCoil);
      ctx.addInjected(comp.id, 'c2', iCoil);
      ctx.addInjected(comp.id, 's1', -iCon);
      ctx.addInjected(comp.id, 's2', iCon);
      return {
        voltageDrop: vCoil,
        current: iCoil,
        power: vCoil * iCoil,
        relayActive: active,
        branchCurrents: { Icoil: iCoil, Icontact: iCon },
        operatingState: active ? 'Energized (Closed)' : 'Idle (Open)',
      };
    },
  },
  fuse: {
    stamp: (ctx, comp) => {
      const blown = Boolean(comp.props.blown) || Boolean(ctx.prevMem.blownFuses[comp.id]);
      ctx.stampG(ctx.getNode(comp, 'a'), ctx.getNode(comp, 'b'), blown ? 1e-12 : 1 / 0.05);
    },
    measure: (ctx, comp, termV) => {
      const ratedA = Math.max(0.005, (Number(comp.props.ratedCurrentMa ?? 500)) * 1e-3);
      let blown = Boolean(comp.props.blown) || Boolean(ctx.prevMem.blownFuses[comp.id]);
      const v = (termV.a ?? 0) - (termV.b ?? 0);
      const i = blown ? 0 : v / 0.05;
      if (!blown && Math.abs(i) > ratedA) {
        blown = true;
        ctx.nextMem.blownFuses[comp.id] = true;
        ctx.pushDiagnostic({
          code: 'FUSE_BLOWN',
          severity: 'warning',
          title: `${comp.label} tripped (${(Math.abs(i) * 1000).toFixed(0)} mA > ${(ratedA * 1000).toFixed(0)} mA)`,
          message: 'Fuse opened to protect the circuit. Toggle "Blown" OFF in Properties to replace it.',
          componentIds: [comp.id],
        });
      }
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return {
        voltageDrop: v,
        current: i,
        power: Math.abs(v * i),
        fuseBlown: blown,
        operatingState: blown ? 'BLOWN (Open)' : 'Intact',
      };
    },
  },
  circuit_breaker: makePlannedModel(),

  // ── 4. Semiconductors ──
  diode: {
    stamp: (ctx, comp) => {
      const nA = ctx.getNode(comp, 'a');
      const nK = ctx.getNode(comp, 'k');
      const vf = Number(comp.props.forwardVoltage) || 0.7;
      const d = evaluateDiode(Math.max(-20, Math.min(vf + 5, ctx.getV(nA) - ctx.getV(nK))), vf, 1.0);
      ctx.stampG(nA, nK, d.gd);
      ctx.stampI(nA, nK, d.ieq);
    },
    measure: (ctx, comp, termV) => {
      const v = (termV.a ?? 0) - (termV.k ?? 0);
      const vf = Number(comp.props.forwardVoltage) || 0.7;
      const d = evaluateDiode(v, vf, 1.0);
      const i = d.conducting ? Math.max(0, d.id) : d.id;
      const p = Math.max(0, v * i);
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'k', i);
      return { voltageDrop: v, current: i, power: p, operatingState: i > 1e-4 ? 'Forward biased' : 'Reverse / Off' };
    },
  },
  schottky_diode: {
    stamp: (ctx, comp) => COMPONENT_MODEL_REGISTRY.diode.stamp!(ctx, comp),
    measure: (ctx, comp, termV) => COMPONENT_MODEL_REGISTRY.diode.measure(ctx, comp, termV),
  },
  zener_diode: {
    stamp: (ctx, comp) => {
      const nA = ctx.getNode(comp, 'a');
      const nK = ctx.getNode(comp, 'k');
      const vf = Number(comp.props.forwardVoltage) || 0.7;
      const vz = Number(comp.props.zenerVoltage) || 5.1;
      const z = evaluateZener(Math.max(-vz - 5, Math.min(vf + 5, ctx.getV(nA) - ctx.getV(nK))), vf, vz);
      ctx.stampG(nA, nK, z.gd);
      ctx.stampI(nA, nK, z.ieq);
    },
    measure: (ctx, comp, termV) => {
      const v = (termV.a ?? 0) - (termV.k ?? 0);
      const vf = Number(comp.props.forwardVoltage) || 0.7;
      const vz = Number(comp.props.zenerVoltage) || 5.1;
      const z = evaluateZener(v, vf, vz);
      const p = Math.max(0, v * z.id);
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'a', -z.id);
      ctx.addInjected(comp.id, 'k', z.id);
      return {
        voltageDrop: v,
        current: z.id,
        power: p,
        operatingState: z.mode === 'breakdown' ? `Zener clamp (−${vz} V)` : z.mode === 'forward' ? 'Forward biased' : 'Blocking',
      };
    },
  },
  led: {
    stamp: (ctx, comp) => {
      const nA = ctx.getNode(comp, 'a');
      const nK = ctx.getNode(comp, 'k');
      const vf = Number(comp.props.forwardVoltage) || 2.0;
      const d = evaluateDiode(Math.max(-20, Math.min(vf + 5, ctx.getV(nA) - ctx.getV(nK))), vf, 2.5);
      ctx.stampG(nA, nK, d.gd);
      ctx.stampI(nA, nK, d.ieq);
    },
    measure: (ctx, comp, termV) => {
      const v = (termV.a ?? 0) - (termV.k ?? 0);
      const vf = Number(comp.props.forwardVoltage) || 2.0;
      const d = evaluateDiode(v, vf, 2.5);
      const i = d.conducting ? Math.max(0, d.id) : d.id;
      const p = Math.max(0, v * i);
      ctx.addPowerDissipated(p);
      const maxA = (Number(comp.props.maxCurrent) || 30) * 1e-3;
      const ledBrightness = i > 1e-5 ? Math.min(1.5, i / (maxA * 0.65)) : 0;
      const ledOvercurrent = i > maxA;
      if (ledOvercurrent) {
        ctx.pushDiagnostic({
          code: 'OVERCURRENT',
          severity: 'warning',
          title: `${comp.label} overcurrent (${(i * 1000).toFixed(1)} mA)`,
          message: `Calculated current exceeds the rated ${(maxA * 1000).toFixed(0)} mA maximum. Increase the series resistor value.`,
          componentIds: [comp.id],
        });
      }
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'k', i);
      return {
        voltageDrop: v,
        current: i,
        power: p,
        ledBrightness,
        ledOvercurrent,
        operatingState: i > 1e-4 ? 'Forward biased' : 'Off',
      };
    },
  },
  npn: {
    stamp: (ctx, comp) => {
      const nB = ctx.getNode(comp, 'b');
      const nC = ctx.getNode(comp, 'c');
      const nE = ctx.getNode(comp, 'e');
      const beta = Math.max(1, Number(comp.props.beta) || 100);
      const vbeOn = Number(comp.props.vbe) || 0.65;
      const vbe = ctx.getV(nB) - ctx.getV(nE);
      const vce = ctx.getV(nC) - ctx.getV(nE);
      const dBE = evaluateDiode(Math.max(-10, Math.min(vbeOn + 2, vbe)), vbeOn, 15);
      ctx.stampG(nB, nE, dBE.gd);
      ctx.stampI(nB, nE, dBE.ieq);
      const ib = Math.max(0, dBE.id);
      const icMax = beta * ib;
      const vSat = 0.2;
      if (ib > 1e-8 && vce > 0) {
        const satFactor = Math.tanh(vce / vSat);
        const gCE = (icMax * (1 - satFactor * satFactor)) / vSat + 1e-9;
        const ic = icMax * satFactor;
        ctx.stampG(nC, nE, gCE);
        ctx.stampI(nC, nE, ic - gCE * vce);
      } else if (ib > 1e-8) {
        ctx.stampG(nC, nE, 1e-6);
      } else {
        ctx.stampG(nC, nE, 1e-9);
      }
    },
    measure: (ctx, comp, termV) => {
      const beta = Math.max(1, Number(comp.props.beta) || 100);
      const vbeOn = Number(comp.props.vbe) || 0.65;
      const vbe = (termV.b ?? 0) - (termV.e ?? 0);
      const vce = (termV.c ?? 0) - (termV.e ?? 0);
      const dBE = evaluateDiode(vbe, vbeOn, 15);
      const ib = Math.max(0, dBE.id);
      const ic = ib > 1e-8 && vce > 0 ? beta * ib * Math.tanh(vce / 0.2) : 0;
      const ie = ib + ic;
      const p = Math.max(0, vce * ic + vbe * ib);
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'b', -ib);
      ctx.addInjected(comp.id, 'c', -ic);
      ctx.addInjected(comp.id, 'e', ie);
      return {
        voltageDrop: vce,
        current: ic,
        power: p,
        branchCurrents: { Ib: ib, Ic: ic, Ie: ie },
        operatingState: ib < 1e-6 ? 'Cutoff' : vce < 0.35 ? 'Saturation' : 'Active',
      };
    },
  },
  pnp: {
    stamp: (ctx, comp) => {
      const nB = ctx.getNode(comp, 'b');
      const nE = ctx.getNode(comp, 'e');
      const nC = ctx.getNode(comp, 'c');
      const beta = Math.max(1, Number(comp.props.beta) || 100);
      const vebOn = Number(comp.props.veb) || 0.65;
      const veb = ctx.getV(nE) - ctx.getV(nB);
      const vec = ctx.getV(nE) - ctx.getV(nC);
      const dEB = evaluateDiode(Math.max(-10, Math.min(vebOn + 2, veb)), vebOn, 15);
      ctx.stampG(nE, nB, dEB.gd);
      ctx.stampI(nE, nB, dEB.ieq);
      const ib = Math.max(0, dEB.id);
      const icMax = beta * ib;
      const vSat = 0.2;
      if (ib > 1e-8 && vec > 0) {
        const satFactor = Math.tanh(vec / vSat);
        const gEC = (icMax * (1 - satFactor * satFactor)) / vSat + 1e-9;
        const ic = icMax * satFactor;
        ctx.stampG(nE, nC, gEC);
        ctx.stampI(nE, nC, ic - gEC * vec);
      } else {
        ctx.stampG(nE, nC, 1e-9);
      }
    },
    measure: (ctx, comp, termV) => {
      const beta = Math.max(1, Number(comp.props.beta) || 100);
      const vebOn = Number(comp.props.veb) || 0.65;
      const veb = (termV.e ?? 0) - (termV.b ?? 0);
      const vec = (termV.e ?? 0) - (termV.c ?? 0);
      const dEB = evaluateDiode(veb, vebOn, 15);
      const ib = Math.max(0, dEB.id);
      const ic = ib > 1e-8 && vec > 0 ? beta * ib * Math.tanh(vec / 0.2) : 0;
      const ie = ib + ic;
      const p = Math.max(0, vec * ic + veb * ib);
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'e', -ie);
      ctx.addInjected(comp.id, 'b', ib);
      ctx.addInjected(comp.id, 'c', ic);
      return {
        voltageDrop: vec,
        current: ic,
        power: p,
        branchCurrents: { Ib: ib, Ic: ic, Ie: ie },
        operatingState: ib < 1e-6 ? 'Cutoff' : vec < 0.35 ? 'Saturation' : 'Active',
      };
    },
  },
  mosfet: {
    stamp: (ctx, comp) => {
      const nG = ctx.getNode(comp, 'g');
      const nD = ctx.getNode(comp, 'd');
      const nS = ctx.getNode(comp, 's');
      const vth = Number(comp.props.vth) || 2.0;
      const kp = Math.max(1e-5, Number(comp.props.kp) || 0.05);
      const vgs = ctx.getV(nG) - ctx.getV(nS);
      const vds = ctx.getV(nD) - ctx.getV(nS);
      ctx.stampG(nG, nS, 1e-12);
      if (vgs <= vth || vds <= 0) {
        ctx.stampG(nD, nS, 1e-9);
      } else {
        const vov = vgs - vth;
        let id = 0;
        let gds = 1e-9;
        if (vds < vov) {
          id = kp * (vov * vds - 0.5 * vds * vds);
          gds = Math.max(1e-6, kp * (vov - vds));
        } else {
          id = 0.5 * kp * vov * vov * (1 + 0.02 * (vds - vov));
          gds = Math.max(1e-6, 0.01 * kp * vov * vov);
        }
        ctx.stampG(nD, nS, gds);
        ctx.stampI(nD, nS, id - gds * vds);
      }
    },
    measure: (ctx, comp, termV) => {
      const vth = Number(comp.props.vth) || 2.0;
      const kp = Math.max(1e-5, Number(comp.props.kp) || 0.05);
      const vgs = (termV.g ?? 0) - (termV.s ?? 0);
      const vds = (termV.d ?? 0) - (termV.s ?? 0);
      let id = 0;
      let state = 'Cutoff';
      if (vgs > vth && vds > 0) {
        const vov = vgs - vth;
        if (vds < vov) {
          id = kp * (vov * vds - 0.5 * vds * vds);
          state = 'Linear (Triode)';
        } else {
          id = 0.5 * kp * vov * vov * (1 + 0.02 * (vds - vov));
          state = 'Saturation';
        }
      }
      const p = Math.max(0, vds * id);
      ctx.addPowerDissipated(p);
      ctx.addInjected(comp.id, 'd', -id);
      ctx.addInjected(comp.id, 's', id);
      return { voltageDrop: vds, current: id, power: p, branchCurrents: { Id: id, Ig: 0, Vgs: vgs }, operatingState: state };
    },
  },
  scr: makePlannedModel(),

  // ── 5. Analog ICs ──
  opamp: {
    stamp: (ctx, comp) => {
      const nInv = ctx.getNode(comp, 'inv');
      const nNonInv = ctx.getNode(comp, 'noninv');
      const nOut = ctx.getNode(comp, 'out');
      const gain = Math.max(10, Number(comp.props.gain) || 10000);
      const rail = Math.max(1, Number(comp.props.railVoltage) || 12);
      ctx.stampG(nInv, nNonInv, 1e-9);
      const vDiff = ctx.getV(nNonInv) - ctx.getV(nInv);
      const vTarget = rail * Math.tanh((gain * vDiff) / rail);
      const sech2 = 1 - Math.pow(vTarget / rail, 2);
      const effGain = gain * Math.max(0, sech2);
      ctx.stampControlledOut(
        nOut,
        vTarget,
        20,
        [
          { node: nNonInv, coeff: -effGain },
          { node: nInv, coeff: effGain },
        ],
        vDiff * effGain
      );
    },
    measure: (ctx, comp, termV) => {
      const gain = Math.max(10, Number(comp.props.gain) || 10000);
      const rail = Math.max(1, Number(comp.props.railVoltage) || 12);
      const vDiff = (termV.noninv ?? 0) - (termV.inv ?? 0);
      const vTarget = rail * Math.tanh((gain * vDiff) / rail);
      const vOut = termV.out ?? 0;
      const iOut = (vTarget - vOut) / 20;
      ctx.addInjected(comp.id, 'out', iOut);
      return {
        voltageDrop: vOut,
        current: iOut,
        power: Math.abs(vOut * iOut),
        operatingState: Math.abs(vOut) > rail * 0.96 ? 'Rail saturated' : 'Linear',
      };
    },
  },
  comparator: {
    stamp: (ctx, comp) => {
      const nP = ctx.getNode(comp, 'noninv');
      const nN = ctx.getNode(comp, 'inv');
      const nOut = ctx.getNode(comp, 'out');
      const highV = Number(comp.props.highVoltage ?? 5);
      ctx.stampG(nP, nN, 1e-9);
      const vTarget = ctx.getV(nP) > ctx.getV(nN) ? highV : 0;
      ctx.stampControlledOut(nOut, vTarget, 25);
    },
    measure: (ctx, comp, termV) => {
      const highV = Number(comp.props.highVoltage ?? 5);
      const isHigh = (termV.noninv ?? 0) > (termV.inv ?? 0);
      const vTarget = isHigh ? highV : 0;
      const iOut = (vTarget - (termV.out ?? 0)) / 25;
      ctx.addInjected(comp.id, 'out', iOut);
      return {
        voltageDrop: termV.out ?? 0,
        current: iOut,
        power: Math.abs((vTarget - (termV.out ?? 0)) * iOut),
        operatingState: isHigh ? `HIGH (${highV.toFixed(1)} V)` : 'LOW (0 V)',
      };
    },
  },
  regulator_7805: {
    stamp: (ctx, comp) => {
      const nIn = ctx.getNode(comp, 'in');
      const nGnd = ctx.getNode(comp, 'gnd');
      const nOut = ctx.getNode(comp, 'out');
      const vReg = Number(comp.props.targetVoltage ?? 5);
      ctx.stampG(nIn, nGnd, 1e-4); // quiescent draw
      const vIn = ctx.getV(nIn) - ctx.getV(nGnd);
      const vTarget = vIn >= vReg + 2 ? vReg : Math.max(0, vIn - 2);
      ctx.stampControlledOut(nOut, vTarget, 1.0);
    },
    measure: (ctx, comp, termV) => {
      const vReg = Number(comp.props.targetVoltage ?? 5);
      const vIn = (termV.in ?? 0) - (termV.gnd ?? 0);
      const vTarget = vIn >= vReg + 2 ? vReg : Math.max(0, vIn - 2);
      const vOut = termV.out ?? 0;
      const iOut = (vTarget - vOut) / 1.0;
      ctx.addInjected(comp.id, 'out', iOut);
      return {
        voltageDrop: vOut,
        current: iOut,
        power: Math.abs((vIn - vOut) * iOut),
        operatingState: vIn >= vReg + 2 ? `Regulated ${vReg.toFixed(1)} V` : 'Dropout / Low Vin',
      };
    },
  },
  timer_555: {
    stamp: (ctx, comp) => {
      const vcc = ctx.getV(ctx.getNode(comp, 'vcc')) - ctx.getV(ctx.getNode(comp, 'gnd'));
      const freq = Number(comp.props.frequency ?? 2);
      const duty = Number(comp.props.duty ?? 50);
      ctx.stampG(ctx.getNode(comp, 'vcc'), ctx.getNode(comp, 'gnd'), 1 / 500);
      const vOut = vcc > 2.5 ? evalSquareWave(ctx.time, freq, duty, 0, Math.min(vcc, 12)) : 0;
      ctx.stampControlledOut(ctx.getNode(comp, 'out'), vOut, 25);
    },
    measure: (ctx, comp, termV) => {
      const vcc = (termV.vcc ?? 0) - (termV.gnd ?? 0);
      const freq = Number(comp.props.frequency ?? 2);
      const duty = Number(comp.props.duty ?? 50);
      const vTarget = vcc > 2.5 ? evalSquareWave(ctx.time, freq, duty, 0, Math.min(vcc, 12)) : 0;
      const iOut = (vTarget - (termV.out ?? 0)) / 25;
      ctx.addInjected(comp.id, 'out', iOut);
      return {
        voltageDrop: termV.out ?? 0,
        current: iOut,
        power: Math.abs((termV.out ?? 0) * iOut),
        operatingState: vcc <= 2.5 ? 'Unpowered' : vTarget > 1 ? 'OUT HIGH' : 'OUT LOW',
      };
    },
  },
  instrumentation_amp: makePlannedModel(),

  // ── 6. Digital & Displays ──
  logic_gate: {
    stamp: (ctx, comp) => {
      const kind = (String(comp.props.gateType) || 'AND') as LogicGateKind;
      const highV = Number(comp.props.highVoltage) || 5;
      const thresh = Number(comp.props.threshold) || 2.5;
      const aHigh = ctx.getV(ctx.getNode(comp, 'inA')) >= thresh;
      const bHigh = kind === 'NOT' ? false : ctx.getV(ctx.getNode(comp, 'inB')) >= thresh;
      const outHigh = evalLogicGate(kind, aHigh, bHigh);
      ctx.stampControlledOut(ctx.getNode(comp, 'out'), outHigh ? highV : 0, 25);
    },
    measure: (ctx, comp, termV) => {
      const kind = (String(comp.props.gateType) || 'AND') as LogicGateKind;
      const highV = Number(comp.props.highVoltage) || 5;
      const thresh = Number(comp.props.threshold) || 2.5;
      const aHigh = (termV.inA ?? 0) >= thresh;
      const bHigh = kind === 'NOT' ? false : (termV.inB ?? 0) >= thresh;
      const outHigh = evalLogicGate(kind, aHigh, bHigh);
      const vTarget = outHigh ? highV : 0;
      const iOut = (vTarget - (termV.out ?? 0)) / 25;
      ctx.addInjected(comp.id, 'out', iOut);
      return {
        voltageDrop: termV.out ?? 0,
        current: iOut,
        power: Math.abs((vTarget - (termV.out ?? 0)) * iOut),
        operatingState: outHigh ? `HIGH (${highV.toFixed(1)} V)` : 'LOW (0 V)',
      };
    },
  },
  d_flipflop: {
    stamp: (ctx, comp) => {
      const highV = Number(comp.props.highVoltage ?? 5);
      const thresh = Number(comp.props.threshold ?? 2.5);
      const clkHigh = ctx.getV(ctx.getNode(comp, 'clk')) >= thresh;
      const wasClkHigh = Boolean(ctx.prevMem.prevClockHigh[comp.id]);
      const prevQ = Boolean(ctx.prevMem.ffState[comp.id]);
      const storedD = ctx.prevMem.prevDHigh?.[comp.id];
      let q = prevQ;
      if (clkHigh && !wasClkHigh) {
        q = storedD !== undefined ? storedD : ctx.getV(ctx.getNode(comp, 'd')) >= thresh;
      }
      ctx.stampControlledOut(ctx.getNode(comp, 'q'), q ? highV : 0, 25);
      ctx.stampControlledOut(ctx.getNode(comp, 'qn'), q ? 0 : highV, 25);
    },
    measure: (ctx, comp, termV) => {
      const highV = Number(comp.props.highVoltage ?? 5);
      const thresh = Number(comp.props.threshold ?? 2.5);
      const clkHigh = (termV.clk ?? 0) >= thresh;
      const wasClkHigh = Boolean(ctx.prevMem.prevClockHigh[comp.id]);
      const prevQ = Boolean(ctx.prevMem.ffState[comp.id]);
      const storedD = ctx.prevMem.prevDHigh?.[comp.id];
      let q = prevQ;
      if (clkHigh && !wasClkHigh) {
        q = storedD !== undefined ? storedD : (termV.d ?? 0) >= thresh;
      }
      ctx.nextMem.prevClockHigh[comp.id] = clkHigh;
      ctx.nextMem.ffState[comp.id] = q;
      if (!ctx.nextMem.prevDHigh) ctx.nextMem.prevDHigh = {};
      ctx.nextMem.prevDHigh[comp.id] = (termV.d ?? 0) >= thresh;
      const iq = ((q ? highV : 0) - (termV.q ?? 0)) / 25;
      const iqn = ((q ? 0 : highV) - (termV.qn ?? 0)) / 25;
      ctx.addInjected(comp.id, 'q', iq);
      ctx.addInjected(comp.id, 'qn', iqn);
      return {
        voltageDrop: termV.q ?? 0,
        current: iq,
        power: 0,
        operatingState: `Q = ${q ? 1 : 0} · Q̄ = ${q ? 0 : 1}`,
      };
    },
  },
  counter_4bit: makePlannedModel(),
  seven_seg: {
    stamp: (ctx, comp) => {
      const gnd = ctx.getNode(comp, 'gnd');
      for (const pin of ['a', 'b', 'c', 'd']) {
        ctx.stampG(ctx.getNode(comp, pin), gnd, 1 / 10000);
      }
    },
    measure: (_ctx, comp, termV) => {
      const segments = decodeSevenSeg(comp, termV);
      const activeCount = Object.values(segments).filter(Boolean).length;
      return {
        voltageDrop: termV.a ?? 0,
        current: activeCount * 0.005,
        power: activeCount * 0.01,
        segments,
        operatingState: `${activeCount} seg ON`,
      };
    },
  },
  lcd_16x2: makePlannedModel(),
  logic_probe: {
    measure: (_ctx, comp, termV) => {
      const th = Number(comp.props.threshold ?? 2.5);
      const v = termV.in ?? 0;
      const isHigh = v >= th;
      return {
        voltageDrop: v,
        current: 0,
        power: 0,
        logicChannels: { IN: isHigh ? 1 : 0 },
        operatingState: isHigh ? 'LOGIC 1 (HIGH)' : 'LOGIC 0 (LOW)',
      };
    },
  },
  clock_gen: {
    measure: (ctx, comp, termV) => {
      const v = termV.out ?? 0;
      const i = ctx.getVsCurrent(comp.id, 'clk');
      ctx.addInjected(comp.id, 'out', i);
      const high = Number(comp.props.highVoltage ?? 5);
      return {
        voltageDrop: v,
        current: i,
        power: Math.abs(v * i),
        operatingState: v >= high * 0.5 ? 'CLK HIGH (1)' : 'CLK LOW (0)',
      };
    },
  },
  arduino: {
    measure: (ctx, comp, termV) => {
      const i5v = ctx.getVsCurrent(comp.id, '5v');
      const i13 = ctx.getVsCurrent(comp.id, 'd13');
      const i2 = ctx.getVsCurrent(comp.id, 'd2');
      const i3 = ctx.getVsCurrent(comp.id, 'd3');
      const iTot = i5v + i13 + i2 + i3;
      ctx.addPowerSupplied(Math.max(0, 5 * i5v) + Math.max(0, (termV.d13 ?? 0) * i13) + Math.max(0, (termV.d2 ?? 0) * i2) + Math.max(0, (termV.d3 ?? 0) * i3));
      ctx.addTotalCurrent(Math.abs(iTot));
      ctx.addInjected(comp.id, '5v', i5v);
      ctx.addInjected(comp.id, 'd13', i13);
      ctx.addInjected(comp.id, 'd2', i2);
      ctx.addInjected(comp.id, 'd3', i3);
      ctx.addInjected(comp.id, 'gnd', -iTot);
      return {
        voltageDrop: 5.0,
        current: iTot,
        power: -5.0 * iTot,
        branchCurrents: { I5V: i5v, D13: i13, D2: i2, D3: i3 },
        operatingState: 'Powered (5 V)',
      };
    },
  },

  // ── 7. Loads & Motors ──
  lamp: makeSimpleResistorModel(
    (c) => Number(c.props.resistance) || 120,
    (_v, _i, p, c) => {
      const rated = Math.max(0.05, Number(c.props.ratedPower) || 1.0);
      const brightness = Math.min(1.4, Math.max(0, p / rated));
      return {
        lampBrightness: brightness,
        operatingState: brightness > 0.04 ? `Lit (${Math.min(100, Math.round(brightness * 100))}%)` : 'Off',
      };
    }
  ),
  dc_motor: makeSimpleResistorModel(
    (c) => Number(c.props.resistance) || 45,
    (v, _i, _p, c) => {
      const kv = Number(c.props.kv) || 150;
      const rpm = Math.round(Math.abs(v) * kv);
      return {
        motorRpm: rpm,
        operatingState: rpm > 10 ? `${rpm} RPM` : 'Stopped',
      };
    }
  ),
  buzzer: makeSimpleResistorModel(
    (c) => Number(c.props.resistance) || 250,
    (_v, i, _p, c) => {
      const thA = (Number(c.props.minCurrentMa) || 2) * 1e-3;
      const active = Math.abs(i) >= thA;
      return {
        buzzerActive: active,
        operatingState: active ? 'Sounding' : 'Silent',
      };
    }
  ),
  servo_motor: makePlannedModel(),

  // ── 8. Instruments ──
  multimeter: {
    stamp: (ctx, comp) => {
      const mode = String(comp.props.mode ?? 'V') as MultimeterMode;
      const r = mode === 'A' ? 0.001 : mode === 'R' ? 1e7 : mode === 'W' ? 0.01 : 1e7;
      ctx.stampG(ctx.getNode(comp, 'pos'), ctx.getNode(comp, 'neg'), 1 / r);
    },
    measure: (ctx, comp, termV) => {
      const mode = String(comp.props.mode ?? 'V') as MultimeterMode;
      const r = mode === 'A' ? 0.001 : mode === 'R' ? 1e7 : mode === 'W' ? 0.01 : 1e7;
      const v = (termV.pos ?? 0) - (termV.neg ?? 0);
      const i = v / r;
      const p = v * i;
      ctx.addInjected(comp.id, 'pos', -i);
      ctx.addInjected(comp.id, 'neg', i);
      let meterReading = formatVoltage(v);
      let reportedPower = p;
      if (mode === 'A') meterReading = formatCurrent(Math.abs(i));
      else if (mode === 'W') {
        reportedPower = Math.abs((termV.neg ?? 0) * i);
        meterReading = formatPower(reportedPower);
      } else if (mode === 'R') {
        meterReading = Math.abs(i) > 1e-9 ? formatResistance(Math.abs(v / i)) : 'OL';
      }
      return {
        voltageDrop: v,
        current: i,
        power: reportedPower,
        meterMode: mode,
        meterReading,
        operatingState: `${mode} mode · ${meterReading}`,
      };
    },
  },
  oscilloscope_probe: {
    measure: (_ctx, comp, termV) => {
      const v = termV.in ?? 0;
      return {
        voltageDrop: v,
        current: 0,
        power: 0,
        operatingState: `${String(comp.props.channelName ?? 'CH1')} · ${formatVoltage(v)}`,
      };
    },
  },
  logic_analyzer: {
    measure: (_ctx, comp, termV) => {
      const th = Number(comp.props.threshold ?? 2.5);
      const logicChannels: Record<string, 0 | 1> = {
        CH0: (termV.ch0 ?? 0) >= th ? 1 : 0,
        CH1: (termV.ch1 ?? 0) >= th ? 1 : 0,
        CH2: (termV.ch2 ?? 0) >= th ? 1 : 0,
        CH3: (termV.ch3 ?? 0) >= th ? 1 : 0,
      };
      return {
        voltageDrop: termV.ch0 ?? 0,
        current: 0,
        power: 0,
        logicChannels,
        operatingState: `${logicChannels.CH0}${logicChannels.CH1}${logicChannels.CH2}${logicChannels.CH3}`,
      };
    },
  },
  wattmeter: {
    stamp: (ctx, comp) => {
      const R = Math.max(0.001, Number(comp.props.shuntResistance) || 0.01);
      ctx.stampG(ctx.getNode(comp, 'a'), ctx.getNode(comp, 'b'), 1 / R);
    },
    measure: (ctx, comp, termV) => {
      const R = Math.max(0.001, Number(comp.props.shuntResistance) || 0.01);
      const vDrop = (termV.a ?? 0) - (termV.b ?? 0);
      const i = vDrop / R;
      const pShunt = Math.max(0, vDrop * i);
      const vLoad = termV.b ?? 0;
      const pLoad = Math.abs(vLoad * i);
      ctx.addPowerDissipated(pShunt);
      ctx.addInjected(comp.id, 'a', -i);
      ctx.addInjected(comp.id, 'b', i);
      return {
        voltageDrop: vLoad,
        current: i,
        power: pLoad,
        meterReading: formatPower(pLoad),
        operatingState: `${formatPower(pLoad)} (${formatCurrent(Math.abs(i))}, ${formatVoltage(vLoad)})`,
      };
    },
  },
};

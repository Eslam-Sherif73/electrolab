import {
  COMPONENT_DEFINITIONS,
  createComponentInstance,
  getComponentTerminals,
  isComponentType,
} from './components';
import type {
  CircuitState,
  ComponentType,
  Rotation,
  SimulationResult,
} from './types';

export type AiMode = 'tutor' | 'designer' | 'analyzer' | 'troubleshooter';

export type AiModelId = 'gemini-helium' | 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type AiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface AiFinding {
  severity: 'error' | 'warning' | 'info' | 'tip';
  title: string;
  detail: string;
  source: 'engine' | 'ai_suggestion';
}

export interface AiBlueprintComponent {
  ref: string;
  type: ComponentType;
  label?: string;
  x: number;
  y: number;
  rotation?: Rotation;
  props?: Array<{ key: string; value: string | number | boolean }>;
}

export interface AiBlueprintWire {
  fromRef: string;
  fromTerminal: string;
  toRef: string;
  toTerminal: string;
}

export interface AiCircuitBlueprint {
  replaceWorkspace: boolean;
  simMode: 'dc' | 'transient';
  components: AiBlueprintComponent[];
  wires: AiBlueprintWire[];
}

export interface AiProposedAction {
  id: string;
  type:
    | 'add_component'
    | 'update_prop'
    | 'delete_component'
    | 'toggle_switch'
    | 'run_analysis'
    | 'build_circuit';
  label: string;
  reason: string;
  componentId?: string;
  componentType?: ComponentType;
  propKey?: string;
  propValue?: string | number | boolean;
  x?: number;
  y?: number;
  rotation?: Rotation;
  circuitBlueprint?: AiCircuitBlueprint;
  status?: 'pending' | 'applied' | 'dismissed';
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  mode?: AiMode;
  model?: string;
  findings?: AiFinding[];
  proposedActions?: AiProposedAction[];
  isError?: boolean;
  errorCode?: string;
}

export interface AiThread {
  id: string;
  title: string;
  updatedAt: string;
  mode: AiMode;
  messages: AiMessage[];
}

export interface AiSettings {
  model: AiModelId;
  thinkingLevel: AiThinkingLevel;
}

export interface CircuitSnapshot {
  projectName: string;
  componentCount: number;
  wireCount: number;
  powerSources: Array<{ id: string; label: string; type: string; props: Record<string, string | number | boolean> }>;
  components: Array<{
    id: string;
    label: string;
    type: ComponentType;
    name: string;
    nameAr: string;
    support: 'full' | 'partial' | 'planned';
    x: number;
    y: number;
    rotation: number;
    props: Record<string, string | number | boolean>;
    terminals: Array<{ id: string; label: string; role?: string }>;
  }>;
  wires: Array<{
    id: string;
    from: string;
    to: string;
    voltage?: number;
    current?: number;
    isShorted?: boolean;
  }>;
  simulation: {
    status: string;
    mode: string;
    time: number;
    ok: boolean;
    totalPowerSuppliedW: number;
    totalPowerDissipatedW: number;
    totalCurrentA: number;
    equivalentResistanceOhm: number | null;
    kclResidual: number;
    nodeVoltages: Record<string, number>;
    componentResults: Record<
      string,
      {
        voltageDropV: number;
        currentA: number;
        powerW: number;
        operatingState?: string;
        meterReading?: string;
        logicChannels?: Record<string, 0 | 1>;
        fuseBlown?: boolean;
        relayActive?: boolean;
        motorRpm?: number;
        ledOvercurrent?: boolean;
        terminalVoltages: Record<string, number>;
      }
    >;
    diagnostics: Array<{
      code: string;
      severity: string;
      title: string;
      message: string;
      componentIds?: string[];
    }>;
  } | null;
}

export const AI_MODELS: Array<{ id: AiModelId; label: string; labelAr: string; hint: string }> = [
  { id: 'gemini-helium', label: 'Gemini Helium', labelAr: 'متوازن وسريع', hint: 'Default · balanced speed & accuracy' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', labelAr: 'تحليل هندسي عميق', hint: 'Deeper circuit & math reasoning' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', labelAr: 'أسرع استجابة', hint: 'Lowest latency replies' },
];

export const AI_MODES: Array<{ id: AiMode; label: string; labelAr: string; hint: string }> = [
  { id: 'tutor', label: 'Tutor', labelAr: 'المعلم', hint: 'Learn electronics step by step' },
  { id: 'designer', label: 'Designer', labelAr: 'المصمم', hint: 'Design circuits & calculate values' },
  { id: 'analyzer', label: 'Analyzer', labelAr: 'المحلل', hint: 'Audit live circuit & MNA results' },
  { id: 'troubleshooter', label: 'Debug', labelAr: 'استكشاف الأخطاء', hint: 'Diagnose faults & propose fixes' },
];

const CHATS_STORAGE_KEY = 'electrolab_ai_chats_v1';
const SETTINGS_STORAGE_KEY = 'electrolab_ai_settings_v1';

function roundVal(n: number, digits = 5): number {
  if (!Number.isFinite(n)) return 0;
  const f = Math.pow(10, digits);
  return Math.round(n * f) / f;
}

/**
 * Builds a clean, accurate JSON snapshot of the active circuit and real MNA solver results
 * for safe inspection by the ELECTRO AI backend proxy.
 */
export function buildCircuitSnapshot(
  projectName: string,
  circuit: CircuitState,
  simulation: SimulationResult | null
): CircuitSnapshot {
  const powerTypes = new Set<ComponentType>([
    'battery',
    'dc_source',
    'ac_source',
    'current_source',
    'pulse_source',
    'vcc_rail',
    'clock_gen',
    'arduino',
  ]);

  const components = circuit.components.map((comp) => {
    const def = COMPONENT_DEFINITIONS[comp.type];
    const terminals = getComponentTerminals(comp).map((t) => ({
      id: t.id,
      label: t.label,
      role: t.role,
    }));
    return {
      id: comp.id,
      label: comp.label,
      type: comp.type,
      name: def.name,
      nameAr: def.nameAr,
      support: def.support,
      x: comp.x,
      y: comp.y,
      rotation: comp.rotation,
      props: { ...comp.props },
      terminals,
    };
  });

  const powerSources = components
    .filter((c) => powerTypes.has(c.type))
    .map((c) => ({ id: c.id, label: c.label, type: c.type, props: c.props }));

  const wires = circuit.wires.map((w) => {
    const wr = simulation?.wires[w.id];
    return {
      id: w.id,
      from: `${w.from.componentId}.${w.from.terminalId}`,
      to: `${w.to.componentId}.${w.to.terminalId}`,
      voltage: wr ? roundVal(wr.voltage, 4) : undefined,
      current: wr ? roundVal(wr.current, 6) : undefined,
      isShorted: wr?.isShorted,
    };
  });

  let simSummary: CircuitSnapshot['simulation'] = null;
  if (simulation) {
    const nodeVoltages: Record<string, number> = {};
    for (const [k, v] of Object.entries(simulation.nodeVoltages)) {
      nodeVoltages[k === '0' ? 'GND' : `N${k}`] = roundVal(v, 4);
    }

    const componentResults: NonNullable<CircuitSnapshot['simulation']>['componentResults'] = {};
    for (const [compId, r] of Object.entries(simulation.components)) {
      const termV: Record<string, number> = {};
      for (const [tk, tv] of Object.entries(r.terminalVoltages)) {
        termV[tk] = roundVal(tv, 4);
      }
      componentResults[compId] = {
        voltageDropV: roundVal(r.voltageDrop, 4),
        currentA: roundVal(r.current, 6),
        powerW: roundVal(r.power, 6),
        operatingState: r.operatingState,
        meterReading: r.meterReading,
        logicChannels: r.logicChannels,
        fuseBlown: r.fuseBlown,
        relayActive: r.relayActive,
        motorRpm: r.motorRpm,
        ledOvercurrent: r.ledOvercurrent,
        terminalVoltages: termV,
      };
    }

    simSummary = {
      status: simulation.status,
      mode: simulation.mode,
      time: roundVal(simulation.time, 4),
      ok: simulation.ok,
      totalPowerSuppliedW: roundVal(simulation.totalPowerSupplied, 6),
      totalPowerDissipatedW: roundVal(simulation.totalPowerDissipated, 6),
      totalCurrentA: roundVal(simulation.totalCurrent, 6),
      equivalentResistanceOhm:
        simulation.equivalentResistance !== null
          ? roundVal(simulation.equivalentResistance, 3)
          : null,
      kclResidual: simulation.kclResidual,
      nodeVoltages,
      componentResults,
      diagnostics: simulation.diagnostics.map((d) => ({
        code: d.code,
        severity: d.severity,
        title: d.title,
        message: d.message,
        componentIds: d.componentIds,
      })),
    };
  }

  return {
    projectName,
    componentCount: components.length,
    wireCount: wires.length,
    powerSources,
    components,
    wires,
    simulation: simSummary,
  };
}

function coerceComponentProp(
  compType: ComponentType,
  key: string,
  val: string | number | boolean
): { ok: true; value: string | number | boolean } | { ok: false } {
  const def = COMPONENT_DEFINITIONS[compType];
  const propMeta = def.properties.find((p) => p.key === key);
  if (!propMeta) {
    // Allow known default props cleanly
    if (Object.prototype.hasOwnProperty.call(def.defaultProps, key)) {
      return { ok: true, value: val };
    }
    return { ok: false };
  }
  if (propMeta.type === 'number') {
    const n = Number(val);
    if (!Number.isFinite(n)) return { ok: false };
    const min = propMeta.min ?? -Infinity;
    const max = propMeta.max ?? Infinity;
    return { ok: true, value: Math.max(min, Math.min(max, n)) };
  }
  if (propMeta.type === 'boolean') {
    return { ok: true, value: val === true || val === 'true' };
  }
  if (propMeta.type === 'select' && propMeta.options) {
    const s = String(val);
    const match = propMeta.options.find(
      (o) => String(o.value).toLowerCase() === s.toLowerCase()
    );
    return { ok: true, value: match ? match.value : propMeta.options[0].value };
  }
  return { ok: true, value: String(val).slice(0, 60) };
}

/**
 * Pure validator & builder for a complete AI-proposed circuit blueprint (components + wires).
 * Never mutates the input circuit; validates every component type, prop range, and terminal ID.
 */
export function applyCircuitBlueprint(
  currentCircuit: CircuitState,
  blueprint: AiCircuitBlueprint
): {
  ok: boolean;
  nextCircuit: CircuitState;
  summary: string;
  addedComponents: number;
  addedWires: number;
  simMode: 'dc' | 'transient';
} {
  if (!blueprint || !Array.isArray(blueprint.components) || blueprint.components.length === 0) {
    return {
      ok: false,
      nextCircuit: currentCircuit,
      summary: 'Blueprint contains no valid components.',
      addedComponents: 0,
      addedWires: 0,
      simMode: 'dc',
    };
  }

  const baseComponents = blueprint.replaceWorkspace ? [] : [...currentCircuit.components];
  const baseWires = blueprint.replaceWorkspace ? [] : [...currentCircuit.wires];

  // If appending beside existing components, shift X to the right so nothing overlaps
  let offsetX = 0;
  if (!blueprint.replaceWorkspace && baseComponents.length > 0) {
    const maxExistingX = Math.max(...baseComponents.map((c) => c.x));
    const minNewX = Math.min(...blueprint.components.map((c) => (Number.isFinite(c.x) ? c.x : 0)));
    offsetX = Math.round((maxExistingX + 200 - minNewX) / 20) * 20;
  }

  const refToComp = new Map<string, CircuitState['components'][number]>();
  const createdComponents: CircuitState['components'] = [];
  const existingPool = [...baseComponents];

  for (const item of blueprint.components.slice(0, 24)) {
    if (!item || !isComponentType(item.type)) continue;
    const ref = String(item.ref ?? '').trim();
    if (!ref || refToComp.has(ref)) continue;

    const overrides: Record<string, string | number | boolean> = {};
    if (Array.isArray(item.props)) {
      for (const kv of item.props) {
        if (!kv || typeof kv.key !== 'string') continue;
        const coerced = coerceComponentProp(item.type, kv.key, kv.value);
        if (coerced.ok) overrides[kv.key] = coerced.value;
      }
    }

    const xRaw = Number.isFinite(item.x) ? item.x + offsetX : offsetX;
    const yRaw = Number.isFinite(item.y) ? item.y : 0;
    const rot: Rotation =
      item.rotation === 90 || item.rotation === 180 || item.rotation === 270 ? item.rotation : 0;

    // Ensure unique label inside the workspace
    let customLabel: string | undefined;
    if (typeof item.label === 'string' && item.label.trim()) {
      const candidate = item.label.trim().slice(0, 12);
      if (!existingPool.some((c) => c.label === candidate)) {
        customLabel = candidate;
      }
    }

    const inst = createComponentInstance(
      item.type,
      Math.round(xRaw / 20) * 20,
      Math.round(yRaw / 20) * 20,
      existingPool,
      undefined,
      rot,
      Object.keys(overrides).length > 0 ? overrides : undefined,
      customLabel
    );
    existingPool.push(inst);
    createdComponents.push(inst);
    refToComp.set(ref, inst);
  }

  if (createdComponents.length === 0) {
    return {
      ok: false,
      nextCircuit: currentCircuit,
      summary: 'No valid simulated components found in blueprint.',
      addedComponents: 0,
      addedWires: 0,
      simMode: 'dc',
    };
  }

  const seenWires = new Set<string>();
  const createdWires: CircuitState['wires'] = [];

  for (const w of (blueprint.wires ?? []).slice(0, 40)) {
    const fromComp = refToComp.get(w.fromRef);
    const toComp = refToComp.get(w.toRef);
    if (!fromComp || !toComp) continue;

    const fromTerms = getComponentTerminals(fromComp);
    const toTerms = getComponentTerminals(toComp);
    const validFrom = fromTerms.find(
      (t) => t.id === w.fromTerminal || t.id.toLowerCase() === String(w.fromTerminal).toLowerCase()
    );
    const validTo = toTerms.find(
      (t) => t.id === w.toTerminal || t.id.toLowerCase() === String(w.toTerminal).toLowerCase()
    );
    if (!validFrom || !validTo) continue;
    if (fromComp.id === toComp.id && validFrom.id === validTo.id) continue;

    const epA = `${fromComp.id}.${validFrom.id}`;
    const epB = `${toComp.id}.${validTo.id}`;
    const key = epA < epB ? `${epA}|${epB}` : `${epB}|${epA}`;
    if (seenWires.has(key)) continue;
    seenWires.add(key);

    createdWires.push({
      id: `w_ai_${createdWires.length}_${Math.random().toString(36).slice(2, 6)}`,
      from: { componentId: fromComp.id, terminalId: validFrom.id },
      to: { componentId: toComp.id, terminalId: validTo.id },
    });
  }

  const simMode = blueprint.simMode === 'transient' ? 'transient' : 'dc';
  return {
    ok: true,
    nextCircuit: {
      components: [...baseComponents, ...createdComponents],
      wires: [...baseWires, ...createdWires],
    },
    summary: `Built ${createdComponents.length} parts & ${createdWires.length} wires.`,
    addedComponents: createdComponents.length,
    addedWires: createdWires.length,
    simMode,
  };
}

/**
 * Pure validator & applier for user-approved AI actions.
 * Returns the updated circuit (never mutates the input) and a concise confirmation message.
 */
export function applyApprovedAction(
  circuit: CircuitState,
  action: AiProposedAction
): { ok: boolean; nextCircuit: CircuitState; summary: string; addedComponentId?: string; simMode?: 'dc' | 'transient' } {
  if (action.type === 'run_analysis') {
    return {
      ok: true,
      nextCircuit: circuit,
      summary: 'Re-ran circuit analysis on the live workspace.',
    };
  }

  if (action.type === 'build_circuit') {
    if (!action.circuitBlueprint) {
      return { ok: false, nextCircuit: circuit, summary: 'Missing circuit blueprint data.' };
    }
    const res = applyCircuitBlueprint(circuit, action.circuitBlueprint);
    return {
      ok: res.ok,
      nextCircuit: res.nextCircuit,
      summary: res.summary,
      simMode: res.simMode,
    };
  }

  if (action.type === 'add_component') {
    const compType = action.componentType;
    if (!isComponentType(compType)) {
      return { ok: false, nextCircuit: circuit, summary: 'Unsupported component type.' };
    }
    const baseX = typeof action.x === 'number' && Number.isFinite(action.x) ? action.x : 40 + (circuit.components.length % 4) * 60;
    const baseY = typeof action.y === 'number' && Number.isFinite(action.y) ? action.y : 40 + Math.floor(circuit.components.length / 4) * 60;
    const rot: Rotation = action.rotation === 90 || action.rotation === 180 || action.rotation === 270 ? action.rotation : 0;
    const overrideProps: Record<string, string | number | boolean> = {};
    if (action.propKey && action.propValue !== undefined) {
      overrideProps[action.propKey] = action.propValue;
    }
    const inst = createComponentInstance(
      compType,
      Math.round(baseX / 20) * 20,
      Math.round(baseY / 20) * 20,
      circuit.components,
      undefined,
      rot,
      Object.keys(overrideProps).length > 0 ? overrideProps : undefined
    );
    return {
      ok: true,
      nextCircuit: {
        ...circuit,
        components: [...circuit.components, inst],
      },
      summary: `Added ${inst.label} (${COMPONENT_DEFINITIONS[compType].name}).`,
      addedComponentId: inst.id,
    };
  }

  if (action.type === 'delete_component') {
    const id = action.componentId;
    const target = circuit.components.find((c) => c.id === id);
    if (!id || !target) {
      return { ok: false, nextCircuit: circuit, summary: 'Target component no longer exists.' };
    }
    return {
      ok: true,
      nextCircuit: {
        components: circuit.components.filter((c) => c.id !== id),
        wires: circuit.wires.filter((w) => w.from.componentId !== id && w.to.componentId !== id),
      },
      summary: `Removed ${target.label} and its attached wires.`,
    };
  }

  if (action.type === 'toggle_switch') {
    const id = action.componentId;
    const target = circuit.components.find((c) => c.id === id);
    if (!id || !target) {
      return { ok: false, nextCircuit: circuit, summary: 'Target switch no longer exists.' };
    }
    const nextComponents = circuit.components.map((c) => {
      if (c.id !== id) return c;
      if (c.type === 'spdt_switch') {
        return { ...c, props: { ...c.props, position: c.props.position === 'b' ? 'a' : 'b' } };
      }
      return { ...c, props: { ...c.props, closed: !c.props.closed } };
    });
    return {
      ok: true,
      nextCircuit: { ...circuit, components: nextComponents },
      summary: `Toggled ${target.label}.`,
    };
  }

  if (action.type === 'update_prop') {
    const id = action.componentId;
    const key = action.propKey;
    const val = action.propValue;
    const target = circuit.components.find((c) => c.id === id);
    if (!id || !target || !key || val === undefined) {
      return { ok: false, nextCircuit: circuit, summary: 'Invalid component property update.' };
    }
    const def = COMPONENT_DEFINITIONS[target.type];
    const propMeta = def.properties.find((p) => p.key === key);
    let coerced: string | number | boolean = val;
    if (propMeta?.type === 'number') {
      const n = Number(val);
      if (!Number.isFinite(n)) {
        return { ok: false, nextCircuit: circuit, summary: `Invalid numeric value for ${key}.` };
      }
      const min = propMeta.min ?? -Infinity;
      const max = propMeta.max ?? Infinity;
      coerced = Math.max(min, Math.min(max, n));
    } else if (propMeta?.type === 'boolean') {
      coerced = val === true || val === 'true';
    }
    return {
      ok: true,
      nextCircuit: {
        ...circuit,
        components: circuit.components.map((c) =>
          c.id === id ? { ...c, props: { ...c.props, [key]: coerced } } : c
        ),
      },
      summary: `Updated ${target.label}.${key} → ${String(coerced)}.`,
    };
  }

  return { ok: false, nextCircuit: circuit, summary: 'Unknown action type.' };
}

export function createEmptyThread(mode: AiMode = 'tutor'): AiThread {
  return {
    id: `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    updatedAt: new Date().toISOString(),
    mode,
    messages: [],
  };
}

export function loadAiThreads(): AiThread[] {
  try {
    const raw = window.localStorage.getItem(CHATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t) => t && typeof t.id === 'string' && Array.isArray(t.messages)
    );
  } catch {
    return [];
  }
}

export function saveAiThreads(threads: AiThread[]): void {
  try {
    window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(threads.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAiSettings(): AiSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { model: 'gemini-helium', thinkingLevel: 'medium' };
    const parsed = JSON.parse(raw);
    const model: AiModelId =
      parsed?.model === 'gemini-4-hydrogen' || parsed?.model === 'gemini-3.5-flash-lite'
        ? parsed.model
        : 'gemini-helium';
    const thinkingLevel: AiThinkingLevel =
      parsed?.thinkingLevel === 'minimal' ||
      parsed?.thinkingLevel === 'low' ||
      parsed?.thinkingLevel === 'high'
        ? parsed.thinkingLevel
        : 'medium';
    return { model, thinkingLevel };
  } catch {
    return { model: 'gemini-helium', thinkingLevel: 'medium' };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

import type { CircuitState, SavedProject } from './types';

const STORAGE_KEY = 'electrolab_projects_v1';

export const EXAMPLE_PROJECTS: SavedProject[] = [
  {
    id: 'ex_led_basic',
    name: 'LED Current Limiter',
    description: '9 V battery powering a red LED through a switch and 330 Ω resistor (~21.2 mA).',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT1', x: -200, y: 0, rotation: 0, props: { voltage: 9 } },
        { id: 'sw1', type: 'switch', label: 'SW1', x: -60, y: -120, rotation: 0, props: { closed: true } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: -120, rotation: 0, props: { resistance: 330 } },
        { id: 'led1', type: 'led', label: 'LED1', x: 200, y: 0, rotation: 90, props: { forwardVoltage: 2.0, maxCurrent: 30, color: 'red' } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -200, y: 140, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'bat1', terminalId: 'pos' }, to: { componentId: 'sw1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'sw1', terminalId: 'b' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'led1', terminalId: 'a' } },
        { id: 'w4', from: { componentId: 'led1', terminalId: 'k' }, to: { componentId: 'bat1', terminalId: 'neg' } },
        { id: 'w5', from: { componentId: 'bat1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_voltage_divider',
    name: 'Voltage Divider',
    description: '12 V DC source divided evenly across two 10 kΩ resistors to produce 6.00 V.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', x: -160, y: 0, rotation: 0, props: { voltage: 12 } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: -80, rotation: 90, props: { resistance: 10000 } },
        { id: 'r2', type: 'resistor', label: 'R2', x: 100, y: 80, rotation: 90, props: { resistance: 10000 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -160, y: 160, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'r2', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'r2', terminalId: 'b' }, to: { componentId: 'v1', terminalId: 'neg' } },
        { id: 'w4', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_rc_transient',
    name: 'RC Charging Circuit',
    description: '5 V step charging a 1000 µF capacitor through 1 kΩ (τ = 1.0 s). Switch to Transient mode!',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', x: -180, y: 0, rotation: 0, props: { voltage: 5 } },
        { id: 'sw1', type: 'switch', label: 'SW1', x: -40, y: -120, rotation: 0, props: { closed: true } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 80, y: -120, rotation: 0, props: { resistance: 1000 } },
        { id: 'c1', type: 'capacitor', label: 'C1', x: 180, y: 0, rotation: 90, props: { capacitance: 1000 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -180, y: 140, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'sw1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'sw1', terminalId: 'b' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'c1', terminalId: 'a' } },
        { id: 'w4', from: { componentId: 'c1', terminalId: 'b' }, to: { componentId: 'v1', terminalId: 'neg' } },
        { id: 'w5', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_parallel_resistors',
    name: 'Parallel Resistors (KCL)',
    description: '9 V battery feeding 300 Ω and 600 Ω in parallel (Req = 200 Ω, I = 45 mA).',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'bat1', type: 'battery', label: 'BAT1', x: -180, y: 0, rotation: 0, props: { voltage: 9 } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 20, y: 0, rotation: 90, props: { resistance: 300 } },
        { id: 'r2', type: 'resistor', label: 'R2', x: 180, y: 0, rotation: 90, props: { resistance: 600 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -180, y: 140, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'bat1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'r1', terminalId: 'a' }, to: { componentId: 'r2', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'bat1', terminalId: 'neg' } },
        { id: 'w4', from: { componentId: 'r2', terminalId: 'b' }, to: { componentId: 'r1', terminalId: 'b' } },
        { id: 'w5', from: { componentId: 'bat1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_npn_switch',
    name: 'NPN Transistor LED Driver',
    description: 'Low-current base drive through 10 kΩ switching a 9 V green LED via an NPN transistor.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'v_base', type: 'dc_source', label: 'V1', x: -240, y: 40, rotation: 0, props: { voltage: 5 } },
        { id: 'sw1', type: 'switch', label: 'SW1', x: -140, y: -40, rotation: 0, props: { closed: true } },
        { id: 'rb', type: 'resistor', label: 'R1', x: -40, y: -40, rotation: 0, props: { resistance: 10000 } },
        { id: 'q1', type: 'npn', label: 'Q1', x: 80, y: -40, rotation: 0, props: { beta: 100, vbe: 0.65 } },
        { id: 'rc', type: 'resistor', label: 'R2', x: 100, y: -160, rotation: 0, props: { resistance: 330 } },
        { id: 'led1', type: 'led', label: 'LED1', x: 200, y: -80, rotation: 90, props: { forwardVoltage: 2.2, maxCurrent: 30, color: 'green' } },
        { id: 'bat1', type: 'battery', label: 'BAT1', x: 260, y: 20, rotation: 0, props: { voltage: 9 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: 100, y: 120, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'v_base', terminalId: 'pos' }, to: { componentId: 'sw1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'sw1', terminalId: 'b' }, to: { componentId: 'rb', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'rb', terminalId: 'b' }, to: { componentId: 'q1', terminalId: 'b' } },
        { id: 'w4', from: { componentId: 'bat1', terminalId: 'pos' }, to: { componentId: 'led1', terminalId: 'a' } },
        { id: 'w5', from: { componentId: 'led1', terminalId: 'k' }, to: { componentId: 'rc', terminalId: 'b' } },
        { id: 'w6', from: { componentId: 'rc', terminalId: 'a' }, to: { componentId: 'q1', terminalId: 'c' } },
        { id: 'w7', from: { componentId: 'q1', terminalId: 'e' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w8', from: { componentId: 'v_base', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w9', from: { componentId: 'bat1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_opamp_inverter',
    name: 'Inverting Op-Amp (Gain -4.7)',
    description: '1.0 V DC input amplified by −Rf/Rin = −4.7 kΩ / 1 kΩ to produce −4.70 V output.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'vin', type: 'dc_source', label: 'V1', x: -240, y: 20, rotation: 0, props: { voltage: 1.0 } },
        { id: 'rin', type: 'resistor', label: 'R1', x: -120, y: -20, rotation: 0, props: { resistance: 1000 } },
        { id: 'rf', type: 'resistor', label: 'R2', x: 60, y: -120, rotation: 0, props: { resistance: 4700 } },
        { id: 'u1', type: 'opamp', label: 'U1', x: 60, y: 0, rotation: 0, props: { gain: 10000, railVoltage: 12 } },
        { id: 'rl', type: 'resistor', label: 'R3', x: 200, y: 80, rotation: 90, props: { resistance: 10000 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -120, y: 120, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'vin', terminalId: 'pos' }, to: { componentId: 'rin', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'rin', terminalId: 'b' }, to: { componentId: 'u1', terminalId: 'inv' } },
        { id: 'w3', from: { componentId: 'rin', terminalId: 'b' }, to: { componentId: 'rf', terminalId: 'a' } },
        { id: 'w4', from: { componentId: 'rf', terminalId: 'b' }, to: { componentId: 'u1', terminalId: 'out' } },
        { id: 'w5', from: { componentId: 'u1', terminalId: 'noninv' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w6', from: { componentId: 'vin', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w7', from: { componentId: 'u1', terminalId: 'out' }, to: { componentId: 'rl', terminalId: 'a' } },
        { id: 'w8', from: { componentId: 'rl', terminalId: 'b' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_arduino_led',
    name: 'Arduino Uno LED Blink Pin',
    description: 'Arduino Uno digital pin D13 driving a cyan LED through a 220 Ω current-limiting resistor.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'mcu1', type: 'arduino', label: 'MCU1', x: -160, y: 0, rotation: 0, props: { d13High: true, d2High: false, d3High: false } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 20, y: -40, rotation: 0, props: { resistance: 220 } },
        { id: 'led1', type: 'led', label: 'LED1', x: 160, y: 0, rotation: 90, props: { forwardVoltage: 3.0, maxCurrent: 30, color: 'cyan' } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -240, y: 140, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'mcu1', terminalId: 'd13' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'led1', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'led1', terminalId: 'k' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w4', from: { componentId: 'mcu1', terminalId: 'gnd' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_logic_and',
    name: 'AND Logic Gate + LED',
    description: 'Two switched 5 V inputs driving a CMOS AND gate and cyan output indicator LED.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'v1', type: 'dc_source', label: 'V1', x: -240, y: -40, rotation: 0, props: { voltage: 5 } },
        { id: 'sw1', type: 'switch', label: 'SW1', x: -120, y: -80, rotation: 0, props: { closed: true } },
        { id: 'sw2', type: 'switch', label: 'SW2', x: -120, y: 20, rotation: 0, props: { closed: true } },
        { id: 'g1', type: 'logic_gate', label: 'G1', x: 20, y: -20, rotation: 0, props: { gateType: 'AND', highVoltage: 5, threshold: 2.5 } },
        { id: 'r1', type: 'resistor', label: 'R1', x: 140, y: -20, rotation: 0, props: { resistance: 330 } },
        { id: 'led1', type: 'led', label: 'LED1', x: 240, y: 60, rotation: 90, props: { forwardVoltage: 2.2, maxCurrent: 30, color: 'green' } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -240, y: 120, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'sw1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'sw2', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'sw1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'inA' } },
        { id: 'w4', from: { componentId: 'sw2', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'inB' } },
        { id: 'w5', from: { componentId: 'g1', terminalId: 'out' }, to: { componentId: 'r1', terminalId: 'a' } },
        { id: 'w6', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'led1', terminalId: 'a' } },
        { id: 'w7', from: { componentId: 'led1', terminalId: 'k' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
        { id: 'w8', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_meter_lamp',
    name: 'Multimeter + Lamp + Fuse',
    description: '12 V supply protected by a 500 mA fuse driving an incandescent lamp with live Wattmeter & Multimeter.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'v1', type: 'battery', label: 'BAT1', x: -240, y: 20, rotation: 0, props: { voltage: 12 } },
        { id: 'f1', type: 'fuse', label: 'F1', x: -120, y: -120, rotation: 0, props: { ratedCurrentMa: 500, blown: false } },
        { id: 'wm1', type: 'wattmeter', label: 'WM1', x: 20, y: -120, rotation: 0, props: { shuntResistance: 0.01 } },
        { id: 'lmp1', type: 'lamp', label: 'LMP1', x: 140, y: 20, rotation: 90, props: { resistance: 120, ratedPower: 1.5 } },
        { id: 'dmm1', type: 'multimeter', label: 'DMM1', x: 320, y: 20, rotation: 90, props: { mode: 'V' } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -240, y: 160, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'f1', terminalId: 'a' } },
        { id: 'w2', from: { componentId: 'f1', terminalId: 'b' }, to: { componentId: 'wm1', terminalId: 'a' } },
        { id: 'w3', from: { componentId: 'wm1', terminalId: 'b' }, to: { componentId: 'lmp1', terminalId: 'a' } },
        { id: 'w4', from: { componentId: 'lmp1', terminalId: 'a' }, to: { componentId: 'dmm1', terminalId: 'pos' } },
        { id: 'w5', from: { componentId: 'lmp1', terminalId: 'b' }, to: { componentId: 'v1', terminalId: 'neg' } },
        { id: 'w6', from: { componentId: 'dmm1', terminalId: 'neg' }, to: { componentId: 'lmp1', terminalId: 'b' } },
        { id: 'w7', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'gnd1', terminalId: 'gnd' } },
      ],
    },
  },
  {
    id: 'ex_digital_analyzer',
    name: 'Clock + Flip-Flop + Logic Analyzer',
    description: 'Live square-wave clock toggling a D Flip-Flop monitored by Logic Probes and a 4-channel Logic Analyzer.',
    updatedAt: '2026-01-01T00:00:00.000Z',
    isExample: true,
    circuit: {
      components: [
        { id: 'clk1', type: 'clock_gen', label: 'CLK1', x: -240, y: 40, rotation: 0, props: { frequency: 1.5, highVoltage: 5 } },
        { id: 'vcc1', type: 'vcc_rail', label: 'VCC1', x: -240, y: -80, rotation: 0, props: { voltage: 5 } },
        { id: 'ff1', type: 'd_flipflop', label: 'FF1', x: -40, y: -20, rotation: 0, props: { highVoltage: 5, threshold: 2.5 } },
        { id: 'la1', type: 'logic_analyzer', label: 'LA1', x: 180, y: -20, rotation: 0, props: { threshold: 2.5 } },
        { id: 'lp1', type: 'logic_probe', label: 'LP1', x: 180, y: 100, rotation: 0, props: { threshold: 2.5 } },
        { id: 'gnd1', type: 'ground', label: 'GND1', x: -240, y: 140, rotation: 0, props: {} },
      ],
      wires: [
        { id: 'w1', from: { componentId: 'ff1', terminalId: 'qn' }, to: { componentId: 'ff1', terminalId: 'd' } },
        { id: 'w2', from: { componentId: 'clk1', terminalId: 'out' }, to: { componentId: 'ff1', terminalId: 'clk' } },
        { id: 'w3', from: { componentId: 'clk1', terminalId: 'out' }, to: { componentId: 'la1', terminalId: 'ch0' } },
        { id: 'w4', from: { componentId: 'ff1', terminalId: 'q' }, to: { componentId: 'la1', terminalId: 'ch1' } },
        { id: 'w5', from: { componentId: 'ff1', terminalId: 'qn' }, to: { componentId: 'la1', terminalId: 'ch2' } },
        { id: 'w6', from: { componentId: 'vcc1', terminalId: 'vcc' }, to: { componentId: 'la1', terminalId: 'ch3' } },
        { id: 'w7', from: { componentId: 'ff1', terminalId: 'q' }, to: { componentId: 'lp1', terminalId: 'in' } },
      ],
    },
  },
];

export function loadSavedProjects(): SavedProject[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        p.circuit &&
        Array.isArray(p.circuit.components) &&
        Array.isArray(p.circuit.wires)
    );
  } catch {
    return [];
  }
}

export function persistSavedProjects(projects: SavedProject[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertSavedProject(
  projects: SavedProject[],
  project: SavedProject
): SavedProject[] {
  const idx = projects.findIndex((p) => p.id === project.id);
  if (idx >= 0) {
    const copy = [...projects];
    copy[idx] = project;
    return copy;
  }
  return [project, ...projects];
}

export function exportProjectJson(project: SavedProject): string {
  return JSON.stringify(
    {
      format: 'electrolab-project-v1',
      name: project.name,
      description: project.description ?? '',
      updatedAt: project.updatedAt,
      circuit: project.circuit,
    },
    null,
    2
  );
}

export function parseImportedProjectJson(raw: string): SavedProject | null {
  try {
    const parsed = JSON.parse(raw);
    const circuit: CircuitState | undefined = parsed?.circuit;
    if (!circuit || !Array.isArray(circuit.components) || !Array.isArray(circuit.wires)) {
      return null;
    }
    return {
      id: `proj_${Date.now().toString(36)}`,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Imported Circuit',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      updatedAt: new Date().toISOString(),
      circuit,
    };
  } catch {
    return null;
  }
}

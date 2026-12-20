export type ComponentCategory =
  | 'sources'
  | 'passive'
  | 'switches_protection'
  | 'semiconductors'
  | 'analog_ic'
  | 'digital_displays'
  | 'loads_motors'
  | 'instruments';

export type SimulationSupport = 'full' | 'partial' | 'planned';

export type ComponentType =
  // 1. Sources (7)
  | 'battery'
  | 'dc_source'
  | 'ac_source'
  | 'current_source'
  | 'pulse_source'
  | 'ground'
  | 'vcc_rail'
  // 2. Passive (7)
  | 'resistor'
  | 'potentiometer'
  | 'capacitor'
  | 'electrolytic_cap'
  | 'inductor'
  | 'transformer'
  | 'photoresistor'
  // 3. Switches & Protection (6)
  | 'switch'
  | 'push_button'
  | 'spdt_switch'
  | 'relay'
  | 'fuse'
  | 'circuit_breaker'
  // 4. Semiconductors (8)
  | 'diode'
  | 'zener_diode'
  | 'schottky_diode'
  | 'led'
  | 'npn'
  | 'pnp'
  | 'mosfet'
  | 'scr'
  // 5. Analog ICs (5)
  | 'opamp'
  | 'comparator'
  | 'regulator_7805'
  | 'timer_555'
  | 'instrumentation_amp'
  // 6. Digital Electronics & Displays (8)
  | 'logic_gate'
  | 'd_flipflop'
  | 'counter_4bit'
  | 'seven_seg'
  | 'lcd_16x2'
  | 'logic_probe'
  | 'clock_gen'
  | 'arduino'
  // 7. Loads & Motors (4)
  | 'lamp'
  | 'dc_motor'
  | 'buzzer'
  | 'servo_motor'
  // 8. Measurement & Analysis Instruments (4)
  | 'multimeter'
  | 'oscilloscope_probe'
  | 'logic_analyzer'
  | 'wattmeter';

export type LogicGateKind = 'AND' | 'OR' | 'NOT' | 'NAND' | 'NOR' | 'XOR';

export type MultimeterMode = 'V' | 'A' | 'R' | 'W';

export type Rotation = 0 | 90 | 180 | 270;

export interface Point {
  x: number;
  y: number;
}

export interface TerminalDef {
  id: string;
  label: string;
  role?: string; // Functional description shown in properties inspector
  dx: number;
  dy: number;
  dir?: 'left' | 'right' | 'up' | 'down';
}

export type PropertyFieldType = 'number' | 'boolean' | 'select' | 'text' | 'color';

export interface PropertySchema {
  key: string;
  label: string;
  type: PropertyFieldType;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  logScale?: boolean;
}

export interface ComponentCategoryMeta {
  id: ComponentCategory;
  nameAr: string;
  nameEn: string;
}

export interface ComponentDefinition {
  type: ComponentType;
  name: string; // English display name
  nameAr: string; // Official Arabic name
  shortName: string; // Compact card title
  prefix: string;
  category: ComponentCategory;
  support: SimulationSupport;
  supportNote?: string;
  modelSummary: string; // Mathematical/simulation model summary
  description: string;
  width: number;
  height: number;
  terminals: TerminalDef[];
  defaultProps: Record<string, string | number | boolean>;
  properties: PropertySchema[];
}

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  x: number;
  y: number;
  rotation: Rotation;
  props: Record<string, string | number | boolean>;
}

export interface WireEndpoint {
  componentId: string;
  terminalId: string;
}

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
}

export interface CircuitState {
  components: CircuitComponent[];
  wires: Wire[];
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticCode =
  | 'NO_GROUND'
  | 'SHORT_CIRCUIT'
  | 'OPEN_CIRCUIT'
  | 'FLOATING_NODE'
  | 'OVERCURRENT'
  | 'REVERSE_POLARITY'
  | 'FUSE_BLOWN'
  | 'PLANNED_COMPONENT'
  | 'SINGULAR_MATRIX'
  | 'CONVERGENCE_WARNING'
  | 'EMPTY_CIRCUIT';

export interface SimulationDiagnostic {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  title: string;
  message: string;
  componentIds?: string[];
  wireIds?: string[];
}

export interface ComponentResult {
  componentId: string;
  voltageDrop: number;
  current: number;
  power: number;
  terminalVoltages: Record<string, number>;
  ledBrightness?: number;
  ledOvercurrent?: boolean;
  /** 0..1 glow intensity for incandescent lamps */
  lampBrightness?: number;
  /** RPM readout for DC motors */
  motorRpm?: number;
  /** True when fuse is tripped */
  fuseBlown?: boolean;
  /** True when relay coil is energized */
  relayActive?: boolean;
  /** Active buzzer sounding */
  buzzerActive?: boolean;
  /** Active 7-segment states */
  segments?: Record<string, boolean>;
  /** Multimeter formatted primary reading */
  meterReading?: string;
  meterMode?: MultimeterMode;
  /** Digital logic channels snapshot (for Logic Analyzer / Logic Probe) */
  logicChannels?: Record<string, 0 | 1>;
  branchCurrents?: Record<string, number>;
  operatingState?: string;
}

export interface WireResult {
  wireId: string;
  nodeId: number;
  voltage: number;
  current: number;
  isEnergized: boolean;
  isShorted: boolean;
}

export interface TransientMemory {
  capVoltage: Record<string, number>;
  indCurrent: Record<string, number>;
  /** Event-driven D flip-flop stored Q state */
  ffState: Record<string, boolean>;
  /** Previous clock voltage per flip-flop for rising-edge detection */
  prevClockHigh: Record<string, boolean>;
  /** Pre-edge D input level sampled at end of previous step (setup-time modeling) */
  prevDHigh?: Record<string, boolean>;
  /** Tripped fuse component IDs */
  blownFuses: Record<string, boolean>;
  /** Relay contact latched state */
  relayClosed: Record<string, boolean>;
}

export interface SimulationResult {
  ok: boolean;
  status: 'nominal' | 'error' | 'warning' | 'empty';
  time: number;
  mode: 'dc' | 'transient';
  nodeVoltages: Record<number, number>;
  terminalNodes: Record<string, number>;
  nodeAnchors: Record<number, Point>;
  components: Record<string, ComponentResult>;
  wires: Record<string, WireResult>;
  totalPowerSupplied: number;
  totalPowerDissipated: number;
  totalCurrent: number;
  equivalentResistance: number | null;
  diagnostics: SimulationDiagnostic[];
  memory: TransientMemory;
  iterations: number;
  kclResidual: number;
}

export interface WaveformSample {
  time: number;
  voltages: Record<string, number>;
  currents: Record<string, number>;
  nodeVoltages: Record<number, number>;
  /** Digital logic high/low snapshots: key -> 0 | 1 */
  logic: Record<string, 0 | 1>;
}

export interface SavedProject {
  id: string;
  name: string;
  description?: string;
  updatedAt: string;
  circuit: CircuitState;
  isExample?: boolean;
}

export type EditorTool = 'select' | 'wire' | 'pan';

export interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

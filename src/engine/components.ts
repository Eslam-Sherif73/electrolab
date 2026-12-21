import type {
  CircuitComponent,
  ComponentCategory,
  ComponentCategoryMeta,
  ComponentDefinition,
  ComponentType,
  Point,
  Rotation,
  SimulationSupport,
  TerminalDef,
} from './types';

export const GRID_SIZE = 20;

export const COMPONENT_CATEGORIES: ComponentCategoryMeta[] = [
  { id: 'sources', nameAr: 'مصادر الطاقة والإشارات', nameEn: 'Power & Signal Sources' },
  { id: 'passive', nameAr: 'العناصر السلبية', nameEn: 'Passive Elements' },
  { id: 'switches_protection', nameAr: 'المفاتيح وأدوات الحماية', nameEn: 'Switches & Protection' },
  { id: 'semiconductors', nameAr: 'أشباه الموصلات', nameEn: 'Semiconductors' },
  { id: 'analog_ic', nameAr: 'الدوائر المتكاملة التناظرية', nameEn: 'Analog ICs' },
  { id: 'digital_displays', nameAr: 'الإلكترونيات الرقمية والشاشات', nameEn: 'Digital & Displays' },
  { id: 'loads_motors', nameAr: 'الأحمال والمحركات', nameEn: 'Loads & Motors' },
  { id: 'instruments', nameAr: 'أجهزة القياس والتحليل', nameEn: 'Instruments & Analysis' },
];

export const SUPPORT_TIER_META: Record<
  SimulationSupport,
  { labelAr: string; labelEn: string; shortAr: string; shortEn: string; colorClass: string }
> = {
  full: {
    labelAr: 'مدعوم بالكامل',
    labelEn: 'Full Simulation',
    shortAr: 'كامل',
    shortEn: 'Full',
    colorClass: 'text-emerald-400',
  },
  partial: {
    labelAr: 'مدعوم جزئيًا',
    labelEn: 'Partial Simulation',
    shortAr: 'جزئي',
    shortEn: 'Partial',
    colorClass: 'text-amber-300',
  },
  planned: {
    labelAr: 'قيد التطوير',
    labelEn: 'In Development',
    shortAr: 'تطوير',
    shortEn: 'Planned',
    colorClass: 'text-slate-400',
  },
};

export const LED_COLORS: Record<string, { hex: string; glow: string; label: string; defaultVf: number }> = {
  red: { hex: '#ff4d5e', glow: 'rgba(255, 77, 94, 0.7)', label: 'Red', defaultVf: 2.0 },
  green: { hex: '#34d399', glow: 'rgba(52, 211, 153, 0.7)', label: 'Green', defaultVf: 2.2 },
  cyan: { hex: '#22d3ee', glow: 'rgba(34, 211, 238, 0.75)', label: 'Cyan', defaultVf: 3.0 },
  amber: { hex: '#fbbf24', glow: 'rgba(251, 191, 36, 0.7)', label: 'Amber', defaultVf: 2.1 },
  blue: { hex: '#60a5fa', glow: 'rgba(96, 165, 250, 0.75)', label: 'Blue', defaultVf: 3.1 },
  white: { hex: '#f8fafc', glow: 'rgba(248, 250, 252, 0.75)', label: 'White', defaultVf: 3.2 },
};

export const COMPONENT_DEFINITIONS: Record<ComponentType, ComponentDefinition> = {
  // ═══════════════════════════════════════════════════════
  // 1. مصادر الطاقة والإشارات (7)
  // ═══════════════════════════════════════════════════════
  battery: {
    type: 'battery',
    name: 'Battery',
    nameAr: 'بطارية',
    shortName: 'Battery',
    prefix: 'BAT',
    category: 'sources',
    support: 'full',
    modelSummary: 'MNA ideal independent voltage source V(+,−) = const.',
    description: 'DC chemical cell stack supplying constant terminal voltage.',
    width: 60,
    height: 80,
    terminals: [
      { id: 'pos', label: '+', role: 'Positive terminal', dx: 0, dy: -40, dir: 'up' },
      { id: 'neg', label: '−', role: 'Negative terminal', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { voltage: 9 },
    properties: [
      { key: 'voltage', label: 'Voltage', type: 'number', unit: 'V', min: 0.5, max: 48, step: 0.5 },
    ],
  },
  dc_source: {
    type: 'dc_source',
    name: 'DC Voltage Source',
    nameAr: 'مصدر جهد مستمر',
    shortName: 'DC Source',
    prefix: 'V',
    category: 'sources',
    support: 'full',
    modelSummary: 'MNA ideal independent DC voltage branch equation.',
    description: 'Regulated direct-current bench voltage supply.',
    width: 60,
    height: 80,
    terminals: [
      { id: 'pos', label: '+', role: 'Positive rail output', dx: 0, dy: -40, dir: 'up' },
      { id: 'neg', label: '−', role: 'Negative return', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { voltage: 5 },
    properties: [
      { key: 'voltage', label: 'Voltage', type: 'number', unit: 'V', min: -50, max: 50, step: 0.5 },
    ],
  },
  ac_source: {
    type: 'ac_source',
    name: 'AC Voltage Source',
    nameAr: 'مصدر جهد متردد',
    shortName: 'AC Source',
    prefix: 'AC',
    category: 'sources',
    support: 'full',
    modelSummary: 'Transient MNA source: V(t) = Voff + Vp·sin(2πft).',
    description: 'Sinusoidal alternating voltage source for transient analysis.',
    width: 60,
    height: 80,
    terminals: [
      { id: 'pos', label: '+', role: 'Active output', dx: 0, dy: -40, dir: 'up' },
      { id: 'neg', label: '−', role: 'Return / Neutral', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { amplitude: 5, frequency: 2, offset: 0 },
    properties: [
      { key: 'amplitude', label: 'Peak Voltage', type: 'number', unit: 'V', min: 0.1, max: 50, step: 0.5 },
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.1, max: 1000, step: 0.5 },
      { key: 'offset', label: 'DC Offset', type: 'number', unit: 'V', min: -25, max: 25, step: 0.5 },
    ],
  },
  current_source: {
    type: 'current_source',
    name: 'DC Current Source',
    nameAr: 'مصدر تيار مستمر',
    shortName: 'Current Src',
    prefix: 'I',
    category: 'sources',
    support: 'full',
    modelSummary: 'MNA independent current injection stamp into RHS vector b.',
    description: 'Forces constant directed current from (−) to (+) terminal.',
    width: 60,
    height: 80,
    terminals: [
      { id: 'pos', label: 'OUT', role: 'Current exit (+)', dx: 0, dy: -40, dir: 'up' },
      { id: 'neg', label: 'IN', role: 'Current return (−)', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { currentMa: 20 },
    properties: [
      { key: 'currentMa', label: 'Current', type: 'number', unit: 'mA', min: -500, max: 500, step: 5 },
    ],
  },
  pulse_source: {
    type: 'pulse_source',
    name: 'Pulse Generator',
    nameAr: 'مولد نبضات مربعة',
    shortName: 'Pulse Gen',
    prefix: 'PLS',
    category: 'sources',
    support: 'full',
    modelSummary: 'Event-driven square wave toggling between Vlow and Vhigh.',
    description: 'Periodic rectangular pulse generator with configurable duty cycle.',
    width: 60,
    height: 80,
    terminals: [
      { id: 'pos', label: 'OUT', role: 'Pulse output', dx: 0, dy: -40, dir: 'up' },
      { id: 'neg', label: 'REF', role: 'Reference return', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { highVoltage: 5, lowVoltage: 0, frequency: 1, duty: 50 },
    properties: [
      { key: 'highVoltage', label: 'High Voltage', type: 'number', unit: 'V', min: 0.5, max: 24, step: 0.5 },
      { key: 'lowVoltage', label: 'Low Voltage', type: 'number', unit: 'V', min: -24, max: 12, step: 0.5 },
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.1, max: 50, step: 0.2 },
      { key: 'duty', label: 'Duty Cycle', type: 'number', unit: '%', min: 5, max: 95, step: 5 },
    ],
  },
  ground: {
    type: 'ground',
    name: 'Ground',
    nameAr: 'أرضي',
    shortName: 'Ground',
    prefix: 'GND',
    category: 'sources',
    support: 'full',
    modelSummary: 'Reference node 0 (V = 0.00 V) for Modified Nodal Analysis.',
    description: 'Global 0 V potential reference required for solving circuits.',
    width: 44,
    height: 44,
    terminals: [
      { id: 'gnd', label: 'GND', role: '0 V reference', dx: 0, dy: -20, dir: 'up' },
    ],
    defaultProps: {},
    properties: [],
  },
  vcc_rail: {
    type: 'vcc_rail',
    name: 'Power Rail (VCC)',
    nameAr: 'خط تغذية VCC',
    shortName: 'VCC Rail',
    prefix: 'VCC',
    category: 'sources',
    support: 'full',
    modelSummary: 'Single-terminal fixed voltage source referenced directly to GND.',
    description: 'Compact supply terminal delivering regulated VCC referenced to ground.',
    width: 44,
    height: 44,
    terminals: [
      { id: 'vcc', label: 'VCC', role: 'Positive supply rail', dx: 0, dy: 20, dir: 'down' },
    ],
    defaultProps: { voltage: 5 },
    properties: [
      { key: 'voltage', label: 'Rail Voltage', type: 'number', unit: 'V', min: 1.2, max: 24, step: 0.5 },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 2. العناصر السلبية (7)
  // ═══════════════════════════════════════════════════════
  resistor: {
    type: 'resistor',
    name: 'Resistor',
    nameAr: 'مقاومة ثابتة',
    shortName: 'Resistor',
    prefix: 'R',
    category: 'passive',
    support: 'full',
    modelSummary: 'Linear Ohm’s law conductance stamp: G = 1 / R.',
    description: 'Limits current flow according to V = I · R.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Lead 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Lead 2', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { resistance: 330 },
    properties: [
      { key: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', min: 1, max: 1000000, step: 10, logScale: true },
    ],
  },
  potentiometer: {
    type: 'potentiometer',
    name: 'Potentiometer',
    nameAr: 'مقاومة متغيرة (بوتنشيومتر)',
    shortName: 'Potentiom.',
    prefix: 'POT',
    category: 'passive',
    support: 'full',
    modelSummary: 'Dual resistive divider: R1 = R·(1−α), R2 = R·α.',
    description: 'Three-terminal variable resistor producing an adjustable voltage tap.',
    width: 80,
    height: 52,
    terminals: [
      { id: 'a', label: 'A', role: 'End terminal 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'End terminal 2', dx: 40, dy: 0, dir: 'right' },
      { id: 'w', label: 'W', role: 'Adjustable wiper tap', dx: 0, dy: -40, dir: 'up' },
    ],
    defaultProps: { resistance: 10000, wiper: 50 },
    properties: [
      { key: 'resistance', label: 'Total Resistance', type: 'number', unit: 'Ω', min: 100, max: 1000000, step: 100, logScale: true },
      { key: 'wiper', label: 'Wiper Position', type: 'number', unit: '%', min: 1, max: 99, step: 1 },
    ],
  },
  capacitor: {
    type: 'capacitor',
    name: 'Capacitor',
    nameAr: 'مكثف ثابت',
    shortName: 'Capacitor',
    prefix: 'C',
    category: 'passive',
    support: 'full',
    modelSummary: 'Backward Euler companion model: Geq = C/dt, Ieq = Geq·Vprev.',
    description: 'Non-polarized capacitor storing energy in an electric field.',
    width: 80,
    height: 44,
    terminals: [
      { id: 'a', label: 'A', role: 'Plate 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Plate 2', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { capacitance: 100 },
    properties: [
      { key: 'capacitance', label: 'Capacitance', type: 'number', unit: 'µF', min: 0.1, max: 100000, step: 10, logScale: true },
    ],
  },
  electrolytic_cap: {
    type: 'electrolytic_cap',
    name: 'Polarized Capacitor',
    nameAr: 'مكثف قطبي',
    shortName: 'Electrolytic',
    prefix: 'CE',
    category: 'passive',
    support: 'full',
    modelSummary: 'Backward Euler integration + reverse polarity warning check.',
    description: 'High-capacitance electrolytic capacitor requiring correct polarity.',
    width: 80,
    height: 44,
    terminals: [
      { id: 'a', label: '+', role: 'Positive plate (anode)', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: '−', role: 'Negative plate (cathode)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { capacitance: 470, maxVoltage: 16 },
    properties: [
      { key: 'capacitance', label: 'Capacitance', type: 'number', unit: 'µF', min: 1, max: 100000, step: 10, logScale: true },
      { key: 'maxVoltage', label: 'Rated Voltage', type: 'number', unit: 'V', min: 3, max: 100, step: 1 },
    ],
  },
  inductor: {
    type: 'inductor',
    name: 'Inductor',
    nameAr: 'ملف حث (محث)',
    shortName: 'Inductor',
    prefix: 'L',
    category: 'passive',
    support: 'full',
    modelSummary: 'Backward Euler companion model: Geq = dt/L, Ieq = Iprev.',
    description: 'Stores energy in a magnetic field and opposes rapid current change.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Winding start', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Winding end', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { inductance: 100 },
    properties: [
      { key: 'inductance', label: 'Inductance', type: 'number', unit: 'mH', min: 0.1, max: 100000, step: 10, logScale: true },
    ],
  },
  transformer: {
    type: 'transformer',
    name: 'Transformer',
    nameAr: 'محول كهربائي',
    shortName: 'Transformer',
    prefix: 'T',
    category: 'passive',
    support: 'partial',
    supportNote: 'Ideal turns-ratio voltage coupling (no core saturation or leakage inductance).',
    modelSummary: 'Secondary coupled as ideal voltage source: Vs = (Ns/Np)·Vp.',
    description: 'Couples AC or changing voltage between isolated primary and secondary coils.',
    width: 80,
    height: 76,
    terminals: [
      { id: 'p1', label: 'P1', role: 'Primary start', dx: -40, dy: -20, dir: 'left' },
      { id: 'p2', label: 'P2', role: 'Primary end', dx: -40, dy: 20, dir: 'left' },
      { id: 's1', label: 'S1', role: 'Secondary start', dx: 40, dy: -20, dir: 'right' },
      { id: 's2', label: 'S2', role: 'Secondary end', dx: 40, dy: 20, dir: 'right' },
    ],
    defaultProps: { ratio: 0.5 },
    properties: [
      { key: 'ratio', label: 'Turns Ratio (Ns/Np)', type: 'number', unit: '', min: 0.1, max: 10, step: 0.1 },
    ],
  },
  photoresistor: {
    type: 'photoresistor',
    name: 'Photoresistor (LDR)',
    nameAr: 'مقاومة ضوئية (LDR)',
    shortName: 'LDR',
    prefix: 'LDR',
    category: 'passive',
    support: 'full',
    modelSummary: 'Logarithmic light-dependent resistance: R = R_dark · 10^(−k·L).',
    description: 'Resistance drops sharply as ambient light level increases.',
    width: 80,
    height: 44,
    terminals: [
      { id: 'a', label: 'A', role: 'Lead 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Lead 2', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { lightLevel: 50, darkResistance: 50000 },
    properties: [
      { key: 'lightLevel', label: 'Light Level', type: 'number', unit: '%', min: 0, max: 100, step: 5 },
      { key: 'darkResistance', label: 'Dark Resistance', type: 'number', unit: 'Ω', min: 5000, max: 500000, step: 5000, logScale: true },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 3. المفاتيح وأدوات الحماية (6)
  // ═══════════════════════════════════════════════════════
  switch: {
    type: 'switch',
    name: 'SPST Switch',
    nameAr: 'مفتاح قاطع',
    shortName: 'Switch',
    prefix: 'SW',
    category: 'switches_protection',
    support: 'full',
    modelSummary: 'Event-driven binary resistance: 1 mΩ (ON) / 1 TΩ (OFF).',
    description: 'Single-pole toggle switch. Click body on canvas to flip ON/OFF.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Pole terminal', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Throw terminal', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { closed: true },
    properties: [
      { key: 'closed', label: 'State', type: 'boolean' },
    ],
  },
  push_button: {
    type: 'push_button',
    name: 'Push Button (NO)',
    nameAr: 'زر ضاغط',
    shortName: 'Push Button',
    prefix: 'PB',
    category: 'switches_protection',
    support: 'full',
    modelSummary: 'Normally-open contact closing while pressed/toggled.',
    description: 'Momentary button. Click on canvas to press/release.',
    width: 80,
    height: 40,
    terminals: [
      { id: 'a', label: 'A', role: 'Contact 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Contact 2', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { closed: false },
    properties: [
      { key: 'closed', label: 'Pressed', type: 'boolean' },
    ],
  },
  spdt_switch: {
    type: 'spdt_switch',
    name: 'SPDT Switch',
    nameAr: 'مفتاح تحويل',
    shortName: 'SPDT',
    prefix: 'SW',
    category: 'switches_protection',
    support: 'full',
    modelSummary: 'Routes COM terminal to either A (1 mΩ) or B (1 mΩ).',
    description: 'Single-pole double-throw changeover switch.',
    width: 80,
    height: 56,
    terminals: [
      { id: 'com', label: 'COM', role: 'Common pole', dx: -40, dy: 0, dir: 'left' },
      { id: 'a', label: 'A', role: 'Position 1 (top)', dx: 40, dy: -20, dir: 'right' },
      { id: 'b', label: 'B', role: 'Position 2 (bottom)', dx: 40, dy: 20, dir: 'right' },
    ],
    defaultProps: { position: 'a' },
    properties: [
      {
        key: 'position',
        label: 'Position',
        type: 'select',
        options: [
          { value: 'a', label: 'Position A (Top)' },
          { value: 'b', label: 'Position B (Bottom)' },
        ],
      },
    ],
  },
  relay: {
    type: 'relay',
    name: 'Relay (SPST)',
    nameAr: 'ريلاي (مرحل)',
    shortName: 'Relay',
    prefix: 'K',
    category: 'switches_protection',
    support: 'full',
    modelSummary: 'Coil resistance Rc closes isolated contact when |Icoil| ≥ Ith.',
    description: 'Electromechanical switch controlled by an isolated coil current.',
    width: 80,
    height: 80,
    terminals: [
      { id: 'c1', label: 'C1', role: 'Coil terminal 1', dx: -40, dy: -20, dir: 'left' },
      { id: 'c2', label: 'C2', role: 'Coil terminal 2', dx: -40, dy: 20, dir: 'left' },
      { id: 's1', label: 'S1', role: 'Contact terminal 1', dx: 40, dy: -20, dir: 'right' },
      { id: 's2', label: 'S2', role: 'Contact terminal 2', dx: 40, dy: 20, dir: 'right' },
    ],
    defaultProps: { coilResistance: 100, pickupMa: 30 },
    properties: [
      { key: 'coilResistance', label: 'Coil Resistance', type: 'number', unit: 'Ω', min: 10, max: 5000, step: 10 },
      { key: 'pickupMa', label: 'Pickup Current', type: 'number', unit: 'mA', min: 5, max: 200, step: 5 },
    ],
  },
  fuse: {
    type: 'fuse',
    name: 'Fuse',
    nameAr: 'فيوز (منصهر)',
    shortName: 'Fuse',
    prefix: 'F',
    category: 'switches_protection',
    support: 'full',
    modelSummary: 'Low resistance element that latches open when |I| > Irated.',
    description: 'Overcurrent protection link that blows when current exceeds rating.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'IN', role: 'Supply side', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'OUT', role: 'Load side', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { ratedCurrentMa: 500, blown: false },
    properties: [
      { key: 'ratedCurrentMa', label: 'Rated Current', type: 'number', unit: 'mA', min: 10, max: 10000, step: 10 },
      { key: 'blown', label: 'Blown (Open)', type: 'boolean' },
    ],
  },
  circuit_breaker: {
    type: 'circuit_breaker',
    name: 'Circuit Breaker',
    nameAr: 'قاطع دورة',
    shortName: 'Breaker',
    prefix: 'CB',
    category: 'switches_protection',
    support: 'planned',
    supportNote: 'Thermal/magnetic trip curve simulation is currently in development.',
    modelSummary: 'Planned: I²t thermal-magnetic trip curve.',
    description: 'Resettable automatic overcurrent circuit breaker (coming soon).',
    width: 80,
    height: 40,
    terminals: [
      { id: 'a', label: 'LINE', role: 'Incoming line', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'LOAD', role: 'Protected load', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { ratedCurrentA: 10 },
    properties: [
      { key: 'ratedCurrentA', label: 'Trip Current', type: 'number', unit: 'A', min: 1, max: 100, step: 1 },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 4. أشباه الموصلات (8)
  // ═══════════════════════════════════════════════════════
  diode: {
    type: 'diode',
    name: 'Diode',
    nameAr: 'دايود (موحد)',
    shortName: 'Diode',
    prefix: 'D',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Iterative Newton-Raphson exponential PN junction model.',
    description: 'Silicon rectifier diode allowing one-way current above Vf.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Anode (+)', dx: -40, dy: 0, dir: 'left' },
      { id: 'k', label: 'K', role: 'Cathode (−)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { forwardVoltage: 0.7 },
    properties: [
      { key: 'forwardVoltage', label: 'Forward Voltage', type: 'number', unit: 'V', min: 0.2, max: 2.0, step: 0.05 },
    ],
  },
  zener_diode: {
    type: 'zener_diode',
    name: 'Zener Diode',
    nameAr: 'دايود زينر',
    shortName: 'Zener',
    prefix: 'ZD',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Dual-knee PN model: forward Vf + reverse breakdown at Vz.',
    description: 'Voltage-regulating diode conducting in reverse above Vz.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Anode', dx: -40, dy: 0, dir: 'left' },
      { id: 'k', label: 'K', role: 'Cathode (reverse clamp)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { zenerVoltage: 5.1, forwardVoltage: 0.7 },
    properties: [
      { key: 'zenerVoltage', label: 'Zener Voltage (Vz)', type: 'number', unit: 'V', min: 1.8, max: 24, step: 0.1 },
      { key: 'forwardVoltage', label: 'Forward Voltage', type: 'number', unit: 'V', min: 0.5, max: 1.2, step: 0.05 },
    ],
  },
  schottky_diode: {
    type: 'schottky_diode',
    name: 'Schottky Diode',
    nameAr: 'دايود شوتكي',
    shortName: 'Schottky',
    prefix: 'SD',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Low-barrier PN exponential model (default Vf = 0.30 V).',
    description: 'Fast metal-semiconductor diode with very low forward drop.',
    width: 80,
    height: 36,
    terminals: [
      { id: 'a', label: 'A', role: 'Anode (+)', dx: -40, dy: 0, dir: 'left' },
      { id: 'k', label: 'K', role: 'Cathode (−)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { forwardVoltage: 0.3 },
    properties: [
      { key: 'forwardVoltage', label: 'Forward Voltage', type: 'number', unit: 'V', min: 0.15, max: 0.6, step: 0.05 },
    ],
  },
  led: {
    type: 'led',
    name: 'LED',
    nameAr: 'ثنائي باعث للضوء',
    shortName: 'LED',
    prefix: 'LED',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Exponential diode model with optical glow & overcurrent check.',
    description: 'Light-emitting diode whose brightness tracks forward current.',
    width: 80,
    height: 44,
    terminals: [
      { id: 'a', label: 'A', role: 'Anode (+)', dx: -40, dy: 0, dir: 'left' },
      { id: 'k', label: 'K', role: 'Cathode (−)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { forwardVoltage: 2.0, maxCurrent: 30, color: 'red' },
    properties: [
      {
        key: 'color',
        label: 'Color',
        type: 'select',
        options: Object.entries(LED_COLORS).map(([value, meta]) => ({ value, label: meta.label })),
      },
      { key: 'forwardVoltage', label: 'Forward Voltage', type: 'number', unit: 'V', min: 1.2, max: 4.5, step: 0.1 },
      { key: 'maxCurrent', label: 'Max Current', type: 'number', unit: 'mA', min: 5, max: 200, step: 5 },
    ],
  },
  npn: {
    type: 'npn',
    name: 'NPN Transistor',
    nameAr: 'ترانزستور NPN',
    shortName: 'NPN BJT',
    prefix: 'Q',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Ebers-Moll inspired nonlinear B-E diode + β·Ib saturation model.',
    description: 'Current-controlled bipolar junction transistor (Active / Saturation / Cutoff).',
    width: 64,
    height: 80,
    terminals: [
      { id: 'b', label: 'B', role: 'Base control', dx: -40, dy: 0, dir: 'left' },
      { id: 'c', label: 'C', role: 'Collector', dx: 20, dy: -40, dir: 'up' },
      { id: 'e', label: 'E', role: 'Emitter', dx: 20, dy: 40, dir: 'down' },
    ],
    defaultProps: { beta: 100, vbe: 0.65 },
    properties: [
      { key: 'beta', label: 'Current Gain (β)', type: 'number', unit: '', min: 10, max: 500, step: 10 },
      { key: 'vbe', label: 'Vbe (on)', type: 'number', unit: 'V', min: 0.4, max: 1.0, step: 0.05 },
    ],
  },
  pnp: {
    type: 'pnp',
    name: 'PNP Transistor',
    nameAr: 'ترانزستور PNP',
    shortName: 'PNP BJT',
    prefix: 'Q',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Complementary BJT conducting when Veb > 0.65 V.',
    description: 'High-side switching bipolar transistor.',
    width: 64,
    height: 80,
    terminals: [
      { id: 'b', label: 'B', role: 'Base control', dx: -40, dy: 0, dir: 'left' },
      { id: 'e', label: 'E', role: 'Emitter (high side)', dx: 20, dy: -40, dir: 'up' },
      { id: 'c', label: 'C', role: 'Collector (low side)', dx: 20, dy: 40, dir: 'down' },
    ],
    defaultProps: { beta: 100, veb: 0.65 },
    properties: [
      { key: 'beta', label: 'Current Gain (β)', type: 'number', unit: '', min: 10, max: 500, step: 10 },
      { key: 'veb', label: 'Veb (on)', type: 'number', unit: 'V', min: 0.4, max: 1.0, step: 0.05 },
    ],
  },
  mosfet: {
    type: 'mosfet',
    name: 'N-Ch MOSFET',
    nameAr: 'موسفت قناة N',
    shortName: 'MOSFET',
    prefix: 'M',
    category: 'semiconductors',
    support: 'full',
    modelSummary: 'Level-1 quadratic model (Cutoff / Triode / Saturation).',
    description: 'Voltage-controlled enhancement-mode field-effect transistor.',
    width: 64,
    height: 80,
    terminals: [
      { id: 'g', label: 'G', role: 'Gate (high impedance)', dx: -40, dy: 20, dir: 'left' },
      { id: 'd', label: 'D', role: 'Drain', dx: 20, dy: -40, dir: 'up' },
      { id: 's', label: 'S', role: 'Source', dx: 20, dy: 40, dir: 'down' },
    ],
    defaultProps: { vth: 2.0, kp: 0.05 },
    properties: [
      { key: 'vth', label: 'Threshold (Vth)', type: 'number', unit: 'V', min: 0.5, max: 8, step: 0.1 },
      { key: 'kp', label: 'Transconductance (k)', type: 'number', unit: 'A/V²', min: 0.001, max: 1, step: 0.005 },
    ],
  },
  scr: {
    type: 'scr',
    name: 'Thyristor (SCR)',
    nameAr: 'ثايرستور (SCR)',
    shortName: 'SCR',
    prefix: 'SCR',
    category: 'semiconductors',
    support: 'planned',
    supportNote: 'Latching gate-triggered holding current model is currently in development.',
    modelSummary: 'Planned: regenerative PNPN latching thyristor.',
    description: 'Silicon-controlled rectifier for AC phase control (coming soon).',
    width: 80,
    height: 52,
    terminals: [
      { id: 'a', label: 'A', role: 'Anode', dx: -40, dy: 0, dir: 'left' },
      { id: 'k', label: 'K', role: 'Cathode', dx: 40, dy: 0, dir: 'right' },
      { id: 'g', label: 'G', role: 'Gate trigger', dx: 0, dy: 40, dir: 'down' },
    ],
    defaultProps: { triggerV: 0.8 },
    properties: [
      { key: 'triggerV', label: 'Gate Trigger', type: 'number', unit: 'V', min: 0.5, max: 5, step: 0.1 },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 5. الدوائر المتكاملة التناظرية (5)
  // ═══════════════════════════════════════════════════════
  opamp: {
    type: 'opamp',
    name: 'Op-Amp',
    nameAr: 'مكبر عمليات',
    shortName: 'Op-Amp',
    prefix: 'U',
    category: 'analog_ic',
    support: 'full',
    modelSummary: 'Finite-gain differential tanh-clamped amplifier with Ro = 20 Ω.',
    description: 'Operational amplifier supporting inverting, non-inverting, and buffer topologies.',
    width: 80,
    height: 64,
    terminals: [
      { id: 'inv', label: '−', role: 'Inverting input', dx: -40, dy: -20, dir: 'left' },
      { id: 'noninv', label: '+', role: 'Non-inverting input', dx: -40, dy: 20, dir: 'left' },
      { id: 'out', label: 'OUT', role: 'Amplifier output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { gain: 10000, railVoltage: 12 },
    properties: [
      { key: 'gain', label: 'Open-Loop Gain', type: 'number', unit: 'V/V', min: 100, max: 100000, step: 1000 },
      { key: 'railVoltage', label: 'Supply Rail (±)', type: 'number', unit: 'V', min: 3, max: 24, step: 1 },
    ],
  },
  comparator: {
    type: 'comparator',
    name: 'Voltage Comparator',
    nameAr: 'مقارن جهد',
    shortName: 'Comparator',
    prefix: 'CMP',
    category: 'analog_ic',
    support: 'full',
    modelSummary: 'Outputs Vhigh when V(+) > V(−), else 0 V.',
    description: 'High-speed comparator driving rail-to-rail output from analog difference.',
    width: 80,
    height: 64,
    terminals: [
      { id: 'noninv', label: '+', role: 'Positive input', dx: -40, dy: -20, dir: 'left' },
      { id: 'inv', label: '−', role: 'Reference input', dx: -40, dy: 20, dir: 'left' },
      { id: 'out', label: 'OUT', role: 'Digital-level output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { highVoltage: 5 },
    properties: [
      { key: 'highVoltage', label: 'High Output', type: 'number', unit: 'V', min: 1.8, max: 24, step: 0.5 },
    ],
  },
  regulator_7805: {
    type: 'regulator_7805',
    name: 'Voltage Regulator (7805)',
    nameAr: 'منظم جهد 7805',
    shortName: 'Reg 7805',
    prefix: 'REG',
    category: 'analog_ic',
    support: 'partial',
    supportNote: 'Regulates at Vout when Vin ≥ Vout + 2 V dropout; thermal shutdown not modeled.',
    modelSummary: 'Vout = min(Vreg, max(0, Vin − 2.0)) with Ro = 1 Ω.',
    description: 'Linear fixed voltage regulator (e.g. 5.0 V from 9–12 V supply).',
    width: 80,
    height: 64,
    terminals: [
      { id: 'in', label: 'IN', role: 'Unregulated DC input', dx: -40, dy: -20, dir: 'left' },
      { id: 'gnd', label: 'GND', role: 'Ground reference', dx: 0, dy: 40, dir: 'down' },
      { id: 'out', label: 'OUT', role: 'Regulated output', dx: 40, dy: -20, dir: 'right' },
    ],
    defaultProps: { targetVoltage: 5.0 },
    properties: [
      { key: 'targetVoltage', label: 'Target Voltage', type: 'number', unit: 'V', min: 1.8, max: 15, step: 0.1 },
    ],
  },
  timer_555: {
    type: 'timer_555',
    name: '555 Timer IC',
    nameAr: 'مؤقت 555',
    shortName: '555 Timer',
    prefix: 'IC',
    category: 'analog_ic',
    support: 'partial',
    supportNote: 'Simplified astable pulse oscillator; external discharge/threshold pins are abstracted.',
    modelSummary: 'Internal astable oscillator driving OUT pin at set frequency.',
    description: 'Classic timing IC configured for square-wave oscillation.',
    width: 88,
    height: 80,
    terminals: [
      { id: 'vcc', label: 'VCC', role: 'Supply voltage', dx: -40, dy: -20, dir: 'left' },
      { id: 'gnd', label: 'GND', role: 'Ground return', dx: -40, dy: 20, dir: 'left' },
      { id: 'out', label: 'OUT', role: 'Timer pulse output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { frequency: 2, duty: 50 },
    properties: [
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.2, max: 20, step: 0.2 },
      { key: 'duty', label: 'Duty Cycle', type: 'number', unit: '%', min: 10, max: 90, step: 5 },
    ],
  },
  instrumentation_amp: {
    type: 'instrumentation_amp',
    name: 'Instrumentation Amp',
    nameAr: 'مكبر قياس دقيق',
    shortName: 'Inst Amp',
    prefix: 'INA',
    category: 'analog_ic',
    support: 'planned',
    supportNote: 'Three-op-amp CMRR precision differential model is in development.',
    modelSummary: 'Planned: differential bridge amplifier with Rgain.',
    description: 'Low-noise precision differential amplifier (coming soon).',
    width: 80,
    height: 64,
    terminals: [
      { id: 'inP', label: '+IN', role: 'Positive sensor input', dx: -40, dy: -20, dir: 'left' },
      { id: 'inN', label: '−IN', role: 'Negative sensor input', dx: -40, dy: 20, dir: 'left' },
      { id: 'out', label: 'OUT', role: 'Amplified output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { gain: 10 },
    properties: [
      { key: 'gain', label: 'Gain', type: 'number', unit: 'V/V', min: 1, max: 1000, step: 1 },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 6. الإلكترونيات الرقمية والشاشات (8)
  // ═══════════════════════════════════════════════════════
  logic_gate: {
    type: 'logic_gate',
    name: 'Logic Gate',
    nameAr: 'بوابة منطقية',
    shortName: 'Logic Gate',
    prefix: 'G',
    category: 'digital_displays',
    support: 'full',
    modelSummary: 'Digital Boolean evaluator with CMOS output stage (Ro = 25 Ω).',
    description: 'Configurable AND, OR, NOT, NAND, NOR, or XOR logic gate.',
    width: 80,
    height: 60,
    terminals: [
      { id: 'inA', label: 'A', role: 'Input A', dx: -40, dy: -20, dir: 'left' },
      { id: 'inB', label: 'B', role: 'Input B', dx: -40, dy: 20, dir: 'left' },
      { id: 'out', label: 'Y', role: 'Logic output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { gateType: 'AND', highVoltage: 5, threshold: 2.5 },
    properties: [
      {
        key: 'gateType',
        label: 'Gate Function',
        type: 'select',
        options: [
          { value: 'AND', label: 'AND' },
          { value: 'OR', label: 'OR' },
          { value: 'NOT', label: 'NOT (uses A)' },
          { value: 'NAND', label: 'NAND' },
          { value: 'NOR', label: 'NOR' },
          { value: 'XOR', label: 'XOR' },
        ],
      },
      { key: 'highVoltage', label: 'Logic High', type: 'number', unit: 'V', min: 1.8, max: 12, step: 0.1 },
      { key: 'threshold', label: 'Threshold', type: 'number', unit: 'V', min: 0.5, max: 6, step: 0.1 },
    ],
  },
  d_flipflop: {
    type: 'd_flipflop',
    name: 'D Flip-Flop',
    nameAr: 'قلاب D',
    shortName: 'D Flip-Flop',
    prefix: 'FF',
    category: 'digital_displays',
    support: 'partial',
    supportNote: 'Rising-edge triggered D latch (async preset/clear pins omitted).',
    modelSummary: 'Event-driven memory: on CLK ↑ edge, Q ← D, Q̄ ← ¬D.',
    description: 'Edge-triggered 1-bit digital storage element.',
    width: 80,
    height: 76,
    terminals: [
      { id: 'd', label: 'D', role: 'Data input', dx: -40, dy: -20, dir: 'left' },
      { id: 'clk', label: 'CLK', role: 'Rising-edge clock', dx: -40, dy: 20, dir: 'left' },
      { id: 'q', label: 'Q', role: 'Stored output', dx: 40, dy: -20, dir: 'right' },
      { id: 'qn', label: 'Q̄', role: 'Inverted output', dx: 40, dy: 20, dir: 'right' },
    ],
    defaultProps: { highVoltage: 5, threshold: 2.5 },
    properties: [
      { key: 'highVoltage', label: 'Logic High', type: 'number', unit: 'V', min: 1.8, max: 12, step: 0.5 },
      { key: 'threshold', label: 'Threshold', type: 'number', unit: 'V', min: 0.5, max: 6, step: 0.5 },
    ],
  },
  counter_4bit: {
    type: 'counter_4bit',
    name: '4-Bit Counter',
    nameAr: 'عداد ثنائي 4 بت',
    shortName: '4-Bit Cntr',
    prefix: 'CTR',
    category: 'digital_displays',
    support: 'planned',
    supportNote: 'Synchronous 4-bit ripple/binary counter is currently in development.',
    modelSummary: 'Planned: modulo-16 clocked counter (Q0..Q3).',
    description: 'Counts rising clock pulses from 0 to 15 in binary (coming soon).',
    width: 80,
    height: 84,
    terminals: [
      { id: 'clk', label: 'CLK', role: 'Clock input', dx: -40, dy: -20, dir: 'left' },
      { id: 'rst', label: 'RST', role: 'Reset input', dx: -40, dy: 20, dir: 'left' },
      { id: 'q0', label: 'Q0', role: 'Bit 0 (LSB)', dx: 40, dy: -20, dir: 'right' },
      { id: 'q1', label: 'Q1', role: 'Bit 1', dx: 40, dy: 20, dir: 'right' },
    ],
    defaultProps: {},
    properties: [],
  },
  seven_seg: {
    type: 'seven_seg',
    name: '7-Segment Display',
    nameAr: 'شاشة 7 قطع',
    shortName: '7-Segment',
    prefix: 'SEG',
    category: 'digital_displays',
    support: 'full',
    modelSummary: 'Common-cathode LED matrix: each segment illuminates above Vf.',
    description: 'Numeric display driven directly by 4 input pins (a, b, c, d) or hex test mode.',
    width: 80,
    height: 92,
    terminals: [
      { id: 'a', label: 'A', role: 'Segment A / BCD Bit 0', dx: -40, dy: -20, dir: 'left' },
      { id: 'b', label: 'B', role: 'Segment B / BCD Bit 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'c', label: 'C', role: 'Segment C / BCD Bit 2', dx: -40, dy: 20, dir: 'left' },
      { id: 'd', label: 'D', role: 'Segment D / BCD Bit 3', dx: -40, dy: 40, dir: 'left' },
      { id: 'gnd', label: 'COM', role: 'Common cathode (GND)', dx: 0, dy: 60, dir: 'down' },
    ],
    defaultProps: { decodeMode: 'bcd', threshold: 2.0 },
    properties: [
      {
        key: 'decodeMode',
        label: 'Input Mode',
        type: 'select',
        options: [
          { value: 'bcd', label: '4-Bit BCD (0–9/F)' },
          { value: 'direct', label: 'Direct Segments (A–D)' },
        ],
      },
      { key: 'threshold', label: 'Logic Threshold', type: 'number', unit: 'V', min: 0.5, max: 5, step: 0.1 },
    ],
  },
  lcd_16x2: {
    type: 'lcd_16x2',
    name: 'LCD Display (16×2)',
    nameAr: 'شاشة LCD',
    shortName: 'LCD 16×2',
    prefix: 'LCD',
    category: 'digital_displays',
    support: 'planned',
    supportNote: 'HD44780 character bus protocol simulation is currently in development.',
    modelSummary: 'Planned: 4/8-bit parallel character LCD driver.',
    description: 'Alphanumeric 16×2 backlit character display (coming soon).',
    width: 112,
    height: 64,
    terminals: [
      { id: 'vcc', label: 'VCC', role: '5 V supply', dx: -60, dy: -20, dir: 'left' },
      { id: 'gnd', label: 'GND', role: 'Ground', dx: -60, dy: 20, dir: 'left' },
    ],
    defaultProps: { text: 'ELECTRO LAB' },
    properties: [],
  },
  logic_probe: {
    type: 'logic_probe',
    name: 'Logic Probe',
    nameAr: 'مسبار منطقي',
    shortName: 'Logic Probe',
    prefix: 'LP',
    category: 'digital_displays',
    support: 'full',
    modelSummary: 'High-impedance digital voltage sampler (HIGH ≥ Vth, LOW < 0.8 V).',
    description: 'Displays crisp 1 (HIGH) / 0 (LOW) digital logic state at any node.',
    width: 56,
    height: 44,
    terminals: [
      { id: 'in', label: 'IN', role: 'Probe sense tip', dx: -40, dy: 0, dir: 'left' },
    ],
    defaultProps: { threshold: 2.5 },
    properties: [
      { key: 'threshold', label: 'HIGH Threshold', type: 'number', unit: 'V', min: 0.5, max: 12, step: 0.1 },
    ],
  },
  clock_gen: {
    type: 'clock_gen',
    name: 'Clock Generator',
    nameAr: 'مولد نبضات ساعة',
    shortName: 'Clock Gen',
    prefix: 'CLK',
    category: 'digital_displays',
    support: 'full',
    modelSummary: 'Single-pin digital clock referenced to GND (0 V / Vhigh).',
    description: 'Generates synchronous digital square wave for flip-flops and logic.',
    width: 60,
    height: 44,
    terminals: [
      { id: 'out', label: 'CLK', role: 'Clock output', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { frequency: 1.5, highVoltage: 5 },
    properties: [
      { key: 'frequency', label: 'Frequency', type: 'number', unit: 'Hz', min: 0.2, max: 20, step: 0.2 },
      { key: 'highVoltage', label: 'Logic High', type: 'number', unit: 'V', min: 1.8, max: 12, step: 0.5 },
    ],
  },
  arduino: {
    type: 'arduino',
    name: 'Arduino Uno',
    nameAr: 'أردوينو أونو',
    shortName: 'Arduino',
    prefix: 'MCU',
    category: 'digital_displays',
    support: 'partial',
    supportNote: 'Simulates regulated 5 V, GND, and manual digital outputs D13/D2/D3 (C++ firmware execution not simulated).',
    modelSummary: 'Interactive pin source bank (5 V, GND, D13, D2, D3).',
    description: 'Microcontroller block with toggleable 5 V digital output pins.',
    width: 120,
    height: 120,
    terminals: [
      { id: '5v', label: '5V', role: 'Regulated 5 V pin', dx: -60, dy: -40, dir: 'left' },
      { id: 'gnd', label: 'GND', role: 'Ground reference', dx: -60, dy: 40, dir: 'left' },
      { id: 'd13', label: 'D13', role: 'Digital pin 13', dx: 60, dy: -40, dir: 'right' },
      { id: 'd2', label: 'D2', role: 'Digital pin 2', dx: 60, dy: 0, dir: 'right' },
      { id: 'd3', label: 'D3', role: 'Digital pin 3', dx: 60, dy: 40, dir: 'right' },
    ],
    defaultProps: { d13High: true, d2High: false, d3High: false },
    properties: [
      { key: 'd13High', label: 'Pin D13 (5 V)', type: 'boolean' },
      { key: 'd2High', label: 'Pin D2 (5 V)', type: 'boolean' },
      { key: 'd3High', label: 'Pin D3 (5 V)', type: 'boolean' },
    ],
  },

  // ═══════════════════════════════════════════════════════
  // 7. الأحمال والمحركات (4)
  // ═══════════════════════════════════════════════════════
  lamp: {
    type: 'lamp',
    name: 'Incandescent Lamp',
    nameAr: 'مصباح متوهج',
    shortName: 'Lamp',
    prefix: 'LMP',
    category: 'loads_motors',
    support: 'full',
    modelSummary: 'Resistive filament load R = V²/P; glow tracks real power.',
    description: 'Light bulb whose filament illuminates proportionally to dissipated power.',
    width: 80,
    height: 52,
    terminals: [
      { id: 'a', label: 'A', role: 'Filament lead 1', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'B', role: 'Filament lead 2', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { resistance: 120, ratedPower: 1.0 },
    properties: [
      { key: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', min: 10, max: 5000, step: 10 },
      { key: 'ratedPower', label: 'Rated Power', type: 'number', unit: 'W', min: 0.1, max: 100, step: 0.5 },
    ],
  },
  dc_motor: {
    type: 'dc_motor',
    name: 'DC Motor',
    nameAr: 'محرك تيار مستمر',
    shortName: 'DC Motor',
    prefix: 'MOT',
    category: 'loads_motors',
    support: 'partial',
    supportNote: 'Steady-state armature resistance and RPM estimate (no mechanical inertia or back-EMF torque load).',
    modelSummary: 'Armature conductance G = 1/Ra; RPM ∝ Kv · V.',
    description: 'Brushed DC motor displaying rotation speed proportional to terminal voltage.',
    width: 80,
    height: 56,
    terminals: [
      { id: 'a', label: '+', role: 'Positive terminal', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: '−', role: 'Negative terminal', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { resistance: 45, kv: 150 },
    properties: [
      { key: 'resistance', label: 'Armature Resistance', type: 'number', unit: 'Ω', min: 5, max: 500, step: 5 },
      { key: 'kv', label: 'Speed Constant (Kv)', type: 'number', unit: 'RPM/V', min: 10, max: 2000, step: 10 },
    ],
  },
  buzzer: {
    type: 'buzzer',
    name: 'Buzzer',
    nameAr: 'طنان (بازر)',
    shortName: 'Buzzer',
    prefix: 'BZ',
    category: 'loads_motors',
    support: 'full',
    modelSummary: 'Resistive transducer active when |I| ≥ 2 mA.',
    description: 'Piezoelectric sounder indicating active tone when energized.',
    width: 80,
    height: 52,
    terminals: [
      { id: 'a', label: '+', role: 'Positive terminal', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: '−', role: 'Negative terminal', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { resistance: 250, minCurrentMa: 2, frequency: 2400 },
    properties: [
      { key: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', min: 20, max: 2000, step: 10 },
      { key: 'minCurrentMa', label: 'Threshold Current', type: 'number', unit: 'mA', min: 0.5, max: 50, step: 0.5 },
      { key: 'frequency', label: 'Tone Frequency', type: 'number', unit: 'Hz', min: 400, max: 5000, step: 50 },
    ],
  },
  servo_motor: {
    type: 'servo_motor',
    name: 'Servo Motor',
    nameAr: 'محرك سيرفو',
    shortName: 'Servo',
    prefix: 'SRV',
    category: 'loads_motors',
    support: 'planned',
    supportNote: 'PWM angle decoding (1–2 ms pulse width) is currently in development.',
    modelSummary: 'Planned: closed-loop PWM positional actuator.',
    description: 'Angle-controlled hobby servo motor (coming soon).',
    width: 80,
    height: 60,
    terminals: [
      { id: 'sig', label: 'SIG', role: 'PWM signal', dx: -40, dy: -20, dir: 'left' },
      { id: 'vcc', label: 'VCC', role: '5 V power', dx: -40, dy: 0, dir: 'left' },
      { id: 'gnd', label: 'GND', role: 'Ground', dx: -40, dy: 20, dir: 'left' },
    ],
    defaultProps: {},
    properties: [],
  },

  // ═══════════════════════════════════════════════════════
  // 8. أجهزة القياس والتحليل (4)
  // ═══════════════════════════════════════════════════════
  multimeter: {
    type: 'multimeter',
    name: 'Digital Multimeter',
    nameAr: 'ملتيميتر رقمي',
    shortName: 'Multimeter',
    prefix: 'DMM',
    category: 'instruments',
    support: 'full',
    modelSummary: 'V mode: 10 MΩ parallel; A mode: 1 mΩ series; Ω/W direct MNA readout.',
    description: 'Interactive live meter measuring Voltage (V), Current (A), Resistance (Ω), or Power (W).',
    width: 88,
    height: 64,
    terminals: [
      { id: 'pos', label: '+', role: 'Red probe (+)', dx: -40, dy: 0, dir: 'left' },
      { id: 'neg', label: '−', role: 'Black probe (−)', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { mode: 'V' },
    properties: [
      {
        key: 'mode',
        label: 'Measurement Mode',
        type: 'select',
        options: [
          { value: 'V', label: 'Voltage (V)' },
          { value: 'A', label: 'Current (A)' },
          { value: 'R', label: 'Resistance (Ω)' },
          { value: 'W', label: 'Power (W)' },
        ],
      },
    ],
  },
  oscilloscope_probe: {
    type: 'oscilloscope_probe',
    name: 'Oscilloscope Probe',
    nameAr: 'مسبار راسم إشارة',
    shortName: 'Scope Probe',
    prefix: 'OSC',
    category: 'instruments',
    support: 'full',
    modelSummary: 'High-Z (10 MΩ) sampler feeding live Oscilloscope traces.',
    description: 'Connect to any node to plot its voltage waveform over time.',
    width: 64,
    height: 44,
    terminals: [
      { id: 'in', label: 'CH', role: 'Signal probe tip', dx: -40, dy: 0, dir: 'left' },
    ],
    defaultProps: { channelName: 'CH1' },
    properties: [
      { key: 'channelName', label: 'Channel', type: 'text' },
    ],
  },
  logic_analyzer: {
    type: 'logic_analyzer',
    name: 'Logic Analyzer',
    nameAr: 'محلل منطقي',
    shortName: 'Logic Anlz.',
    prefix: 'LA',
    category: 'instruments',
    support: 'full',
    modelSummary: '4-channel high-Z digital sampler plotting timing waveforms.',
    description: 'Captures CH0–CH3 digital HIGH/LOW signals in the Logic Analyzer view.',
    width: 88,
    height: 92,
    terminals: [
      { id: 'ch0', label: 'CH0', role: 'Digital channel 0', dx: -40, dy: -40, dir: 'left' },
      { id: 'ch1', label: 'CH1', role: 'Digital channel 1', dx: -40, dy: -20, dir: 'left' },
      { id: 'ch2', label: 'CH2', role: 'Digital channel 2', dx: -40, dy: 20, dir: 'left' },
      { id: 'ch3', label: 'CH3', role: 'Digital channel 3', dx: -40, dy: 40, dir: 'left' },
    ],
    defaultProps: { threshold: 2.5 },
    properties: [
      { key: 'threshold', label: 'Logic Threshold', type: 'number', unit: 'V', min: 0.5, max: 12, step: 0.1 },
    ],
  },
  wattmeter: {
    type: 'wattmeter',
    name: 'Wattmeter',
    nameAr: 'مقياس قدرة',
    shortName: 'Wattmeter',
    prefix: 'WM',
    category: 'instruments',
    support: 'full',
    modelSummary: 'Inline shunt computing real-time power P = V · I.',
    description: 'Measures active voltage drop, current flow, and instantaneous power.',
    width: 84,
    height: 56,
    terminals: [
      { id: 'a', label: 'IN', role: 'Input side', dx: -40, dy: 0, dir: 'left' },
      { id: 'b', label: 'OUT', role: 'Load side', dx: 40, dy: 0, dir: 'right' },
    ],
    defaultProps: { shuntResistance: 0.01 },
    properties: [
      { key: 'shuntResistance', label: 'Shunt Resistance', type: 'number', unit: 'Ω', min: 0.001, max: 10, step: 0.01 },
    ],
  },
};

export const COMPONENT_LIST: ComponentDefinition[] = Object.values(COMPONENT_DEFINITIONS);

export const COMPONENT_COUNTS = {
  total: COMPONENT_LIST.length,
  full: COMPONENT_LIST.filter((c) => c.support === 'full').length,
  partial: COMPONENT_LIST.filter((c) => c.support === 'partial').length,
  planned: COMPONENT_LIST.filter((c) => c.support === 'planned').length,
};

export function getComponentsByCategory(cat: ComponentCategory): ComponentDefinition[] {
  return COMPONENT_LIST.filter((c) => c.category === cat);
}

/** Returns active terminal definitions (NOT gate hides input B visually & electrically). */
export function getComponentTerminals(comp: CircuitComponent): TerminalDef[] {
  const def = COMPONENT_DEFINITIONS[comp.type];
  if (comp.type === 'logic_gate' && comp.props.gateType === 'NOT') {
    return [
      { id: 'inA', label: 'A', role: 'Input A', dx: -40, dy: 0, dir: 'left' },
      { id: 'out', label: 'Y', role: 'Inverted output', dx: 40, dy: 0, dir: 'right' },
    ];
  }
  return def.terminals;
}

export function rotatePoint(dx: number, dy: number, rotation: Rotation): Point {
  const r = ((rotation % 360) + 360) % 360;
  switch (r) {
    case 90:
      return { x: -dy, y: dx };
    case 180:
      return { x: -dx, y: -dy };
    case 270:
      return { x: dy, y: -dx };
    default:
      return { x: dx, y: dy };
  }
}

export function getTerminalWorldPosition(comp: CircuitComponent, terminalId: string): Point {
  const term = getComponentTerminals(comp).find((t) => t.id === terminalId);
  if (!term) return { x: comp.x, y: comp.y };
  const rot = rotatePoint(term.dx, term.dy, comp.rotation);
  return { x: comp.x + rot.x, y: comp.y + rot.y };
}

export function isComponentType(value: unknown): value is ComponentType {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(COMPONENT_DEFINITIONS, value)
  );
}

export function getNextComponentLabel(type: ComponentType, existing: CircuitComponent[]): string {
  const def = isComponentType(type) ? COMPONENT_DEFINITIONS[type] : undefined;
  const prefix = def?.prefix ?? 'U';
  const used = new Set(existing.filter((c) => c.type === type).map((c) => c.label));
  let i = 1;
  while (used.has(`${prefix}${i}`)) {
    i++;
  }
  return `${prefix}${i}`;
}

export function createComponentInstance(
  type: ComponentType,
  x: number,
  y: number,
  existing: CircuitComponent[],
  id?: string,
  rotation: Rotation = 0,
  propOverrides?: Record<string, string | number | boolean>,
  customLabel?: string
): CircuitComponent {
  const def = COMPONENT_DEFINITIONS[type];
  return {
    id: id ?? `c_${type}_${Math.random().toString(36).slice(2, 9)}`,
    type,
    label: customLabel ?? getNextComponentLabel(type, existing),
    x: snapToGridValue(x),
    y: snapToGridValue(y),
    rotation,
    props: { ...def.defaultProps, ...(propOverrides ?? {}) },
  };
}

export function snapToGridValue(value: number, gridSize = GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

export function computePhotoresistance(lightLevel: number, darkResistance: number): number {
  const l = Math.max(0, Math.min(100, lightLevel)) / 100;
  // Drops smoothly from darkResistance down to ~200 Ω at 100% light
  return Math.max(150, darkResistance * Math.pow(0.005, l));
}

export function formatResistance(ohms: number): string {
  if (!Number.isFinite(ohms)) return '∞ Ω';
  const abs = Math.abs(ohms);
  if (abs >= 1e6) return `${(ohms / 1e6).toFixed(abs >= 1e7 ? 1 : 2)} MΩ`;
  if (abs >= 1e3) return `${(ohms / 1e3).toFixed(abs >= 1e4 ? 1 : 2)} kΩ`;
  if (abs >= 1) return `${ohms.toFixed(abs >= 10 ? 0 : 1)} Ω`;
  return `${(ohms * 1e3).toFixed(1)} mΩ`;
}

export function formatVoltage(volts: number): string {
  if (!Number.isFinite(volts)) return '—';
  const abs = Math.abs(volts);
  const v = abs < 1e-4 ? 0 : volts;
  if (abs > 0 && abs < 0.01) return `${(v * 1e3).toFixed(2)} mV`;
  return `${v.toFixed(2)} V`;
}

export function formatCurrent(amps: number): string {
  if (!Number.isFinite(amps)) return '—';
  const abs = Math.abs(amps);
  if (abs < 1e-9) return '0.00 A';
  if (abs < 1e-6) return `${(amps * 1e9).toFixed(1)} nA`;
  if (abs < 1e-3) return `${(amps * 1e6).toFixed(1)} µA`;
  if (abs < 1) return `${(amps * 1e3).toFixed(2)} mA`;
  return `${amps.toFixed(2)} A`;
}

export function formatPower(watts: number): string {
  if (!Number.isFinite(watts)) return '—';
  const abs = Math.abs(watts);
  if (abs < 1e-9) return '0.00 W';
  if (abs < 1e-3) return `${(watts * 1e6).toFixed(1)} µW`;
  if (abs < 1) return `${(watts * 1e3).toFixed(2)} mW`;
  return `${watts.toFixed(2)} W`;
}

export function formatCapacitance(microFarads: number): string {
  if (microFarads >= 1000) return `${(microFarads / 1000).toFixed(microFarads >= 10000 ? 1 : 2)} mF`;
  if (microFarads >= 1) return `${microFarads.toFixed(microFarads >= 10 ? 0 : 1)} µF`;
  return `${(microFarads * 1000).toFixed(0)} nF`;
}

export function formatInductance(milliHenries: number): string {
  if (milliHenries >= 1000) return `${(milliHenries / 1000).toFixed(2)} H`;
  return `${milliHenries.toFixed(milliHenries >= 10 ? 0 : 1)} mH`;
}

export function getComponentValueBadge(comp: CircuitComponent): string {
  const def = COMPONENT_DEFINITIONS[comp.type];
  if (def.support === 'planned') return 'Planned';
  switch (comp.type) {
    case 'resistor':
      return formatResistance(Number(comp.props.resistance));
    case 'potentiometer':
      return `${formatResistance(Number(comp.props.resistance))} · ${Number(comp.props.wiper)}%`;
    case 'photoresistor':
      return `${formatResistance(computePhotoresistance(Number(comp.props.lightLevel), Number(comp.props.darkResistance)))}`;
    case 'capacitor':
    case 'electrolytic_cap':
      return formatCapacitance(Number(comp.props.capacitance));
    case 'inductor':
      return formatInductance(Number(comp.props.inductance));
    case 'transformer':
      return `1:${Number(comp.props.ratio).toFixed(1)}`;
    case 'battery':
    case 'dc_source':
    case 'vcc_rail':
      return `${Number(comp.props.voltage).toFixed(1)} V`;
    case 'current_source':
      return `${Number(comp.props.currentMa)} mA`;
    case 'ac_source':
      return `${Number(comp.props.amplitude).toFixed(1)}V · ${Number(comp.props.frequency)}Hz`;
    case 'pulse_source':
      return `${Number(comp.props.frequency)}Hz · ${Number(comp.props.duty)}%`;
    case 'clock_gen':
      return `${Number(comp.props.frequency)} Hz`;
    case 'led':
      return `Vf ${Number(comp.props.forwardVoltage).toFixed(1)} V`;
    case 'diode':
    case 'schottky_diode':
      return `Vf ${Number(comp.props.forwardVoltage).toFixed(2)} V`;
    case 'zener_diode':
      return `Vz ${Number(comp.props.zenerVoltage).toFixed(1)} V`;
    case 'switch':
    case 'push_button':
      return comp.props.closed ? 'ON' : 'OFF';
    case 'spdt_switch':
      return `POS ${String(comp.props.position ?? 'a').toUpperCase()}`;
    case 'fuse':
      return comp.props.blown ? 'BLOWN' : `${Number(comp.props.ratedCurrentMa)} mA`;
    case 'relay':
      return `${Number(comp.props.coilResistance)} Ω`;
    case 'npn':
    case 'pnp':
      return `β=${Number(comp.props.beta)}`;
    case 'mosfet':
      return `Vth ${Number(comp.props.vth).toFixed(1)} V`;
    case 'opamp':
      return `±${Number(comp.props.railVoltage)} V`;
    case 'comparator':
      return `${Number(comp.props.highVoltage)} V`;
    case 'regulator_7805':
      return `${Number(comp.props.targetVoltage).toFixed(1)} V`;
    case 'timer_555':
      return `${Number(comp.props.frequency)} Hz`;
    case 'logic_gate':
      return String(comp.props.gateType);
    case 'd_flipflop':
      return 'D-FF';
    case 'seven_seg':
      return '7-SEG';
    case 'arduino':
      return '5V MCU';
    case 'lamp':
      return `${Number(comp.props.resistance)} Ω`;
    case 'dc_motor':
      return `${Number(comp.props.resistance)} Ω`;
    case 'buzzer':
      return `${Number(comp.props.resistance)} Ω`;
    case 'multimeter':
      return `DMM (${String(comp.props.mode ?? 'V')})`;
    case 'oscilloscope_probe':
      return String(comp.props.channelName ?? 'CH1');
    case 'logic_analyzer':
      return '4-CH';
    case 'wattmeter':
      return 'W';
    case 'ground':
      return '0 V';
    default:
      return '';
  }
}

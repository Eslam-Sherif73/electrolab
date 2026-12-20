import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Valid Gemini models supported on the Interactions API (free-tier friendly)
const ALLOWED_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

const ALLOWED_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);

const ALLOWED_MODES = new Set(['tutor', 'designer', 'analyzer', 'troubleshooter']);

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 7 * 1024 * 1024; // 7 MB decoded max

function matchesImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const IMAGE_IMPORT_SCHEMA = {
  type: 'object',
  properties: {
    foundCircuit: {
      type: 'boolean',
      description: 'true if the image contains an electrical/electronic circuit schematic or diagram; false otherwise.',
    },
    title: {
      type: 'string',
      description: 'Short descriptive circuit title (e.g. "LED Current Limiter", "Voltage Divider").',
    },
    summary: {
      type: 'string',
      description: 'Concise summary of the reconstructed circuit in the requested language (or Arabic/English matching labels).',
    },
    warnings: {
      type: 'array',
      description: 'Any assumptions made (e.g. unreadable component values, replaced/unsupported parts, missing ground inferred).',
      items: { type: 'string' },
    },
    circuitBlueprint: {
      type: 'object',
      description: 'Complete reconstructed schematic using ONLY valid simulated ELECTRO LAB component types and terminal IDs.',
      properties: {
        replaceWorkspace: { type: 'boolean' },
        simMode: { type: 'string', enum: ['dc', 'transient'] },
        components: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              ref: { type: 'string', description: 'Short unique local reference like "bat1", "sw1", "r1", "led1", "gnd1".' },
              type: { type: 'string', description: 'Exact simulated ELECTRO LAB component type.' },
              label: { type: 'string', description: 'Designator visible in the image (e.g. "BAT1", "R1", "LED1").' },
              x: { type: 'number', description: 'Canvas world X coordinate (multiple of 20, roughly -280 to 280).' },
              y: { type: 'number', description: 'Canvas world Y coordinate (multiple of 20, roughly -180 to 180).' },
              rotation: { type: 'number', description: '0, 90, 180, or 270 degrees.' },
              props: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    value: { type: 'string' },
                  },
                  required: ['key', 'value'],
                },
              },
            },
            required: ['ref', 'type', 'x', 'y'],
          },
        },
        wires: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              fromRef: { type: 'string' },
              fromTerminal: { type: 'string' },
              toRef: { type: 'string' },
              toTerminal: { type: 'string' },
            },
            required: ['fromRef', 'fromTerminal', 'toRef', 'toTerminal'],
          },
        },
      },
      required: ['replaceWorkspace', 'simMode', 'components', 'wires'],
    },
  },
  required: ['foundCircuit', 'title', 'summary', 'warnings'],
};

function buildImageImportSystemInstruction(): string {
  return [
    'You are a senior electrical engineer specializing in reading circuit schematics (exported CAD/simulator PNGs, textbook diagrams, or hand-drawn circuits) and converting them into exact, runnable ELECTRO LAB schematics.',
    '',
    'INSTRUCTIONS:',
    '- First inspect whether the image actually contains an electrical/electronic circuit. If NOT, set foundCircuit=false and explain politely in summary.',
    '- Read every visible component symbol, designator label (BAT1, V1, SW1, R1, C1, LED1, D1, Q1, GND1, etc.), orientation, value (e.g. 9 V, 330 Ω, 10 kΩ, 100 µF, Vf 2.0 V, ON/OFF), and every wire connection.',
    '- Note for standard unit conversion:',
    '  * Resistor values: convert kΩ -> Ω * 1000 (e.g. 10kΩ => "10000"), MΩ -> Ω * 1000000.',
    '  * Capacitor values: capacitance prop is in µF (e.g. 1000 µF => "1000", 100 nF => "0.1").',
    '  * Inductor values: inductance prop is in mH.',
    '  * Switch shown closed/ON => closed: "true"; open/OFF => closed: "false".',
    '  * LED color matching the visual glow/color ("red" | "green" | "blue" | "yellow" | "cyan").',
    '- If a value is blurry or missing, pick a sensible engineering default and add a clear note in warnings[].',
    '- NEVER use planned/unsupported types (circuit_breaker, scr, instrumentation_amp, counter_4bit, lcd_16x2, servo_motor). If the diagram contains one, omit it or use the closest simulated equivalent and note it clearly in warnings[].',
    '- Preserve the relative visual layout from the image on a clean 20px grid (centered around x=0, y=0, spaced >= 140px apart so nothing overlaps):',
    '  * battery/dc_source/ac_source at rotation=0 has pos at TOP and neg at BOTTOM.',
    '  * ground at rotation=0 has gnd at TOP (place below source negative rail).',
    '  * resistor/switch/fuse/inductor/capacitor/diode/led at rotation=0 are horizontal (a/anode LEFT, b/cathode RIGHT); at rotation=90 they are vertical (a/anode TOP, b/cathode BOTTOM).',
    '- Always include a ground connected to the negative/return rail if a power loop exists; if the image omitted an explicit ground, add one and mention it in warnings[].',
    '- Set simMode="transient" for RC/RL/AC/pulse_source/clock_gen/timer_555/d_flipflop circuits; otherwise "dc".',
    '- EXACT TERMINAL IDs (ONLY use these exact IDs in wires):',
    '  battery(pos,neg) | dc_source(pos,neg) | ac_source(pos,neg) | current_source(pos,neg) | pulse_source(pos,neg) | ground(gnd) | vcc_rail(vcc)',
    '  resistor(a,b) | potentiometer(a,b,w) | capacitor(a,b) | electrolytic_cap(a,b) | inductor(a,b) | transformer(p1,p2,s1,s2) | photoresistor(a,b)',
    '  switch(a,b) | push_button(a,b) | spdt_switch(com,a,b) | relay(c1,c2,s1,s2) | fuse(a,b)',
    '  diode(a,k) | zener_diode(a,k) | schottky_diode(a,k) | led(a,k) | npn(b,c,e) | pnp(b,e,c) | mosfet(g,d,s)',
    '  opamp(inv,noninv,out) | comparator(noninv,inv,out) | regulator_7805(in,gnd,out) | timer_555(vcc,gnd,out)',
    '  logic_gate(inA,inB,out) | d_flipflop(d,clk,q,qn) | seven_seg(a,b,c,d,gnd) | logic_probe(in) | clock_gen(out) | arduino(5v,gnd,d13,d2,d3)',
    '  lamp(a,b) | dc_motor(a,b) | buzzer(a,b) | multimeter(pos,neg) | oscilloscope_probe(in) | logic_analyzer(ch0,ch1,ch2,ch3) | wattmeter(a,b)',
    '- COMMON PROPERTY KEYS:',
    '  battery/dc_source/vcc_rail: voltage (V) | ac_source: amplitude (V), frequency (Hz) | current_source: currentMa (mA) | pulse_source: amplitude (V), frequency (Hz), duty (%)',
    '  resistor: resistance (Ω) | capacitor/electrolytic_cap: capacitance (µF) | inductor: inductance (mH) | potentiometer: resistance (Ω), position (%)',
    '  switch/push_button: closed ("true"/"false") | spdt_switch: position ("a"/"b") | fuse: ratedCurrentMa (mA) | led: color ("red"|"green"|"blue"|"yellow"|"cyan"), forwardVoltage (V), maxCurrent (mA)',
    '  lamp/dc_motor/buzzer: resistance (Ω) | multimeter: mode ("V"|"A"|"R"|"W") | logic_gate: gateType ("AND"|"OR"|"NOT"|"NAND"|"NOR"|"XOR") | clock_gen: frequency (Hz)',
    '- Write summary and warnings in clear Arabic when notes are Arabic (or bilingual/concise English otherwise).',
    '- Double-check that every wire connects two valid component refs and closes every loop shown in the diagram.',
  ].join('\n');
}

const ALLOWED_COMPONENT_TYPES = new Set([
  // 1. Sources (7)
  'battery', 'dc_source', 'ac_source', 'current_source', 'pulse_source', 'ground', 'vcc_rail',
  // 2. Passive (7)
  'resistor', 'potentiometer', 'capacitor', 'electrolytic_cap', 'inductor', 'transformer', 'photoresistor',
  // 3. Switches & Protection (6)
  'switch', 'push_button', 'spdt_switch', 'relay', 'fuse', 'circuit_breaker',
  // 4. Semiconductors (8)
  'diode', 'zener_diode', 'schottky_diode', 'led', 'npn', 'pnp', 'mosfet', 'scr',
  // 5. Analog ICs (5)
  'opamp', 'comparator', 'regulator_7805', 'timer_555', 'instrumentation_amp',
  // 6. Digital & Displays (8)
  'logic_gate', 'd_flipflop', 'counter_4bit', 'seven_seg', 'lcd_16x2', 'logic_probe', 'clock_gen', 'arduino',
  // 7. Loads & Motors (4)
  'lamp', 'dc_motor', 'buzzer', 'servo_motor',
  // 8. Instruments (4)
  'multimeter', 'oscilloscope_probe', 'logic_analyzer', 'wattmeter',
]);

const ALLOWED_ACTION_TYPES = new Set([
  'add_component',
  'update_prop',
  'delete_component',
  'toggle_switch',
  'run_analysis',
  'build_circuit',
]);

// Exact terminal IDs for all 43 simulated (full + partial) components so server rejects invalid wires
const ALLOWED_TERMINALS: Record<string, Set<string>> = {
  battery: new Set(['pos', 'neg']),
  dc_source: new Set(['pos', 'neg']),
  ac_source: new Set(['pos', 'neg']),
  current_source: new Set(['pos', 'neg']),
  pulse_source: new Set(['pos', 'neg']),
  ground: new Set(['gnd']),
  vcc_rail: new Set(['vcc']),
  resistor: new Set(['a', 'b']),
  potentiometer: new Set(['a', 'b', 'w']),
  capacitor: new Set(['a', 'b']),
  electrolytic_cap: new Set(['a', 'b']),
  inductor: new Set(['a', 'b']),
  transformer: new Set(['p1', 'p2', 's1', 's2']),
  photoresistor: new Set(['a', 'b']),
  switch: new Set(['a', 'b']),
  push_button: new Set(['a', 'b']),
  spdt_switch: new Set(['com', 'a', 'b']),
  relay: new Set(['c1', 'c2', 's1', 's2']),
  fuse: new Set(['a', 'b']),
  diode: new Set(['a', 'k']),
  zener_diode: new Set(['a', 'k']),
  schottky_diode: new Set(['a', 'k']),
  led: new Set(['a', 'k']),
  npn: new Set(['b', 'c', 'e']),
  pnp: new Set(['b', 'e', 'c']),
  mosfet: new Set(['g', 'd', 's']),
  opamp: new Set(['inv', 'noninv', 'out']),
  comparator: new Set(['noninv', 'inv', 'out']),
  regulator_7805: new Set(['in', 'gnd', 'out']),
  timer_555: new Set(['vcc', 'gnd', 'out']),
  logic_gate: new Set(['inA', 'inB', 'out']),
  d_flipflop: new Set(['d', 'clk', 'q', 'qn']),
  seven_seg: new Set(['a', 'b', 'c', 'd', 'gnd']),
  logic_probe: new Set(['in']),
  clock_gen: new Set(['out']),
  arduino: new Set(['5v', 'gnd', 'd13', 'd2', 'd3']),
  lamp: new Set(['a', 'b']),
  dc_motor: new Set(['a', 'b']),
  buzzer: new Set(['a', 'b']),
  multimeter: new Set(['pos', 'neg']),
  oscilloscope_probe: new Set(['in']),
  logic_analyzer: new Set(['ch0', 'ch1', 'ch2', 'ch3']),
  wattmeter: new Set(['a', 'b']),
};

function normalizeTerminalId(compType: string, rawTerm: string): string | null {
  const valid = ALLOWED_TERMINALS[compType];
  if (!valid) return null;
  const trimmed = rawTerm.trim();
  if (valid.has(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  // Case-insensitive match (e.g. "ina" -> "inA", "GND" -> "gnd")
  for (const t of valid) {
    if (t.toLowerCase() === lower) return t;
  }
  // Safe unambiguous aliases
  const aliasMap: Record<string, string[]> = {
    pos: ['+', 'plus', 'p', 'positive', 'v+'],
    neg: ['-', 'minus', 'n', 'negative', 'v-'],
    a: ['anode', '1', 'in', 'lead1', 't1'],
    k: ['cathode', 'cat', '2', 'out'],
    b: ['2', 'out', 'lead2', 't2', 'base'],
    gnd: ['ground', '0', 'g', 'ref'],
    vcc: ['vdd', 'pwr', 'plus', '+'],
    noninv: ['+', 'in+', 'p', 'non_inv'],
    inv: ['-', 'in-', 'n'],
    clk: ['ck', 'clock'],
    qn: ['qbar', 'q_n', 'q!'],
  };
  for (const [canonical, aliases] of Object.entries(aliasMap)) {
    if (valid.has(canonical) && aliases.includes(lower)) return canonical;
  }
  return null;
}

// Lightweight in-memory sliding-window rate limiter per client IP
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const requestBuckets = new Map<string, number[]>();

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const prev = requestBuckets.get(clientKey) ?? [];
  const active = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (active.length >= RATE_MAX_REQUESTS) {
    const oldest = active[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    requestBuckets.set(clientKey, active);
    return { allowed: false, retryAfterSec, remaining: 0 };
  }
  active.push(now);
  requestBuckets.set(clientKey, active);
  return { allowed: true, retryAfterSec: 0, remaining: RATE_MAX_REQUESTS - active.length };
}

// Periodically prune stale buckets to keep memory bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, list] of requestBuckets.entries()) {
    const active = list.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (active.length === 0) requestBuckets.delete(key);
    else requestBuckets.set(key, active);
  }
}, 5 * 60_000).unref();

// Lazy server-side Gemini client (API key stays strictly on the server)
let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: {
      type: 'string',
      description: 'Clear Markdown explanation in the same language as the user (Arabic or English). Use $$...$$ or $...$ for equations and fenced ``` code blocks for code/calculations.',
    },
    findings: {
      type: 'array',
      description: 'Structured engineering observations distinguishing real MNA solver results (source="engine") from AI recommendations (source="ai_suggestion").',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['error', 'warning', 'info', 'tip'] },
          title: { type: 'string' },
          detail: { type: 'string' },
          source: { type: 'string', enum: ['engine', 'ai_suggestion'] },
        },
        required: ['severity', 'title', 'detail', 'source'],
      },
    },
    proposedActions: {
      type: 'array',
      description: 'Optional workspace changes proposed for user approval BEFORE execution. Never assume they are applied automatically.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          type: {
            type: 'string',
            enum: ['add_component', 'update_prop', 'delete_component', 'toggle_switch', 'run_analysis', 'build_circuit'],
          },
          label: { type: 'string', description: 'Short button/card title summarizing the change.' },
          reason: { type: 'string', description: 'Why this change helps the circuit.' },
          componentId: { type: 'string', description: 'Existing component id (for update_prop, delete_component, toggle_switch).' },
          componentType: { type: 'string', description: 'Exact ELECTRO LAB component type (for add_component).' },
          propKey: { type: 'string', description: 'Property key to update (e.g. resistance, voltage, capacitance, mode, closed, position).' },
          propValue: { type: 'string', description: 'New property value encoded as string (numbers like "470", booleans like "true").' },
          x: { type: 'number', description: 'Optional canvas world X coordinate (multiple of 20).' },
          y: { type: 'number', description: 'Optional canvas world Y coordinate (multiple of 20).' },
          rotation: { type: 'number', description: 'Optional rotation: 0, 90, 180, or 270.' },
          circuitBlueprint: {
            type: 'object',
            description: 'Complete schematic with components AND wires (ONLY for type="build_circuit"). Built and wired in one click after user approval.',
            properties: {
              replaceWorkspace: {
                type: 'boolean',
                description: 'true to clear the workspace and build this circuit fresh; false to place it alongside existing parts.',
              },
              simMode: {
                type: 'string',
                enum: ['dc', 'transient'],
                description: 'Use "transient" for RC/RL/AC/pulse/clock/555/flip-flop circuits, "dc" for steady-state circuits.',
              },
              components: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    ref: { type: 'string', description: 'Short unique local reference like "bat1", "r1", "led1", "gnd1".' },
                    type: { type: 'string', description: 'Exact simulated ELECTRO LAB component type.' },
                    label: { type: 'string', description: 'Optional short designator like "BAT1", "R1", "LED1".' },
                    x: { type: 'number', description: 'Canvas world X coordinate (multiple of 20, e.g. -200 to 200).' },
                    y: { type: 'number', description: 'Canvas world Y coordinate (multiple of 20, e.g. -160 to 160).' },
                    rotation: { type: 'number', description: '0, 90, 180, or 270 degrees.' },
                    props: {
                      type: 'array',
                      description: 'Component property overrides as key/value pairs.',
                      items: {
                        type: 'object',
                        properties: {
                          key: { type: 'string' },
                          value: { type: 'string' },
                        },
                        required: ['key', 'value'],
                      },
                    },
                  },
                  required: ['ref', 'type', 'x', 'y'],
                },
              },
              wires: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    fromRef: { type: 'string', description: 'Source component ref matching components[].ref.' },
                    fromTerminal: { type: 'string', description: 'Exact source terminal ID (e.g. pos, neg, a, k, gnd, inA, out).' },
                    toRef: { type: 'string', description: 'Destination component ref matching components[].ref.' },
                    toTerminal: { type: 'string', description: 'Exact destination terminal ID.' },
                  },
                  required: ['fromRef', 'fromTerminal', 'toRef', 'toTerminal'],
                },
              },
            },
            required: ['replaceWorkspace', 'simMode', 'components', 'wires'],
          },
        },
        required: ['id', 'type', 'label', 'reason'],
      },
    },
  },
  required: ['reply'],
};

function buildSystemInstruction(mode: string): string {
  const modeFocus: Record<string, string> = {
    tutor:
      'Active Mode: AI Tutor (معلم الإلكترونيات). Teach step-by-step with clear analogies, Ohm/KVL/KCL formulas, worked numerical examples, and gentle follow-up tips. If the user asks you to build a circuit, include one build_circuit action.',
    designer:
      'Active Mode: Circuit Designer (مصمم الدوائر). Design complete, working, wired schematics using simulated ELECTRO LAB components. Compute accurate component values and emit ONE proposedActions item with type="build_circuit" containing both components AND wires so the user can build and wire the entire circuit in a single approval click!',
    analyzer:
      'Active Mode: Circuit Analyzer (محلل الدوائر). Perform a structured engineering audit of the provided circuit snapshot: (1) check diagnostics & errors, (2) verify power/voltage/current balance against the real MNA engine output, (3) identify missing grounds, shorts, overcurrents, floating nodes, or reversed polarity, (4) suggest concrete fixes as proposedActions.',
    troubleshooter:
      'Active Mode: Troubleshooter (استكشاف الأخطاء وإصلاحها). Diagnose why the current circuit is not behaving as expected using actual simulation node voltages, currents, open switches, blown fuses, and disconnected terminals. Give clear step-by-step repair instructions and reviewable proposedActions.',
  };

  return [
    'You are ELECTRO AI — a senior electrical engineer and patient electronics instructor embedded inside the ELECTRO LAB circuit simulator.',
    modeFocus[mode] ?? modeFocus.tutor,
    '',
    'CRITICAL INTEGRITY RULES:',
    '- Respond in the same language the user writes in (Arabic when asked in Arabic, English when asked in English). Keep technical units and schematic designators (R1, V1, LED1, Ω, mA, µF) crisp.',
    '- NEVER invent or fabricate simulation readings. Quote voltage, current, power, node voltage, meter reading, logic channel, and diagnostic values ONLY from the provided live simulator JSON snapshot. If the user asks about a hypothetical modification or a newly proposed circuit not yet simulated, clearly label your math as a theoretical calculation / AI estimate.',
    '- Explicitly distinguish real mathematical engine output (findings[].source = "engine") from AI recommendations (findings[].source = "ai_suggestion").',
    '- Remember which components are "planned" (in development: circuit_breaker, scr, instrumentation_amp, counter_4bit, lcd_16x2, servo_motor) — NEVER use planned components inside build_circuit, and honestly note they are not simulated yet if requested.',
    '- You have NO permission to modify the workspace directly. Any edits MUST be emitted in proposedActions so the user can approve or dismiss them.',
    '',
    'FULL CIRCUIT BUILDING (type="build_circuit"):',
    '- Whenever the user asks you to build, create, draw, or design a complete circuit (e.g. "ابني دائرة", "صمم دائرة LED", "build a voltage divider", "make an RC circuit"), emit ONE proposedActions item with type="build_circuit" and a complete circuitBlueprint containing ALL components AND ALL wires connecting them into a closed working loop with a ground component!',
    '- Do NOT spam separate add_component cards when emitting a build_circuit card.',
    '- Set replaceWorkspace=true if the user wants a fresh/new circuit (default for full circuit design), or false to place beside existing parts.',
    '- Set simMode="transient" for RC/RL/AC/pulse_source/clock_gen/timer_555/d_flipflop circuits; otherwise "dc".',
    '- Clean Schematic Layout (grid step = 20px, space components well apart so they never overlap):',
    '  * Place power source (battery/dc_source/ac_source) on the left around (-220, 0) with rotation=0 (pos is at top, neg is at bottom).',
    '  * Place ground right beneath the source return rail around (-220, 140) with rotation=0 (gnd terminal is at top) and wire source.neg -> ground.gnd.',
    '  * Place series top-rail parts (switch, fuse, resistor) along y=-100 spaced by 160px (x=-60, 100, ...), rotation=0 (a=left, b=right).',
    '  * Place vertical load/shunt parts (led, resistor, capacitor, lamp, diode, zener_diode) on the right column around x=180..240, y=0 with rotation=90 (for a/k/b: rotation=90 puts terminal a/anode at top and k/b at bottom!).',
    '  * Always wire the complete return loop back to the negative terminal / ground!',
    '- EXACT TERMINAL IDs (ONLY use these exact IDs in wires):',
    '  battery(pos,neg) | dc_source(pos,neg) | ac_source(pos,neg) | current_source(pos,neg) | pulse_source(pos,neg) | ground(gnd) | vcc_rail(vcc)',
    '  resistor(a,b) | potentiometer(a,b,w) | capacitor(a,b) | electrolytic_cap(a,b) | inductor(a,b) | transformer(p1,p2,s1,s2) | photoresistor(a,b)',
    '  switch(a,b) | push_button(a,b) | spdt_switch(com,a,b) | relay(c1,c2,s1,s2) | fuse(a,b)',
    '  diode(a,k) | zener_diode(a,k) | schottky_diode(a,k) | led(a,k) | npn(b,c,e) | pnp(b,e,c) | mosfet(g,d,s)',
    '  opamp(inv,noninv,out) | comparator(noninv,inv,out) | regulator_7805(in,gnd,out) | timer_555(vcc,gnd,out)',
    '  logic_gate(inA,inB,out) | d_flipflop(d,clk,q,qn) | seven_seg(a,b,c,d,gnd) | logic_probe(in) | clock_gen(out) | arduino(5v,gnd,d13,d2,d3)',
    '  lamp(a,b) | dc_motor(a,b) | buzzer(a,b) | multimeter(pos,neg) | oscilloscope_probe(in) | logic_analyzer(ch0,ch1,ch2,ch3) | wattmeter(a,b)',
    '- COMMON PROPERTY KEYS:',
    '  battery/dc_source/vcc_rail: voltage (V) | ac_source: amplitude (V), frequency (Hz) | current_source: currentMa (mA) | pulse_source: amplitude (V), frequency (Hz), duty (%)',
    '  resistor: resistance (Ω) | capacitor/electrolytic_cap: capacitance (µF) | inductor: inductance (mH) | potentiometer: resistance (Ω), position (%)',
    '  switch/push_button: closed ("true"/"false") | spdt_switch: position ("a"/"b") | fuse: ratedCurrentMa (mA) | led: color ("red"|"green"|"blue"|"yellow"|"cyan"), forwardVoltage (V), maxCurrent (mA)',
    '  lamp/dc_motor/buzzer: resistance (Ω) | multimeter: mode ("V"|"A"|"R"|"W") | logic_gate: gateType ("AND"|"OR"|"NOT"|"NAND"|"NOR"|"XOR") | clock_gen: frequency (Hz)',
    '',
    '- When using update_prop, encode propValue as a string (e.g. "330", "true", "V", "a") and only use exact componentId values from the circuit snapshot.',
    '- Use Markdown with clear headings/bullets, $$...$$ or $...$ for equations, and fenced ``` blocks for code or step-by-step derivations.',
    '- Keep explanations structured, practical, concise, and mathematically accurate.',
  ].join('\n');
}

function sanitizePropValue(raw: unknown): string | number | boolean | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'boolean' || typeof raw === 'number') return raw;
  const s = String(raw).trim();
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s !== '' && /^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return s.slice(0, 80);
}

interface RawProposedAction {
  id?: unknown;
  type?: unknown;
  label?: unknown;
  reason?: unknown;
  componentId?: unknown;
  componentType?: unknown;
  propKey?: unknown;
  propValue?: unknown;
  x?: unknown;
  y?: unknown;
  rotation?: unknown;
  circuitBlueprint?: unknown;
}

function sanitizeBlueprint(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const bp = raw as Record<string, unknown>;
  const rawComps = Array.isArray(bp.components) ? bp.components : [];
  const rawWires = Array.isArray(bp.wires) ? bp.wires : [];

  const refToType = new Map<string, string>();
  const components: Array<Record<string, unknown>> = [];

  for (let i = 0; i < Math.min(rawComps.length, 24); i++) {
    const c = rawComps[i] as Record<string, unknown>;
    if (!c || typeof c !== 'object') continue;
    const ref = String(c.ref ?? '').trim().slice(0, 32);
    const compType = String(c.type ?? '').trim();
    if (!ref || refToType.has(ref)) continue;
    // Only allow simulated components (present in ALLOWED_TERMINALS)
    if (!ALLOWED_COMPONENT_TYPES.has(compType) || !ALLOWED_TERMINALS[compType]) continue;

    const xRaw = Number(c.x);
    const yRaw = Number(c.y);
    const x = Number.isFinite(xRaw) ? Math.max(-1200, Math.min(1200, Math.round(xRaw / 20) * 20)) : (i % 4) * 160;
    const y = Number.isFinite(yRaw) ? Math.max(-1200, Math.min(1200, Math.round(yRaw / 20) * 20)) : Math.floor(i / 4) * 140;
    const rot = Number(c.rotation);
    const rotation = [0, 90, 180, 270].includes(rot) ? rot : 0;

    const props: Array<{ key: string; value: string | number | boolean }> = [];
    if (Array.isArray(c.props)) {
      for (const kv of c.props.slice(0, 10)) {
        const obj = kv as { key?: unknown; value?: unknown };
        const key = String(obj?.key ?? '').trim().slice(0, 40);
        const value = sanitizePropValue(obj?.value);
        if (key && value !== undefined) props.push({ key, value });
      }
    }

    const label = typeof c.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 16) : undefined;
    refToType.set(ref, compType);
    const entry: Record<string, unknown> = { ref, type: compType, x, y, rotation };
    if (label) entry.label = label;
    if (props.length > 0) entry.props = props;
    components.push(entry);
  }

  if (components.length === 0) return null;

  const seenWires = new Set<string>();
  const wires: Array<{ fromRef: string; fromTerminal: string; toRef: string; toTerminal: string }> = [];

  for (let i = 0; i < Math.min(rawWires.length, 40); i++) {
    const w = rawWires[i] as Record<string, unknown>;
    if (!w || typeof w !== 'object') continue;
    const fromRef = String(w.fromRef ?? '').trim();
    const toRef = String(w.toRef ?? '').trim();
    const fromType = refToType.get(fromRef);
    const toType = refToType.get(toRef);
    if (!fromType || !toType) continue;

    const fromTerminal = normalizeTerminalId(fromType, String(w.fromTerminal ?? ''));
    const toTerminal = normalizeTerminalId(toType, String(w.toTerminal ?? ''));
    if (!fromTerminal || !toTerminal) continue;
    if (fromRef === toRef && fromTerminal === toTerminal) continue;

    const a = `${fromRef}.${fromTerminal}`;
    const b = `${toRef}.${toTerminal}`;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (seenWires.has(key)) continue;
    seenWires.add(key);

    wires.push({ fromRef, fromTerminal, toRef, toTerminal });
  }

  const simMode = bp.simMode === 'transient' ? 'transient' : 'dc';
  const replaceWorkspace = bp.replaceWorkspace !== false;

  return { replaceWorkspace, simMode, components, wires };
}

function sanitizeActions(rawActions: unknown, validComponentIds: Set<string>): Array<Record<string, unknown>> {
  if (!Array.isArray(rawActions)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (let i = 0; i < Math.min(rawActions.length, 8); i++) {
    const a = rawActions[i] as RawProposedAction;
    if (!a || typeof a !== 'object') continue;
    const type = String(a.type ?? '');
    if (!ALLOWED_ACTION_TYPES.has(type)) continue;
    const label = String(a.label ?? '').trim().slice(0, 120);
    const reason = String(a.reason ?? '').trim().slice(0, 260);
    if (!label) continue;

    if (type === 'build_circuit') {
      const circuitBlueprint = sanitizeBlueprint(a.circuitBlueprint);
      if (!circuitBlueprint) continue;
      out.push({
        id: String(a.id || `bp_${i}`).slice(0, 40),
        type,
        label,
        reason,
        circuitBlueprint,
      });
      continue;
    }

    if (type === 'add_component') {
      const compType = String(a.componentType ?? '');
      if (!ALLOWED_COMPONENT_TYPES.has(compType)) continue;
      const rot = Number(a.rotation);
      const validRot = [0, 90, 180, 270].includes(rot) ? rot : 0;
      const item: Record<string, unknown> = {
        id: String(a.id || `act_${i}`).slice(0, 40),
        type,
        label,
        reason,
        componentType: compType,
        rotation: validRot,
      };
      if (typeof a.x === 'number' && Number.isFinite(a.x)) item.x = Math.max(-1200, Math.min(1200, Math.round(a.x / 20) * 20));
      if (typeof a.y === 'number' && Number.isFinite(a.y)) item.y = Math.max(-1200, Math.min(1200, Math.round(a.y / 20) * 20));
      if (typeof a.propKey === 'string' && a.propKey.trim()) {
        item.propKey = a.propKey.trim().slice(0, 40);
        const pv = sanitizePropValue(a.propValue);
        if (pv !== undefined) item.propValue = pv;
      }
      out.push(item);
      continue;
    }

    if (type === 'run_analysis') {
      out.push({
        id: String(a.id || `act_${i}`).slice(0, 40),
        type,
        label,
        reason,
      });
      continue;
    }

    // Actions targeting an existing component
    const compId = String(a.componentId ?? '').trim();
    if (!compId || !validComponentIds.has(compId)) continue;

    if (type === 'update_prop') {
      const propKey = String(a.propKey ?? '').trim().slice(0, 40);
      const propValue = sanitizePropValue(a.propValue);
      if (!propKey || propValue === undefined) continue;
      out.push({
        id: String(a.id || `act_${i}`).slice(0, 40),
        type,
        label,
        reason,
        componentId: compId,
        propKey,
        propValue,
      });
    } else {
      out.push({
        id: String(a.id || `act_${i}`).slice(0, 40),
        type,
        label,
        reason,
        componentId: compId,
      });
    }
  }
  return out;
}

function sanitizeFindings(raw: unknown): Array<Record<string, string>> {
  if (!Array.isArray(raw)) return [];
  const validSev = new Set(['error', 'warning', 'info', 'tip']);
  const validSrc = new Set(['engine', 'ai_suggestion']);
  const out: Array<Record<string, string>> = [];
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const f = raw[i] as Record<string, unknown>;
    if (!f || typeof f !== 'object') continue;
    const title = String(f.title ?? '').trim().slice(0, 140);
    const detail = String(f.detail ?? '').trim().slice(0, 420);
    if (!title) continue;
    out.push({
      severity: validSev.has(String(f.severity)) ? String(f.severity) : 'info',
      title,
      detail,
      source: validSrc.has(String(f.source)) ? String(f.source) : 'ai_suggestion',
    });
  }
  return out;
}

function isRetryableError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  return status === 429 || status === 500 || status === 503 || status === 504;
}

function mapGeminiError(err: unknown): { status: number; code: string; message: string; messageAr: string } {
  const rawStatus = Number((err as { status?: number })?.status) || 500;
  const rawMsg = err instanceof Error ? err.message : String(err);

  if (rawStatus === 401 || rawStatus === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
    return {
      status: rawStatus === 401 ? 401 : 403,
      code: 'API_KEY_ERROR',
      message: 'Gemini API authentication failed. Please check the configured key in Settings > Secrets.',
      messageAr: 'تعذر التحقق من مفتاح Gemini API. يرجى التحقق من المفتاح في إعدادات الأسرار (Settings > Secrets).',
    };
  }
  if (rawStatus === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Gemini usage quota exceeded. Wait a moment, switch to gemini-3.5-flash-lite, or upgrade your API key.',
      messageAr: 'تم تجاوز حد الاستخدام مؤقتًا. انتظر قليلًا أو جرّب نموذج gemini-3.5-flash-lite الأسرع.',
    };
  }
  if (rawStatus === 404 || rawMsg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'The selected Gemini model is unavailable. Try switching to gemini-helium.',
      messageAr: 'النموذج المحدد غير متاح حاليًا. جرّب التبديل إلى نموذج gemini-helium.',
    };
  }
  return {
    status: rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    code: 'UPSTREAM_ERROR',
    message: rawMsg.slice(0, 260) || 'Failed to reach Gemini API.',
    messageAr: 'حدث خطأ أثناء الاتصال بخدمة Gemini. يرجى المحاولة مرة أخرى.',
  };
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  // Dedicated higher-limit parser solely for circuit schematic image uploads
  app.post('/api/ai/import-image', express.json({ limit: '10mb' }), async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rl = checkRateLimit(clientIp);
    res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: `Rate limit reached (${RATE_MAX_REQUESTS}/min). Please wait ${rl.retryAfterSec}s.`,
          messageAr: `تم بلوغ الحد الأقصى للطلبات (${RATE_MAX_REQUESTS}/دقيقة). يرجى الانتظار ${rl.retryAfterSec} ثانية.`,
        },
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: {
          code: 'MISSING_API_KEY',
          message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
          messageAr: 'مفتاح GEMINI_API_KEY غير مُعد على الخادم. أضفه في إعدادات الأسرار (Settings > Secrets).',
        },
      });
      return;
    }

    const body = req.body ?? {};
    const mimeType = String(body.mimeType ?? '').trim().toLowerCase();
    const rawData = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 600) : '';
    const replaceWorkspace = body.replaceWorkspace !== false;
    const model = ALLOWED_MODELS.has(String(body.model)) ? String(body.model) : 'gemini-helium';

    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({
        error: {
          code: 'INVALID_MIME',
          message: 'Unsupported image format. Please upload a PNG, JPEG, or WebP schematic image.',
          messageAr: 'صيغة الصورة غير مدعومة. يرجى رفع صورة بصيغة PNG أو JPEG أو WebP.',
        },
      });
      return;
    }

    // Strip optional data-URL prefix if sent
    const base64Clean = rawData.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, '');
    if (!base64Clean || !/^[A-Za-z0-9+/=]+$/.test(base64Clean.replace(/\s+/g, ''))) {
      res.status(400).json({
        error: {
          code: 'INVALID_IMAGE',
          message: 'Invalid image payload. Please select a valid PNG image.',
          messageAr: 'بيانات الصورة غير صالحة. يرجى اختيار صورة PNG صحيحة.',
        },
      });
      return;
    }

    const normalizedB64 = base64Clean.replace(/\s+/g, '');
    const buf = Buffer.from(normalizedB64, 'base64');
    if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
      res.status(413).json({
        error: {
          code: 'IMAGE_TOO_LARGE',
          message: 'Image exceeds the 7 MB limit. Try a smaller or cropped schematic PNG.',
          messageAr: 'حجم الصورة يتجاوز الحد الأقصى (7 ميجابايت). جرّب صورة أصغر أو مقصوصة.',
        },
      });
      return;
    }

    if (!matchesImageMagicBytes(buf, mimeType)) {
      res.status(400).json({
        error: {
          code: 'INVALID_IMAGE_HEADER',
          message: 'The uploaded file content does not match its declared image format.',
          messageAr: 'محتوى الملف لا يطابق صيغة الصورة المختارة. يرجى رفع ملف صورة صحيح.',
        },
      });
      return;
    }

    const userPrompt = [
      'Analyze this circuit schematic image and extract EVERY component (type, designator label, value/properties, rotation, clean 20px grid x/y layout) and EVERY wire connection into circuitBlueprint.',
      notes ? `User notes / hints: ${notes}` : 'No extra notes provided.',
      `Set replaceWorkspace to ${replaceWorkspace ? 'true' : 'false'}.`,
    ].join('\n');

    let interaction: { output_text?: string } | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        interaction = (await ai.interactions.create({
          model,
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: normalizedB64,
            },
            {
              type: 'text',
              text: userPrompt,
            },
          ] as never,
          system_instruction: buildImageImportSystemInstruction(),
          generation_config: {
            thinking_level: model === 'gemini-3.5-flash-lite' ? 'minimal' : 'medium',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: IMAGE_IMPORT_SCHEMA as never,
          },
          store: false,
        })) as { output_text?: string };
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (attempt === 0 && isRetryableError(err)) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      }
    }

    if (lastError || !interaction) {
      const mapped = mapGeminiError(lastError);
      res.status(mapped.status).json({ error: mapped });
      return;
    }

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      res.status(502).json({
        error: {
          code: 'EMPTY_RESPONSE',
          message: 'Could not read the circuit image. Please try a clearer image.',
          messageAr: 'لم يتمكن المحلل من قراءة الصورة. جرّب صورة أوضح للدائرة.',
        },
      });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.status(502).json({
        error: {
          code: 'PARSE_ERROR',
          message: 'The extracted schematic data was incomplete. Please retry.',
          messageAr: 'البيانات المستخرجة من الصورة غير مكتملة. يرجى المحاولة مرة أخرى.',
        },
      });
      return;
    }

    if (parsed.foundCircuit === false) {
      res.status(422).json({
        error: {
          code: 'NO_CIRCUIT_FOUND',
          message:
            typeof parsed.summary === 'string' && parsed.summary.trim()
              ? parsed.summary.trim().slice(0, 320)
              : 'No electrical circuit schematic was detected in this image.',
          messageAr:
            typeof parsed.summary === 'string' && parsed.summary.trim()
              ? parsed.summary.trim().slice(0, 320)
              : 'لم يتم اكتشاف مخطط دائرة كهربائية في هذه الصورة.',
        },
      });
      return;
    }

    const sanitized = sanitizeBlueprint(parsed.circuitBlueprint);
    if (!sanitized) {
      res.status(422).json({
        error: {
          code: 'NO_SUPPORTED_PARTS',
          message: 'Could not extract any supported circuit components from this image.',
          messageAr: 'تعذر استخراج مكونات مدعومة من هذه الصورة. جرّب صورة أوضح أو أضف ملاحظة بالقيم.',
        },
      });
      return;
    }

    // Respect user's replaceWorkspace preference explicitly
    sanitized.replaceWorkspace = replaceWorkspace;

    const title =
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 60)
        : 'Imported Circuit';
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 420)
        : '';
    const warnings = Array.isArray(parsed.warnings)
      ? parsed.warnings
          .slice(0, 8)
          .map((w) => String(w ?? '').trim().slice(0, 220))
          .filter(Boolean)
      : [];

    res.json({
      model,
      title,
      summary,
      warnings,
      circuitBlueprint: sanitized,
      remainingRequests: rl.remaining,
    });
  });

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      defaultModel: 'gemini-helium',
      models: [
        { id: 'gemini-helium', label: 'Gemini Helium', desc: 'Balanced speed & engineering accuracy' },
        { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', desc: 'Deeper circuit & math reasoning' },
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', desc: 'Fastest low-latency replies' },
      ],
      rateLimitPerMin: RATE_MAX_REQUESTS,
    });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rl = checkRateLimit(clientIp);
    res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: `Rate limit reached (${RATE_MAX_REQUESTS}/min). Please wait ${rl.retryAfterSec}s.`,
          messageAr: `تم بلوغ الحد الأقصى للطلبات (${RATE_MAX_REQUESTS}/دقيقة). يرجى الانتظار ${rl.retryAfterSec} ثانية.`,
        },
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: {
          code: 'MISSING_API_KEY',
          message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable ELECTRO AI.',
          messageAr: 'مفتاح GEMINI_API_KEY غير مُعد على الخادم. أضفه في إعدادات الأسرار (Settings > Secrets) لتفعيل ELECTRO AI.',
        },
      });
      return;
    }

    const body = req.body ?? {};
    const mode = ALLOWED_MODES.has(String(body.mode)) ? String(body.mode) : 'tutor';
    const model = ALLOWED_MODELS.has(String(body.model)) ? String(body.model) : 'gemini-helium';
    const thinkingRaw = String(body.thinkingLevel ?? 'medium');
    const thinkingLevel = ALLOWED_THINKING_LEVELS.has(thinkingRaw) ? thinkingRaw : 'medium';

    // Validate compatibility: minimal only supported on gemini-helium / gemini-3.5-flash-lite
    const safeThinking =
      thinkingLevel === 'minimal' && model === 'gemini-4-hydrogen' ? 'low' : thinkingLevel;

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .slice(-20)
      .map((m: unknown) => {
        const msg = m as { role?: unknown; text?: unknown };
        const role = msg?.role === 'assistant' ? 'assistant' : 'user';
        const text = typeof msg?.text === 'string' ? msg.text.trim().slice(0, 4000) : '';
        return { role, text };
      })
      .filter((m: { role: string; text: string }) => m.text.length > 0);

    if (cleanedMessages.length === 0) {
      res.status(400).json({
        error: {
          code: 'EMPTY_PROMPT',
          message: 'Please provide a message for ELECTRO AI.',
          messageAr: 'يرجى كتابة سؤال أو طلب لمساعد ELECTRO AI.',
        },
      });
      return;
    }

    const circuitContext = body.circuitContext && typeof body.circuitContext === 'object'
      ? body.circuitContext
      : null;

    const validComponentIds = new Set<string>();
    const comps = (circuitContext as { components?: unknown } | null)?.components;
    if (Array.isArray(comps)) {
      for (const c of comps) {
        const id = (c as { id?: unknown })?.id;
        if (typeof id === 'string') validComponentIds.add(id);
      }
    }

    const contextString = circuitContext
      ? JSON.stringify(circuitContext).slice(0, 22_000)
      : '{"note":"Empty workspace"}';

    // Build stateless multi-turn input steps
    const inputSteps: Array<Record<string, unknown>> = [];
    for (let i = 0; i < cleanedMessages.length; i++) {
      const m = cleanedMessages[i];
      const isLastUser = i === cleanedMessages.length - 1 && m.role === 'user';
      if (m.role === 'user') {
        const text = isLastUser
          ? `[CURRENT CIRCUIT SNAPSHOT — REAL MNA ENGINE DATA]\n${contextString}\n\n[USER REQUEST]\n${m.text}`
          : m.text;
        inputSteps.push({
          type: 'user_input',
          content: [{ type: 'text', text }],
        });
      } else {
        inputSteps.push({
          type: 'model_output',
          content: [{ type: 'text', text: m.text }],
        });
      }
    }

    const systemInstruction = buildSystemInstruction(mode);

    let interaction: { output_text?: string } | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        interaction = (await ai.interactions.create({
          model,
          input: inputSteps as never,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: safeThinking as 'minimal' | 'low' | 'medium' | 'high',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_SCHEMA as never,
          },
          store: false,
        })) as { output_text?: string };
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (attempt === 0 && isRetryableError(err)) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      }
    }

    if (lastError || !interaction) {
      const mapped = mapGeminiError(lastError);
      res.status(mapped.status).json({ error: mapped });
      return;
    }

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      res.status(502).json({
        error: {
          code: 'EMPTY_RESPONSE',
          message: 'Gemini returned an empty response. Please retry.',
          messageAr: 'أعاد النموذج ردًا فارغًا. يرجى المحاولة مرة أخرى.',
        },
      });
      return;
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText, findings: [], proposedActions: [] };
    }

    const reply = typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply : rawText;
    const findings = sanitizeFindings(parsed.findings);
    const proposedActions = sanitizeActions(parsed.proposedActions, validComponentIds);

    res.json({
      model,
      mode,
      reply,
      findings,
      proposedActions,
      remainingRequests: rl.remaining,
    });
  });

  // Mount Vite middleware in development or serve static build in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ELECTRO LAB server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

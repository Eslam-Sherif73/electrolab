import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyMemory, solveCircuit } from './circuit-engine';
import {
  COMPONENT_CATEGORIES,
  COMPONENT_COUNTS,
  COMPONENT_LIST,
} from './components';
import { COMPONENT_MODEL_REGISTRY } from './models';
import { EXAMPLE_PROJECTS } from './storage';
import type { CircuitState } from './types';

function findExample(id: string): CircuitState {
  const found = EXAMPLE_PROJECTS.find((p) => p.id === id);
  assert.ok(found, `Example ${id} should exist`);
  return found.circuit;
}

test('Ohm law: single DC source and resistor', () => {
  const circuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 0, rotation: 90, props: { resistance: 250 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'v1', terminalId: 'neg' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };

  const res = solveCircuit(circuit, { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.equal(res.status, 'nominal');
  assert.ok(Math.abs(res.components.r1.voltageDrop - 10) < 1e-4);
  assert.ok(Math.abs(res.components.r1.current - 0.04) < 1e-4); // 10V / 250Ω = 40mA
  assert.ok(Math.abs(res.components.r1.power - 0.4) < 1e-4); // 0.4 W
  assert.ok(Math.abs(res.totalPowerSupplied - res.totalPowerDissipated) < 1e-4);
  assert.ok(res.equivalentResistance !== null && Math.abs(res.equivalentResistance - 250) < 1e-2);
});

test('Voltage divider example produces exact 6.00 V midpoint and KVL balance', () => {
  const res = solveCircuit(findExample('ex_voltage_divider'), { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.ok(Math.abs(res.components.r1.voltageDrop - 6.0) < 1e-4);
  assert.ok(Math.abs(res.components.r2.voltageDrop - 6.0) < 1e-4);
  assert.ok(Math.abs(res.components.r1.current - 0.0006) < 1e-6); // 0.6 mA
  assert.ok(Math.abs(res.components.r2.terminalVoltages.a - 6.0) < 1e-4);
  assert.ok(res.kclResidual < 1e-9);
});

test('Parallel resistors example obeys Req = 200Ω and KCL', () => {
  const res = solveCircuit(findExample('ex_parallel_resistors'), { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.ok(Math.abs(res.components.r1.current - 0.03) < 1e-4); // 9/300 = 30mA
  assert.ok(Math.abs(res.components.r2.current - 0.015) < 1e-4); // 9/600 = 15mA
  assert.ok(Math.abs(res.components.bat1.current - 0.045) < 1e-4); // 45mA total
  assert.ok(res.equivalentResistance !== null && Math.abs(res.equivalentResistance - 200) < 1e-2);
});

test('LED current limiter example computes forward voltage and real current', () => {
  const res = solveCircuit(findExample('ex_led_basic'), { mode: 'dc' });
  assert.equal(res.ok, true);
  const ledI = res.components.led1.current;
  // Expected: (9 - 2.0) / 330 ≈ 21.2 mA
  assert.ok(ledI > 0.018 && ledI < 0.024, `LED current should be ~21mA, got ${ledI}`);
  assert.ok((res.components.led1.ledBrightness ?? 0) > 0.5);
  assert.equal(res.components.led1.ledOvercurrent, false);
});

test('RC charging transient matches exponential Vc(t) = V * (1 - exp(-t/RC))', () => {
  const circuit = findExample('ex_rc_transient');
  let mem = createEmptyMemory();
  const dt = 0.01;
  let t = 0;
  let vc = 0;
  // Run for 100 steps => t = 1.0 s = 1 * tau (R=1k, C=1000uF => tau=1s)
  for (let i = 0; i < 100; i++) {
    t += dt;
    const res = solveCircuit(circuit, { mode: 'transient', time: t, dt, memory: mem });
    assert.equal(res.ok, true);
    mem = res.memory;
    vc = res.components.c1.voltageDrop;
  }
  const expected = 5 * (1 - Math.exp(-1)); // ≈ 3.1606 V
  assert.ok(Math.abs(vc - expected) < 0.05, `Vc at 1 tau should be ~${expected.toFixed(3)}V, got ${vc.toFixed(3)}V`);
});

test('Inverting op-amp example yields gain -4.7', () => {
  const res = solveCircuit(findExample('ex_opamp_inverter'), { mode: 'dc' });
  assert.equal(res.ok, true);
  const vOut = res.components.u1.terminalVoltages.out;
  assert.ok(Math.abs(vOut - -4.7) < 0.15, `Op-amp output should be ~ -4.7V, got ${vOut.toFixed(3)}V`);
});

test('NPN transistor switch turns ON and drives LED', () => {
  const res = solveCircuit(findExample('ex_npn_switch'), { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.ok(res.components.led1.current > 0.01, `LED driven by NPN should conduct, got ${res.components.led1.current}`);
  assert.ok(res.components.q1.operatingState === 'Saturation' || res.components.q1.operatingState === 'Active');
});

test('Arduino Uno digital pin D13 drives LED example', () => {
  const res = solveCircuit(findExample('ex_arduino_led'), { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.ok(res.components.led1.current > 0.005, `Arduino D13 LED should conduct, got ${res.components.led1.current}`);
});

test('Logic gate AND outputs HIGH only when both inputs are HIGH', () => {
  const makeGateCircuit = (aHigh: boolean, bHigh: boolean): CircuitState => ({
    components: [
      { id: 'va', type: 'dc_source', label: 'V1', x: -100, y: -40, rotation: 0, props: { voltage: aHigh ? 5 : 0 } },
      { id: 'vb', type: 'dc_source', label: 'V2', x: -100, y: 40, rotation: 0, props: { voltage: bHigh ? 5 : 0 } },
      { id: 'g1', type: 'logic_gate', label: 'G1', x: 40, y: 0, rotation: 0, props: { gateType: 'AND', highVoltage: 5, threshold: 2.5 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 160, y: 0, rotation: 90, props: { resistance: 1000 } },
      { id: 'gnd', type: 'ground', label: 'GND1', x: 0, y: 120, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'va', terminalId: 'pos' }, to: { componentId: 'g1', terminalId: 'inA' } },
      { id: 'w2', from: { componentId: 'vb', terminalId: 'pos' }, to: { componentId: 'g1', terminalId: 'inB' } },
      { id: 'w3', from: { componentId: 'g1', terminalId: 'out' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w4', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'gnd', terminalId: 'gnd' } },
      { id: 'w5', from: { componentId: 'va', terminalId: 'neg' }, to: { componentId: 'gnd', terminalId: 'gnd' } },
      { id: 'w6', from: { componentId: 'vb', terminalId: 'neg' }, to: { componentId: 'gnd', terminalId: 'gnd' } },
    ],
  });

  const lowRes = solveCircuit(makeGateCircuit(true, false), { mode: 'dc' });
  assert.ok(lowRes.components.g1.terminalVoltages.out < 0.2);

  const highRes = solveCircuit(makeGateCircuit(true, true), { mode: 'dc' });
  assert.ok(highRes.components.g1.terminalVoltages.out > 4.5);
});

test('Error detection: missing ground and short circuit and open switch', () => {
  // Missing ground
  const noGnd: CircuitState = {
    components: [
      { id: 'b1', type: 'battery', label: 'BAT1', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 0, rotation: 90, props: { resistance: 1000 } },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'b1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'b1', terminalId: 'neg' } },
    ],
  };
  const noGndRes = solveCircuit(noGnd, { mode: 'dc' });
  assert.equal(noGndRes.ok, false);
  assert.ok(noGndRes.diagnostics.some((d) => d.code === 'NO_GROUND'));

  // Direct short circuit
  const shortCircuit: CircuitState = {
    components: [
      { id: 'b1', type: 'battery', label: 'BAT1', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'b1', terminalId: 'pos' }, to: { componentId: 'b1', terminalId: 'neg' } },
      { id: 'w2', from: { componentId: 'b1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const shortRes = solveCircuit(shortCircuit, { mode: 'dc' });
  assert.equal(shortRes.ok, false);
  assert.ok(shortRes.diagnostics.some((d) => d.code === 'SHORT_CIRCUIT'));

  // Open switch
  const openSw = structuredClone(findExample('ex_led_basic'));
  openSw.components.find((c) => c.id === 'sw1')!.props.closed = false;
  const openRes = solveCircuit(openSw, { mode: 'dc' });
  assert.equal(openRes.ok, true);
  assert.ok(Math.abs(openRes.components.led1.current) < 1e-6);
  assert.ok(openRes.diagnostics.some((d) => d.code === 'OPEN_CIRCUIT'));
});

test('Official library contains exactly 49 components across 8 sections with models', () => {
  assert.equal(COMPONENT_CATEGORIES.length, 8);
  assert.equal(COMPONENT_LIST.length, 49);
  assert.equal(COMPONENT_COUNTS.total, 49);
  assert.equal(
    COMPONENT_COUNTS.full + COMPONENT_COUNTS.partial + COMPONENT_COUNTS.planned,
    49
  );
  assert.ok(COMPONENT_COUNTS.full > 0);
  assert.ok(COMPONENT_COUNTS.partial > 0);
  assert.ok(COMPONENT_COUNTS.planned > 0);

  for (const def of COMPONENT_LIST) {
    assert.ok(def.name.length > 0, `${def.type} missing English name`);
    assert.ok(def.nameAr.length > 0, `${def.type} missing Arabic name`);
    assert.ok(def.terminals.length >= 1, `${def.type} missing terminals`);
    assert.ok(def.modelSummary.length > 0, `${def.type} missing modelSummary`);
    assert.ok(COMPONENT_MODEL_REGISTRY[def.type], `${def.type} missing model registry entry`);
  }
});

test('Current source, potentiometer, and photoresistor behave mathematically', () => {
  // Current source: 20 mA into 500 Ω => 10.00 V
  const csCircuit: CircuitState = {
    components: [
      { id: 'is1', type: 'current_source', label: 'I1', x: 0, y: 0, rotation: 0, props: { currentMa: 20 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 0, rotation: 90, props: { resistance: 500 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'is1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'is1', terminalId: 'neg' } },
      { id: 'w3', from: { componentId: 'is1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const csRes = solveCircuit(csCircuit, { mode: 'dc' });
  assert.equal(csRes.ok, true);
  assert.ok(Math.abs(csRes.components.r1.voltageDrop - 10) < 1e-2);

  // Potentiometer at 25% wiper with 10 V => Vwiper = 7.5 V (since a-w is 25%, w-b is 75%)
  const potCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'pot1', type: 'potentiometer', label: 'RV1', x: 120, y: 0, rotation: 0, props: { resistance: 10000, wiper: 25 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'pot1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'pot1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const potRes = solveCircuit(potCircuit, { mode: 'dc' });
  assert.ok(Math.abs(potRes.components.pot1.terminalVoltages.w - 7.5) < 0.05);

  // Photoresistor conducts much more in bright light than in dark
  const makeLdr = (lightLevel: number): CircuitState => ({
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'ldr1', type: 'photoresistor', label: 'LDR1', x: 100, y: 0, rotation: 0, props: { lightLevel, darkResistance: 50000 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'ldr1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'ldr1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  });
  const darkI = solveCircuit(makeLdr(0), { mode: 'dc' }).components.ldr1.current;
  const brightI = solveCircuit(makeLdr(100), { mode: 'dc' }).components.ldr1.current;
  assert.ok(brightI > darkI * 20, `Bright LDR current (${brightI}) should vastly exceed dark (${darkI})`);
});

test('Switches & protection: SPDT routing, relay latching, and fuse tripping', () => {
  // SPDT routes to branch A or B
  const makeSpdt = (position: 'a' | 'b'): CircuitState => ({
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'sw1', type: 'spdt_switch', label: 'SPDT1', x: 80, y: 0, rotation: 0, props: { position } },
      { id: 'ra', type: 'resistor', label: 'R1', x: 180, y: -40, rotation: 90, props: { resistance: 100 } },
      { id: 'rb', type: 'resistor', label: 'R2', x: 180, y: 40, rotation: 90, props: { resistance: 100 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 100, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'sw1', terminalId: 'com' } },
      { id: 'w2', from: { componentId: 'sw1', terminalId: 'a' }, to: { componentId: 'ra', terminalId: 'a' } },
      { id: 'w3', from: { componentId: 'sw1', terminalId: 'b' }, to: { componentId: 'rb', terminalId: 'a' } },
      { id: 'w4', from: { componentId: 'ra', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w5', from: { componentId: 'rb', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w6', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  });
  const resA = solveCircuit(makeSpdt('a'), { mode: 'dc' });
  assert.ok(resA.components.ra.current > 0.09);
  assert.ok(Math.abs(resA.components.rb.current) < 1e-6);

  const resB = solveCircuit(makeSpdt('b'), { mode: 'dc' });
  assert.ok(Math.abs(resB.components.ra.current) < 1e-6);
  assert.ok(resB.components.rb.current > 0.09);

  // Relay coil energizes and closes load contact
  const relayCircuit: CircuitState = {
    components: [
      { id: 'vc', type: 'dc_source', label: 'V1', x: -100, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'vl', type: 'dc_source', label: 'V2', x: 200, y: 0, rotation: 0, props: { voltage: 12 } },
      { id: 'k1', type: 'relay', label: 'K1', x: 40, y: 0, rotation: 0, props: { coilResistance: 100, pickupMa: 30 } },
      { id: 'rl', type: 'lamp', label: 'LMP1', x: 140, y: 60, rotation: 90, props: { resistance: 120, ratedPower: 1.5 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 120, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'vc', terminalId: 'pos' }, to: { componentId: 'k1', terminalId: 'c1' } },
      { id: 'w2', from: { componentId: 'k1', terminalId: 'c2' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'vc', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w4', from: { componentId: 'vl', terminalId: 'pos' }, to: { componentId: 'k1', terminalId: 's1' } },
      { id: 'w5', from: { componentId: 'k1', terminalId: 's2' }, to: { componentId: 'rl', terminalId: 'a' } },
      { id: 'w6', from: { componentId: 'rl', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w7', from: { componentId: 'vl', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const relayRes = solveCircuit(relayCircuit, { mode: 'dc' });
  assert.equal(relayRes.components.k1.relayActive, true);
  assert.ok(relayRes.components.rl.current > 0.09);

  // Fuse trips when current exceeds ratedCurrentMa
  const fuseCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'f1', type: 'fuse', label: 'F1', x: 80, y: 0, rotation: 0, props: { ratedCurrentMa: 200, blown: false } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 160, y: 0, rotation: 90, props: { resistance: 10 } }, // 1 A >> 200 mA
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'f1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'f1', terminalId: 'b' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w3', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const fuseRes = solveCircuit(fuseCircuit, { mode: 'dc' });
  assert.equal(fuseRes.components.f1.fuseBlown, true);
  assert.ok(fuseRes.diagnostics.some((d) => d.code === 'FUSE_BLOWN'));
  assert.equal(fuseRes.memory.blownFuses.f1, true);
});

test('Semiconductors & Analog ICs: Zener clamp, 7805 regulator, comparator, and reverse cap warning', () => {
  // Zener clamp across 10V through 1kΩ with Vz = 5.1V
  const zenerCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 10 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 80, y: -40, rotation: 0, props: { resistance: 1000 } },
      { id: 'z1', type: 'zener_diode', label: 'ZD1', x: 160, y: 0, rotation: 90, props: { forwardVoltage: 0.7, zenerVoltage: 5.1 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'z1', terminalId: 'k' } },
      { id: 'w3', from: { componentId: 'z1', terminalId: 'a' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w4', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const zRes = solveCircuit(zenerCircuit, { mode: 'dc' });
  const vk = zRes.components.z1.terminalVoltages.k;
  assert.ok(vk > 4.7 && vk < 5.6, `Zener cathode should clamp near 5.1V, got ${vk}`);

  // 7805 regulates 12 V down to ~5.0 V
  const regCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 12 } },
      { id: 'reg1', type: 'regulator_7805', label: 'REG1', x: 100, y: 0, rotation: 0, props: { targetVoltage: 5 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 200, y: 20, rotation: 90, props: { resistance: 1000 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'reg1', terminalId: 'in' } },
      { id: 'w2', from: { componentId: 'reg1', terminalId: 'gnd' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'reg1', terminalId: 'out' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w4', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w5', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const regRes = solveCircuit(regCircuit, { mode: 'dc' });
  assert.ok(Math.abs(regRes.components.reg1.terminalVoltages.out - 5.0) < 0.05);

  // Electrolytic capacitor reverse polarity warning
  const revCap: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'c1', type: 'electrolytic_cap', label: 'C1', x: 100, y: 0, rotation: 90, props: { capacitance: 100 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'c1', terminalId: 'b' } },
      { id: 'w2', from: { componentId: 'c1', terminalId: 'a' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const revRes = solveCircuit(revCap, { mode: 'dc' });
  assert.ok(revRes.diagnostics.some((d) => d.code === 'REVERSE_POLARITY'));

  // Comparator HIGH when V+ > V-
  const cmpCircuit: CircuitState = {
    components: [
      { id: 'vp', type: 'dc_source', label: 'V1', x: -100, y: -40, rotation: 0, props: { voltage: 3.5 } },
      { id: 'vn', type: 'dc_source', label: 'V2', x: -100, y: 40, rotation: 0, props: { voltage: 2.0 } },
      { id: 'u1', type: 'comparator', label: 'CMP1', x: 40, y: 0, rotation: 0, props: { highVoltage: 5 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: -100, y: 120, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'vp', terminalId: 'pos' }, to: { componentId: 'u1', terminalId: 'noninv' } },
      { id: 'w2', from: { componentId: 'vn', terminalId: 'pos' }, to: { componentId: 'u1', terminalId: 'inv' } },
      { id: 'w3', from: { componentId: 'vp', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w4', from: { componentId: 'vn', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const cmpRes = solveCircuit(cmpCircuit, { mode: 'dc' });
  assert.ok(cmpRes.components.u1.terminalVoltages.out > 4.5);
});

test('Example: Multimeter + Lamp + Fuse measures exact 12 V and 1.20 W', () => {
  const res = solveCircuit(findExample('ex_meter_lamp'), { mode: 'dc' });
  assert.equal(res.ok, true);
  assert.equal(res.components.f1.fuseBlown, false);
  assert.ok(Math.abs(res.components.lmp1.current - 0.1) < 0.002);
  assert.ok(Math.abs(res.components.dmm1.voltageDrop - 12.0) < 0.05);
  assert.equal(res.components.dmm1.meterReading, '11.99 V');
  assert.ok(Math.abs(res.components.wm1.power - 1.2) < 0.05, `Wattmeter should report ~1.20 W, got ${res.components.wm1.power}`);
  assert.ok((res.components.lmp1.lampBrightness ?? 0) > 0.7);
});

test('Example: Clock + D Flip-Flop + Logic Analyzer toggles on rising edges', () => {
  const circuit = findExample('ex_digital_analyzer');
  let mem = createEmptyMemory();
  const seenQ = new Set<0 | 1>();
  const seenClk = new Set<0 | 1>();
  let prevQ: 0 | 1 | null = null;
  let qTransitions = 0;

  for (let i = 1; i <= 45; i++) {
    const t = i * 0.05; // 2.25 seconds total (freq = 1.5 Hz => >3 full cycles)
    const res = solveCircuit(circuit, { mode: 'transient', time: t, dt: 0.05, memory: mem });
    assert.equal(res.ok, true);
    mem = res.memory;
    const ch = res.components.la1.logicChannels;
    assert.ok(ch);
    seenClk.add(ch.CH0);
    seenQ.add(ch.CH1);
    if (prevQ !== null && ch.CH1 !== prevQ) qTransitions++;
    prevQ = ch.CH1;
    assert.equal(ch.CH3, 1); // VCC rail always HIGH
  }
  assert.equal(seenClk.size, 2, 'Clock should toggle between 0 and 1');
  assert.equal(seenQ.size, 2, 'D Flip-Flop Q should toggle between 0 and 1');
  assert.ok(qTransitions >= 2, `Expected D-FF Q to toggle on multiple rising edges (got ${qTransitions})`);
});

test('7-Segment BCD decoding, DC motor RPM, buzzer, and planned component honesty', () => {
  // 7-Segment BCD '5' (a=1, b=0, c=1, d=0 => 0b0101 = 5 => a,c,d,f,g ON)
  const segCircuit: CircuitState = {
    components: [
      { id: 'vcc', type: 'vcc_rail', label: 'VCC1', x: -100, y: -40, rotation: 0, props: { voltage: 5 } },
      { id: 'seg1', type: 'seven_seg', label: 'SEG1', x: 40, y: 0, rotation: 0, props: { decodeMode: 'bcd', threshold: 2.0 } },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'vcc', terminalId: 'vcc' }, to: { componentId: 'seg1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'vcc', terminalId: 'vcc' }, to: { componentId: 'seg1', terminalId: 'c' } },
    ],
  };
  const segRes = solveCircuit(segCircuit, { mode: 'dc' });
  const segs = segRes.components.seg1.segments!;
  assert.equal(segs.a, true);
  assert.equal(segs.b, false);
  assert.equal(segs.c, true);
  assert.equal(segs.d, true);
  assert.equal(segs.e, false);
  assert.equal(segs.f, true);
  assert.equal(segs.g, true);

  // Motor & Buzzer
  const loadsCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: -100, y: 0, rotation: 0, props: { voltage: 9 } },
      { id: 'm1', type: 'dc_motor', label: 'M1', x: 40, y: -40, rotation: 0, props: { resistance: 45, kv: 150 } },
      { id: 'bz1', type: 'buzzer', label: 'BZ1', x: 40, y: 40, rotation: 0, props: { resistance: 250, minCurrentMa: 2 } },
      { id: 'g1', type: 'ground', label: 'GND1', x: -100, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'm1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'm1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'bz1', terminalId: 'a' } },
      { id: 'w4', from: { componentId: 'bz1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w5', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const loadRes = solveCircuit(loadsCircuit, { mode: 'dc' });
  assert.equal(loadRes.components.m1.motorRpm, 1350);
  assert.equal(loadRes.components.bz1.buzzerActive, true);

  // Planned component produces zero fake results and emits PLANNED_COMPONENT info diagnostic
  const plannedCircuit: CircuitState = {
    components: [
      { id: 'v1', type: 'dc_source', label: 'V1', x: 0, y: 0, rotation: 0, props: { voltage: 5 } },
      { id: 'r1', type: 'resistor', label: 'R1', x: 100, y: 0, rotation: 90, props: { resistance: 1000 } },
      { id: 'lcd1', type: 'lcd_16x2', label: 'LCD1', x: 240, y: 0, rotation: 0, props: {} },
      { id: 'g1', type: 'ground', label: 'GND1', x: 0, y: 80, rotation: 0, props: {} },
    ],
    wires: [
      { id: 'w1', from: { componentId: 'v1', terminalId: 'pos' }, to: { componentId: 'r1', terminalId: 'a' } },
      { id: 'w2', from: { componentId: 'r1', terminalId: 'b' }, to: { componentId: 'g1', terminalId: 'gnd' } },
      { id: 'w3', from: { componentId: 'v1', terminalId: 'neg' }, to: { componentId: 'g1', terminalId: 'gnd' } },
    ],
  };
  const plannedRes = solveCircuit(plannedCircuit, { mode: 'dc' });
  assert.equal(plannedRes.components.lcd1.current, 0);
  assert.equal(plannedRes.components.lcd1.power, 0);
  assert.equal(plannedRes.components.lcd1.operatingState, 'In development');
  assert.ok(plannedRes.diagnostics.some((d) => d.code === 'PLANNED_COMPONENT'));
});

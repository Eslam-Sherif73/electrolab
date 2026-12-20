import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_MODELS,
  AI_MODES,
  applyApprovedAction,
  buildCircuitSnapshot,
} from './ai-bridge';
import { solveCircuit } from './circuit-engine';
import { EXAMPLE_PROJECTS } from './storage';

test('AI configuration includes 4 required modes and valid free-tier Gemini models', () => {
  assert.deepEqual(
    AI_MODES.map((m) => m.id),
    ['tutor', 'designer', 'analyzer', 'troubleshooter']
  );
  assert.deepEqual(
    AI_MODELS.map((m) => m.id),
    ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']
  );
});

test('buildCircuitSnapshot captures real MNA node voltages, sources, and component readings', () => {
  const proj = EXAMPLE_PROJECTS.find((p) => p.id === 'ex_voltage_divider')!;
  const sim = solveCircuit(proj.circuit, { mode: 'dc' });
  const snap = buildCircuitSnapshot(proj.name, proj.circuit, sim);

  assert.equal(snap.componentCount, proj.circuit.components.length);
  assert.equal(snap.wireCount, proj.circuit.wires.length);
  assert.equal(snap.powerSources.length, 1);
  assert.equal(snap.powerSources[0].id, 'v1');
  assert.ok(snap.simulation);
  assert.equal(snap.simulation.status, 'nominal');
  assert.ok(Math.abs(snap.simulation.componentResults.r1.voltageDropV - 6.0) < 1e-3);
  assert.ok(Math.abs(snap.simulation.componentResults.r2.currentA - 0.0006) < 1e-5);
});

test('applyApprovedAction safely adds, updates, toggles, deletes, and rejects invalid edits', () => {
  const base = structuredClone(EXAMPLE_PROJECTS.find((p) => p.id === 'ex_led_basic')!.circuit);

  // Add resistor
  const addRes = applyApprovedAction(base, {
    id: 'a1',
    type: 'add_component',
    label: 'Add R2',
    reason: 'Current limit',
    componentType: 'resistor',
    propKey: 'resistance',
    propValue: 470,
    x: 40,
    y: 40,
  });
  assert.equal(addRes.ok, true);
  assert.equal(addRes.nextCircuit.components.length, base.components.length + 1);
  assert.equal(base.components.length, 5); // original untouched

  // Update prop with numeric clamping
  const updRes = applyApprovedAction(base, {
    id: 'a2',
    type: 'update_prop',
    label: 'Increase R1',
    reason: 'Lower LED current',
    componentId: 'r1',
    propKey: 'resistance',
    propValue: 680,
  });
  assert.equal(updRes.ok, true);
  assert.equal(updRes.nextCircuit.components.find((c) => c.id === 'r1')?.props.resistance, 680);

  // Toggle switch
  const swRes = applyApprovedAction(base, {
    id: 'a3',
    type: 'toggle_switch',
    label: 'Open SW1',
    reason: 'Test open circuit',
    componentId: 'sw1',
  });
  assert.equal(swRes.ok, true);
  assert.equal(swRes.nextCircuit.components.find((c) => c.id === 'sw1')?.props.closed, false);

  // Delete component also removes attached wires
  const delRes = applyApprovedAction(base, {
    id: 'a4',
    type: 'delete_component',
    label: 'Delete R1',
    reason: 'Cleanup',
    componentId: 'r1',
  });
  assert.equal(delRes.ok, true);
  assert.equal(delRes.nextCircuit.components.some((c) => c.id === 'r1'), false);
  assert.equal(
    delRes.nextCircuit.wires.some((w) => w.from.componentId === 'r1' || w.to.componentId === 'r1'),
    false
  );

  // Reject unsupported component type
  const badRes = applyApprovedAction(base, {
    id: 'a5',
    type: 'add_component',
    label: 'Invalid part',
    reason: 'Should fail',
    componentType: 'flux_capacitor' as never,
  });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.nextCircuit.components.length, base.components.length);
});

test('applyApprovedAction build_circuit creates wired MNA-solvable circuit and rejects invalid wires/types', () => {
  const empty = { components: [], wires: [] };

  const res = applyApprovedAction(empty, {
    id: 'bp_led',
    type: 'build_circuit',
    label: 'Build 9V LED Circuit',
    reason: 'Complete wired loop with ground and 330Ω resistor',
    circuitBlueprint: {
      replaceWorkspace: true,
      simMode: 'dc',
      components: [
        { ref: 'bat1', type: 'battery', label: 'BAT1', x: -200, y: 0, rotation: 0, props: [{ key: 'voltage', value: '9' }] },
        { ref: 'r1', type: 'resistor', label: 'R1', x: 0, y: -100, rotation: 0, props: [{ key: 'resistance', value: '330' }] },
        { ref: 'led1', type: 'led', label: 'LED1', x: 200, y: 0, rotation: 90, props: [{ key: 'forwardVoltage', value: '2' }] },
        { ref: 'gnd1', type: 'ground', label: 'GND1', x: -200, y: 140, rotation: 0 },
        { ref: 'bad1', type: 'nonexistent' as never, x: 0, y: 0 },
      ],
      wires: [
        { fromRef: 'bat1', fromTerminal: 'pos', toRef: 'r1', toTerminal: 'a' },
        { fromRef: 'r1', fromTerminal: 'b', toRef: 'led1', toTerminal: 'a' },
        { fromRef: 'led1', fromTerminal: 'k', toRef: 'bat1', toTerminal: 'neg' },
        { fromRef: 'bat1', fromTerminal: 'neg', toRef: 'gnd1', toTerminal: 'gnd' },
        // Duplicate reversed wire & invalid terminal & self-loop (must all be skipped)
        { fromRef: 'r1', fromTerminal: 'a', toRef: 'bat1', toTerminal: 'pos' },
        { fromRef: 'bat1', fromTerminal: 'bogus', toRef: 'r1', toTerminal: 'a' },
        { fromRef: 'r1', fromTerminal: 'a', toRef: 'r1', toTerminal: 'a' },
      ],
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.nextCircuit.components.length, 4);
  assert.equal(res.nextCircuit.wires.length, 4);
  assert.equal(res.simMode, 'dc');

  // Verify the AI-built circuit solves accurately inside the real MNA engine!
  const sim = solveCircuit(res.nextCircuit, { mode: 'dc' });
  assert.equal(sim.ok, true);
  assert.equal(sim.status, 'nominal');
  assert.ok(sim.totalCurrent > 0.018 && sim.totalCurrent < 0.024, `Unexpected current: ${sim.totalCurrent}`);

  // Verify append mode shifts new blueprint cleanly to the right without replacing existing parts
  const appended = applyApprovedAction(res.nextCircuit, {
    id: 'bp_append',
    type: 'build_circuit',
    label: 'Add RC beside LED',
    reason: 'Second circuit alongside first',
    circuitBlueprint: {
      replaceWorkspace: false,
      simMode: 'transient',
      components: [
        { ref: 'v2', type: 'dc_source', x: -200, y: 0, props: [{ key: 'voltage', value: 5 }] },
        { ref: 'c1', type: 'capacitor', x: 0, y: 0, props: [{ key: 'capacitance', value: 100 }] },
      ],
      wires: [{ fromRef: 'v2', fromTerminal: 'pos', toRef: 'c1', toTerminal: 'a' }],
    },
  });
  assert.equal(appended.ok, true);
  assert.equal(appended.nextCircuit.components.length, 6);
  assert.equal(appended.nextCircuit.wires.length, 5);
  assert.equal(appended.simMode, 'transient');
  const maxFirstX = Math.max(...res.nextCircuit.components.map((c) => c.x));
  const minSecondX = Math.min(...appended.nextCircuit.components.slice(4).map((c) => c.x));
  assert.ok(minSecondX >= maxFirstX + 200, `Expected appended X >= ${maxFirstX + 200}, got ${minSecondX}`);
});


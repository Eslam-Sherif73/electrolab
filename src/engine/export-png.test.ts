import test from 'node:test';
import assert from 'node:assert/strict';
import { buildExportPngFilename, computeCircuitExportBounds } from './export-png';
import { EXAMPLE_PROJECTS } from './storage';

test('computeCircuitExportBounds returns null for empty circuit and tight bounds with padding for valid circuit', () => {
  assert.equal(computeCircuitExportBounds({ components: [], wires: [] }), null);

  const ledCircuit = EXAMPLE_PROJECTS.find((p) => p.id === 'ex_led_basic')!.circuit;
  const bounds = computeCircuitExportBounds(ledCircuit);
  assert.ok(bounds);
  assert.ok(bounds.width >= 420);
  assert.ok(bounds.height >= 300);
  // Every component center must sit comfortably inside exported bounds
  for (const c of ledCircuit.components) {
    assert.ok(c.x >= bounds.x && c.x <= bounds.x + bounds.width, `${c.label} X out of bounds`);
    assert.ok(c.y >= bounds.y && c.y <= bounds.y + bounds.height, `${c.label} Y out of bounds`);
  }
});

test('buildExportPngFilename sanitizes invalid characters and preserves Arabic/English names', () => {
  assert.equal(buildExportPngFilename('LED Current Limiter'), 'LED-Current-Limiter.png');
  assert.equal(buildExportPngFilename('دائرة مقسم الجهد 12V → 6V'), 'دائرة-مقسم-الجهد-12V-→-6V.png');
  assert.equal(buildExportPngFilename('a/b:c*d?e"f<g>h|i'), 'abcdefghi.png');
  assert.equal(buildExportPngFilename('   '), 'electro-lab-circuit.png');
});

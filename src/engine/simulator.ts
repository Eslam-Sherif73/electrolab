import { createEmptyMemory, solveCircuit } from './circuit-engine';
import type { CircuitState, SimulationResult, TransientMemory, WaveformSample } from './types';

export const MAX_WAVEFORM_SAMPLES = 220;

export function runDcOperatingPoint(circuit: CircuitState): SimulationResult {
  return solveCircuit(circuit, {
    mode: 'dc',
    time: 0,
    memory: createEmptyMemory(),
  });
}

export function stepTransientSimulation(
  circuit: CircuitState,
  currentTime: number,
  dt: number,
  memory: TransientMemory
): SimulationResult {
  return solveCircuit(circuit, {
    mode: 'transient',
    time: currentTime + dt,
    dt,
    memory,
  });
}

export function recordWaveformSample(
  history: WaveformSample[],
  result: SimulationResult,
  maxSamples = MAX_WAVEFORM_SAMPLES
): WaveformSample[] {
  const voltages: Record<string, number> = {};
  const currents: Record<string, number> = {};
  const logic: Record<string, 0 | 1> = {};
  for (const [id, r] of Object.entries(result.components)) {
    voltages[id] = r.voltageDrop;
    currents[id] = r.current;
    if (r.logicChannels) {
      for (const [ch, val] of Object.entries(r.logicChannels)) {
        logic[`${id}:${ch}`] = val;
      }
    } else if (r.operatingState?.includes('HIGH')) {
      logic[id] = 1;
    } else if (r.operatingState?.includes('LOW')) {
      logic[id] = 0;
    } else {
      logic[id] = r.voltageDrop >= 2.5 ? 1 : 0;
    }
  }
  const sample: WaveformSample = {
    time: result.time,
    voltages,
    currents,
    nodeVoltages: { ...result.nodeVoltages },
    logic,
  };
  const next = [...history, sample];
  if (next.length > maxSamples) next.splice(0, next.length - maxSamples);
  return next;
}

import React, { useMemo, useState } from 'react';
import { Activity, Binary, X } from 'lucide-react';
import { formatVoltage } from '../engine/components';
import type { CircuitComponent, WaveformSample } from '../engine/types';

interface OscilloscopePanelProps {
  samples: WaveformSample[];
  components: CircuitComponent[];
  selectedComponentId: string | null;
  defaultTab?: 'scope' | 'logic';
  onClose: () => void;
}

const TRACE_COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#a78bfa'];

export const OscilloscopePanel: React.FC<OscilloscopePanelProps> = ({
  samples,
  components,
  selectedComponentId,
  defaultTab,
  onClose,
}) => {
  const hasLogicAnalyzer = components.some((c) => c.type === 'logic_analyzer');
  const [tab, setTab] = useState<'scope' | 'logic'>(defaultTab ?? (hasLogicAnalyzer ? 'logic' : 'scope'));

  // Analog traces: prioritize oscilloscope probes, then selected, then capacitors/sources/LEDs
  const traces = useMemo(() => {
    const picked: CircuitComponent[] = [];
    for (const c of components) {
      if (c.type === 'oscilloscope_probe' && picked.length < 4) picked.push(c);
    }
    if (selectedComponentId && picked.length < 4) {
      const sel = components.find((c) => c.id === selectedComponentId);
      if (sel && sel.type !== 'ground' && !picked.some((p) => p.id === sel.id)) picked.push(sel);
    }
    const priority = ['capacitor', 'electrolytic_cap', 'ac_source', 'pulse_source', 'lamp', 'led', 'resistor', 'battery', 'dc_source'];
    for (const type of priority) {
      for (const c of components) {
        if (picked.length >= 3) break;
        if (c.type === type && !picked.some((p) => p.id === c.id)) picked.push(c);
      }
    }
    return picked;
  }, [components, selectedComponentId]);

  // Digital channels for Logic Analyzer
  const logicChannels = useMemo(() => {
    const list: Array<{ key: string; label: string }> = [];
    const analyzers = components.filter((c) => c.type === 'logic_analyzer');
    if (analyzers.length > 0) {
      const la = analyzers[0];
      for (const ch of ['CH0', 'CH1', 'CH2', 'CH3']) {
        list.push({ key: `${la.id}:${ch}`, label: `${la.label}.${ch}` });
      }
      return list;
    }
    const digitalTypes = new Set(['clock_gen', 'pulse_source', 'd_flipflop', 'logic_gate', 'logic_probe', 'timer_555']);
    for (const c of components) {
      if (digitalTypes.has(c.type) && list.length < 4) {
        list.push({
          key: c.type === 'logic_probe' ? `${c.id}:IN` : c.id,
          label: c.label,
        });
      }
    }
    return list;
  }, [components]);

  const width = 640;
  const height = 112;
  const padL = 56;
  const padR = 12;
  const padT = 10;
  const padB = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const { minV, maxV, tMin, tMax } = useMemo(() => {
    if (samples.length === 0) return { minV: 0, maxV: 5, tMin: 0, tMax: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of samples) {
      for (const tr of traces) {
        const v = s.voltages[tr.id] ?? 0;
        if (Number.isFinite(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 0; hi = 5;
    }
    if (Math.abs(hi - lo) < 0.5) {
      lo -= 1; hi += 1;
    } else {
      const m = (hi - lo) * 0.12;
      lo -= m; hi += m;
    }
    const t0 = samples[0].time;
    const t1 = Math.max(t0 + 0.1, samples[samples.length - 1].time);
    return { minV: lo, maxV: hi, tMin: t0, tMax: t1 };
  }, [samples, traces]);

  const toX = (t: number) => padL + ((t - tMin) / (tMax - tMin)) * plotW;
  const toY = (v: number) => padT + (1 - (v - minV) / (maxV - minV)) * plotH;
  const latest = samples[samples.length - 1];

  return (
    <div
      aria-label="Signal Analyzer"
      className="h-44 shrink-0 border-t border-[#1c2b47] bg-[#0a101d] flex flex-col"
    >
      <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-[#1c2b47]/80 gap-3">
        <div className="flex items-center gap-3 overflow-x-auto">
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#080d18] border border-[#1c2b47] shrink-0">
            <button
              type="button"
              onClick={() => setTab('scope')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                tab === 'scope' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3 h-3" />
              Oscilloscope
            </button>
            <button
              type="button"
              onClick={() => setTab('logic')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                tab === 'logic' ? 'bg-[#172540] text-emerald-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Binary className="w-3 h-3" />
              Logic Analyzer
            </button>
          </div>

          {tab === 'scope' ? (
            <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
              {traces.map((tr, i) => (
                <span key={tr.id} className="whitespace-nowrap flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-0.5 rounded-full"
                    style={{ backgroundColor: TRACE_COLORS[i % TRACE_COLORS.length] }}
                  />
                  <span className="text-slate-400">{tr.label}:</span>
                  <span style={{ color: TRACE_COLORS[i % TRACE_COLORS.length] }}>
                    {latest ? formatVoltage(latest.voltages[tr.id] ?? 0) : '—'}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-3 text-[11px] font-mono">
              {logicChannels.map((ch, i) => {
                const bit = latest?.logic[ch.key] ?? 0;
                return (
                  <span key={ch.key} className="whitespace-nowrap flex items-center gap-1">
                    <span style={{ color: TRACE_COLORS[i % TRACE_COLORS.length] }}>{ch.label}</span>
                    <span className="text-slate-500">=</span>
                    <span className={bit === 1 ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                      {bit}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close analyzer panel"
          className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 px-2 py-1 min-h-0">
        {tab === 'scope' ? (
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="w-full h-full">
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + frac * plotH;
              const vLabel = maxV - frac * (maxV - minV);
              return (
                <g key={frac}>
                  <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#182640" strokeWidth={1} />
                  {(frac === 0 || frac === 0.5 || frac === 1) && (
                    <text x={padL - 6} y={y + 3} textAnchor="end" fontSize={9} fill="#64748b" className="font-mono tabular-nums">
                      {vLabel.toFixed(1)}V
                    </text>
                  )}
                </g>
              );
            })}
            {minV < 0 && maxV > 0 && (
              <line x1={padL} y1={toY(0)} x2={width - padR} y2={toY(0)} stroke="#334870" strokeDasharray="3 3" strokeWidth={1} />
            )}
            {samples.length > 1 &&
              traces.map((tr, i) => {
                const pts = samples
                  .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(s.time).toFixed(1)} ${toY(s.voltages[tr.id] ?? 0).toFixed(1)}`)
                  .join(' ');
                return <path key={tr.id} d={pts} fill="none" stroke={TRACE_COLORS[i % TRACE_COLORS.length]} strokeWidth={1.8} strokeLinejoin="round" />;
              })}
            {samples.length <= 1 && (
              <text x={padL + plotW / 2} y={padT + plotH / 2 + 4} textAnchor="middle" fontSize={11} fill="#64748b">
                Switch to Transient mode and press Run to record live voltage waveforms
              </text>
            )}
            <text x={padL} y={height - 3} fontSize={9} fill="#64748b" className="font-mono tabular-nums">{tMin.toFixed(2)} s</text>
            <text x={width - padR} y={height - 3} textAnchor="end" fontSize={9} fill="#64748b" className="font-mono tabular-nums">{tMax.toFixed(2)} s</text>
          </svg>
        ) : (
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="w-full h-full">
            {logicChannels.length === 0 ? (
              <text x={width / 2} y={height / 2} textAnchor="middle" fontSize={11} fill="#64748b">
                Add a Clock, Logic Gate, D Flip-Flop, or Logic Analyzer component to inspect digital timing
              </text>
            ) : (
              logicChannels.map((ch, idx) => {
                const bandH = plotH / Math.max(1, logicChannels.length);
                const topY = padT + idx * bandH + 3;
                const botY = padT + (idx + 1) * bandH - 4;
                const color = TRACE_COLORS[idx % TRACE_COLORS.length];
                let d = '';
                for (let i = 0; i < samples.length; i++) {
                  const x = toX(samples[i].time);
                  const bit = samples[i].logic[ch.key] ?? 0;
                  const y = bit === 1 ? topY : botY;
                  if (i === 0) {
                    d = `M ${x.toFixed(1)} ${y.toFixed(1)}`;
                  } else {
                    const prevBit = samples[i - 1].logic[ch.key] ?? 0;
                    const prevY = prevBit === 1 ? topY : botY;
                    if (prevBit !== bit) {
                      d += ` L ${x.toFixed(1)} ${prevY.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    } else {
                      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    }
                  }
                }
                return (
                  <g key={ch.key}>
                    <line x1={padL} y1={botY + 2} x2={width - padR} y2={botY + 2} stroke="#142036" strokeWidth={1} />
                    <text x={padL - 6} y={(topY + botY) / 2 + 3} textAnchor="end" fontSize={8.5} fill={color} className="font-mono">
                      {ch.label}
                    </text>
                    {samples.length > 1 && (
                      <path d={d} fill="none" stroke={color} strokeWidth={1.8} />
                    )}
                  </g>
                );
              })
            )}
            <text x={padL} y={height - 3} fontSize={9} fill="#64748b" className="font-mono tabular-nums">{tMin.toFixed(2)} s</text>
            <text x={width - padR} y={height - 3} textAnchor="end" fontSize={9} fill="#64748b" className="font-mono tabular-nums">{tMax.toFixed(2)} s</text>
          </svg>
        )}
      </div>
    </div>
  );
};

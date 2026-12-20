import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  Info,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMPONENT_DEFINITIONS,
  LED_COLORS,
  SUPPORT_TIER_META,
  formatCurrent,
  formatPower,
  formatResistance,
  formatVoltage,
  getComponentTerminals,
} from '../engine/components';
import type {
  CircuitComponent,
  CircuitState,
  PropertySchema,
  SimulationResult,
} from '../engine/types';

interface PropertiesPanelProps {
  circuit: CircuitState;
  simulation: SimulationResult | null;
  selectedComponentIds: string[];
  selectedWireId: string | null;
  onUpdateComponentProp: (id: string, key: string, value: string | number | boolean) => void;
  onUpdateComponentLabel: (id: string, label: string) => void;
  onRotateSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onSelectComponent: (id: string) => void;
  onCloseMobile?: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  circuit,
  simulation,
  selectedComponentIds,
  selectedWireId,
  onUpdateComponentProp,
  onUpdateComponentLabel,
  onRotateSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onSelectComponent,
  onCloseMobile,
}) => {
  const selectedComp: CircuitComponent | null =
    selectedComponentIds.length === 1
      ? circuit.components.find((c) => c.id === selectedComponentIds[0]) ?? null
      : null;

  const selectedWire = selectedWireId
    ? circuit.wires.find((w) => w.id === selectedWireId) ?? null
    : null;

  const renderPropertyControl = (comp: CircuitComponent, schema: PropertySchema) => {
    const val = comp.props[schema.key];

    if (schema.type === 'boolean') {
      const checked = Boolean(val);
      return (
        <div key={schema.key} className="flex items-center justify-between py-1.5">
          <span className="text-xs text-slate-300">{schema.label}</span>
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            onClick={() => onUpdateComponentProp(comp.id, schema.key, !checked)}
            className={`px-3 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
              checked
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-[#080d18] border-[#1c2b47] text-slate-400 hover:text-slate-200'
            }`}
          >
            {checked ? 'ON' : 'OFF'}
          </button>
        </div>
      );
    }

    if (schema.type === 'select') {
      return (
        <label key={schema.key} className="block space-y-1">
          <span className="text-xs text-slate-300">{schema.label}</span>
          <select
            value={String(val ?? '')}
            onChange={(e) => {
              const nextVal = e.target.value;
              onUpdateComponentProp(comp.id, schema.key, nextVal);
              if (comp.type === 'led' && schema.key === 'color' && LED_COLORS[nextVal]) {
                onUpdateComponentProp(comp.id, 'forwardVoltage', LED_COLORS[nextVal].defaultVf);
              }
            }}
            className="w-full rounded-md border border-[#1c2b47] bg-[#080d18] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {(schema.options ?? []).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      );
    }

    if (schema.type === 'text') {
      return (
        <label key={schema.key} className="block space-y-1">
          <span className="text-xs text-slate-300">{schema.label}</span>
          <input
            type="text"
            value={String(val ?? '')}
            onChange={(e) => onUpdateComponentProp(comp.id, schema.key, e.target.value)}
            className="w-full rounded-md border border-[#1c2b47] bg-[#080d18] px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
          />
        </label>
      );
    }

    if (schema.type === 'number') {
      const numVal = Number(val ?? 0);
      const min = schema.min ?? 0;
      const max = schema.max ?? 1000;
      const step = schema.step ?? 1;
      const sliderValue = schema.logScale
        ? ((Math.log10(Math.max(min, numVal)) - Math.log10(Math.max(1e-3, min))) /
            (Math.log10(max) - Math.log10(Math.max(1e-3, min)))) *
          100
        : numVal;

      const handleSliderChange = (raw: number) => {
        if (schema.logScale) {
          const logMin = Math.log10(Math.max(1e-3, min));
          const logMax = Math.log10(max);
          const computed = Math.pow(10, logMin + (raw / 100) * (logMax - logMin));
          const rounded =
            computed >= 1000 ? Math.round(computed / 100) * 100 :
            computed >= 100 ? Math.round(computed / 10) * 10 :
            computed >= 10 ? Math.round(computed) :
            Math.round(computed * 10) / 10;
          onUpdateComponentProp(comp.id, schema.key, Math.min(max, Math.max(min, rounded)));
        } else {
          onUpdateComponentProp(comp.id, schema.key, raw);
        }
      };

      return (
        <div key={schema.key} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`prop-${comp.id}-${schema.key}`} className="text-xs text-slate-300">
              {schema.label}
            </label>
            <div className="flex items-center gap-1">
              <input
                id={`prop-${comp.id}-${schema.key}`}
                type="number"
                value={Number.isFinite(numVal) ? numVal : 0}
                min={min}
                max={max}
                step={step}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isFinite(parsed)) {
                    onUpdateComponentProp(comp.id, schema.key, Math.max(min, Math.min(max, parsed)));
                  }
                }}
                className="w-24 rounded border border-[#1c2b47] bg-[#080d18] px-2 py-1 text-right text-xs font-mono tabular-nums text-cyan-200 focus:border-cyan-400 focus:outline-none"
              />
              {schema.unit && (
                <span className="text-[11px] font-mono text-slate-400 min-w-[22px]">
                  {schema.unit}
                </span>
              )}
            </div>
          </div>
          <input
            type="range"
            aria-label={`${schema.label} slider`}
            className="lab-slider"
            min={schema.logScale ? 0 : min}
            max={schema.logScale ? 100 : max}
            step={schema.logScale ? 0.5 : step}
            value={Number.isFinite(sliderValue) ? sliderValue : 0}
            onChange={(e) => handleSliderChange(parseFloat(e.target.value))}
          />
        </div>
      );
    }

    return null;
  };

  const renderDiagnostics = () => {
    if (!simulation || simulation.diagnostics.length === 0) return null;
    return (
      <div className="space-y-1.5">
        {simulation.diagnostics.map((d, idx) => {
          const isErr = d.severity === 'error';
          const isWarn = d.severity === 'warning';
          const cls = isErr
            ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
            : isWarn
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200';
          const Icon = isErr ? AlertCircle : isWarn ? AlertTriangle : Info;
          return (
            <div key={`${d.code}-${idx}`} className={`rounded-md border px-2.5 py-2 text-[11px] leading-snug ${cls}`}>
              <div className="flex items-start gap-2">
                <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">{d.title}</div>
                  <div className="opacity-85 mt-0.5">{d.message}</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderSelectedComponent = (comp: CircuitComponent) => {
    const def = COMPONENT_DEFINITIONS[comp.type];
    const tier = SUPPORT_TIER_META[def.support];
    const res = simulation?.components[comp.id];
    const terms = getComponentTerminals(comp);

    return (
      <div className="space-y-4">
        <div className="space-y-2 pb-3 border-b border-[#1c2b47]">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">{def.name}</h3>
            <div className="text-xs text-slate-300 mt-0.5" dir="rtl">
              {def.nameAr}
            </div>
            <div className={`text-[11px] font-medium mt-1.5 flex items-center gap-1.5 ${tier.colorClass}`}>
              <span>{tier.labelEn}</span>
              <span aria-hidden="true" className="opacity-50">·</span>
              <span dir="rtl">{tier.labelAr}</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">{def.description}</p>
            {def.supportNote && (
              <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[10.5px] text-amber-200 leading-snug">
                {def.supportNote}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <label htmlFor="comp-label-input" className="text-[11px] text-slate-400">
              Label
            </label>
            <input
              id="comp-label-input"
              type="text"
              value={comp.label}
              onChange={(e) => onUpdateComponentLabel(comp.id, e.target.value)}
              className="flex-1 rounded border border-[#1c2b47] bg-[#080d18] px-2 py-1 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <button
              type="button"
              onClick={onRotateSelected}
              className="flex items-center justify-center gap-1 rounded border border-[#1c2b47] bg-[#0f1729] py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors"
            >
              <RotateCw className="w-3 h-3" />
              Rotate
            </button>
            <button
              type="button"
              onClick={onDuplicateSelected}
              className="flex items-center justify-center gap-1 rounded border border-[#1c2b47] bg-[#0f1729] py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex items-center justify-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </button>
          </div>
        </div>

        {/* Editable parameters */}
        {def.properties.length > 0 && (
          <div className="space-y-3 pb-3 border-b border-[#1c2b47]">
            <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
              Parameters
            </h4>
            {def.properties.map((schema) => renderPropertyControl(comp, schema))}
          </div>
        )}

        {/* Prominent Multimeter / Wattmeter live reading */}
        {res?.meterReading && (
          <div className="rounded-md border border-cyan-500/40 bg-[#081322] px-3 py-2.5">
            <div className="text-[10px] text-slate-400">
              {comp.type === 'wattmeter' ? 'Active Power' : `Multimeter (${res.meterMode ?? 'V'} Mode)`}
            </div>
            <div className="text-xl font-mono tabular-nums font-bold text-emerald-300 mt-0.5">
              {res.meterReading}
            </div>
          </div>
        )}

        {/* Live electrical measurements */}
        {res && def.support !== 'planned' && (
          <div className="space-y-2.5 pb-3 border-b border-[#1c2b47]">
            <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
              Live Measurements
            </h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Voltage Drop</div>
                <div className="font-mono tabular-nums font-semibold text-cyan-300">
                  {formatVoltage(res.voltageDrop)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Current</div>
                <div className="font-mono tabular-nums font-semibold text-emerald-300">
                  {formatCurrent(res.current)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Power</div>
                <div className="font-mono tabular-nums font-semibold text-slate-200">
                  {formatPower(Math.abs(res.power))}
                  <span className="text-[10px] text-slate-500 ml-1">
                    {res.power < -1e-6 ? 'sup' : 'dis'}
                  </span>
                </div>
              </div>
              {res.operatingState && (
                <div>
                  <div className="text-[10px] text-slate-500">State</div>
                  <div className="text-[11px] font-medium text-slate-200">
                    {res.operatingState}
                  </div>
                </div>
              )}
            </div>

            {res.branchCurrents && (
              <div className="pt-2 border-t border-[#1c2b47]/70 space-y-1">
                <div className="text-[10px] text-slate-500">Branch Values</div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono tabular-nums">
                  {Object.entries(res.branchCurrents).map(([k, v]) => (
                    <div key={k} className="flex justify-between rounded bg-[#080d18] px-2 py-1 border border-[#1c2b47]">
                      <span className="text-slate-400">{k}</span>
                      <span className="text-slate-100">
                        {k.startsWith('V') ? formatVoltage(v) : formatCurrent(v)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {res.logicChannels && (
              <div className="pt-2 border-t border-[#1c2b47]/70 space-y-1">
                <div className="text-[10px] text-slate-500">Logic Channels</div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                  {Object.entries(res.logicChannels).map(([ch, val]) => (
                    <div key={ch} className="flex justify-between rounded bg-[#080d18] px-2 py-1 border border-[#1c2b47]">
                      <span className="text-slate-400">{ch}</span>
                      <span className={val === 1 ? 'text-emerald-300 font-semibold' : 'text-slate-500'}>
                        {val === 1 ? 'HIGH (1)' : 'LOW (0)'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mathematical model & terminal roles */}
        <div className="space-y-2 text-[11px]">
          <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
            Terminals & Model
          </h4>
          <div className="space-y-1">
            {terms.map((t) => {
              const tv = res?.terminalVoltages[t.id];
              return (
                <div key={t.id} className="flex items-center justify-between gap-2 px-1.5 py-0.5 rounded bg-[#080d18]/70">
                  <span className="font-mono text-cyan-300 font-semibold">{t.label}</span>
                  <span className="text-slate-400 truncate flex-1">{t.role ?? t.id}</span>
                  {def.support !== 'planned' && tv !== undefined && (
                    <span className="font-mono tabular-nums text-slate-200">{formatVoltage(tv)}</span>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[10.5px] font-mono text-slate-400 leading-snug pt-1">
            {def.modelSummary}
          </p>
        </div>

        {renderDiagnostics()}
      </div>
    );
  };

  const renderMultiSelect = () => (
    <div className="space-y-4">
      <div className="pb-3 border-b border-[#1c2b47]">
        <h3 className="text-sm font-semibold text-slate-100">
          {selectedComponentIds.length} Components Selected
        </h3>
        <div className="grid grid-cols-2 gap-1.5 mt-3">
          <button
            type="button"
            onClick={onRotateSelected}
            className="flex items-center justify-center gap-1 rounded border border-[#1c2b47] bg-[#0f1729] py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Rotate All
          </button>
          <button
            type="button"
            onClick={onDeleteSelected}
            className="flex items-center justify-center gap-1 rounded border border-rose-500/30 bg-rose-500/10 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete All
          </button>
        </div>
      </div>
      {renderDiagnostics()}
    </div>
  );

  const renderSelectedWire = () => {
    if (!selectedWire) return null;
    const wRes = simulation?.wires[selectedWire.id];
    const fromComp = circuit.components.find((c) => c.id === selectedWire.from.componentId);
    const toComp = circuit.components.find((c) => c.id === selectedWire.to.componentId);
    return (
      <div className="space-y-4">
        <div className="pb-3 border-b border-[#1c2b47] space-y-2">
          <h3 className="text-sm font-semibold text-slate-100">Wire Connection</h3>
          <p className="text-xs font-mono text-slate-400">
            {fromComp?.label ?? '?'}.{selectedWire.from.terminalId} → {toComp?.label ?? '?'}.{selectedWire.to.terminalId}
          </p>
          <button
            type="button"
            onClick={onDeleteSelected}
            className="w-full flex items-center justify-center gap-1.5 rounded border border-rose-500/30 bg-rose-500/10 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove Wire
          </button>
        </div>
        {wRes && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[10px] text-slate-500">Node Voltage</div>
              <div className="font-mono tabular-nums font-semibold text-cyan-300">
                {formatVoltage(wRes.voltage)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">Branch Current</div>
              <div className="font-mono tabular-nums font-semibold text-emerald-300">
                {formatCurrent(Math.abs(wRes.current))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderCircuitOverview = () => {
    const nodeEntries = simulation
      ? Object.entries(simulation.nodeVoltages).sort((a, b) => Number(a[0]) - Number(b[0]))
      : [];

    return (
      <div className="space-y-4">
        {renderDiagnostics()}

        {simulation && simulation.status !== 'empty' && (
          <div className="space-y-2 pb-3 border-b border-[#1c2b47]">
            <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
              Circuit Summary
            </h4>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Power Supplied</div>
                <div className="font-mono tabular-nums font-semibold text-cyan-300">
                  {formatPower(simulation.totalPowerSupplied)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Power Dissipated</div>
                <div className="font-mono tabular-nums font-semibold text-emerald-300">
                  {formatPower(simulation.totalPowerDissipated)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Total Current</div>
                <div className="font-mono tabular-nums font-semibold text-slate-100">
                  {formatCurrent(simulation.totalCurrent)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">Equiv. Resistance</div>
                <div className="font-mono tabular-nums font-semibold text-slate-100">
                  {simulation.equivalentResistance !== null
                    ? formatResistance(simulation.equivalentResistance)
                    : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {nodeEntries.length > 0 && simulation?.ok && (
          <div className="space-y-2 pb-3 border-b border-[#1c2b47]">
            <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
              Node Voltages
            </h4>
            <div className="space-y-1 text-xs font-mono tabular-nums">
              {nodeEntries.map(([id, v]) => (
                <div
                  key={id}
                  className="flex items-center justify-between px-2 py-1 rounded bg-[#080d18] border border-[#1c2b47]/80"
                >
                  <span className="text-slate-400">{id === '0' ? 'GND' : `Node ${id}`}</span>
                  <span className={id === '0' ? 'text-emerald-400' : 'text-cyan-300'}>
                    {formatVoltage(v)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {circuit.components.length > 0 && (
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold tracking-wide text-slate-400">
              Components ({circuit.components.length})
            </h4>
            <div className="space-y-1">
              {circuit.components.map((c) => {
                const r = simulation?.components[c.id];
                const isPlanned = COMPONENT_DEFINITIONS[c.type].support === 'planned';
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectComponent(c.id)}
                    className="w-full flex items-center justify-between rounded px-2 py-1.5 text-left text-xs border border-transparent hover:border-[#1c2b47] hover:bg-[#0f1729] transition-colors"
                  >
                    <span className="font-mono font-medium text-slate-200">{c.label}</span>
                    {isPlanned ? (
                      <span className="text-[10.5px] text-slate-500">Planned</span>
                    ) : r?.meterReading ? (
                      <span className="font-mono tabular-nums text-[11px] text-emerald-300">
                        {r.meterReading}
                      </span>
                    ) : r && c.type !== 'ground' ? (
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        <span className="text-cyan-300">{formatVoltage(r.voltageDrop)}</span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span className="text-emerald-300">{formatCurrent(Math.abs(r.current))}</span>
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] text-slate-500">0.00 V</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label="Properties and Analysis"
      className="flex flex-col h-full w-full bg-[#0c1322] border-l border-[#1c2b47]"
    >
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-[#1c2b47]">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-100">
            {selectedComp
              ? 'Properties'
              : selectedComponentIds.length > 1
              ? 'Selection'
              : selectedWire
              ? 'Wire'
              : 'Analysis'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {selectedComp
              ? selectedComp.label
              : selectedWire
              ? 'Electrical net'
              : 'Nodal solver output'}
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close properties panel"
            className="lg:hidden p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto lab-scroll px-3.5 py-3">
        {selectedComp
          ? renderSelectedComponent(selectedComp)
          : selectedComponentIds.length > 1
          ? renderMultiSelect()
          : selectedWire
          ? renderSelectedWire()
          : renderCircuitOverview()}
      </div>
    </aside>
  );
};

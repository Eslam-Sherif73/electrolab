import React from 'react';
import { COMPONENT_DEFINITIONS, LED_COLORS } from '../engine/components';
import type { CircuitComponent, ComponentResult, ComponentType, LogicGateKind } from '../engine/types';

interface SymbolProps {
  type: ComponentType;
  props?: Record<string, string | number | boolean>;
  result?: ComponentResult;
  isSimulating?: boolean;
  strokeColor?: string;
}

function renderLogicShape(kind: LogicGateKind, stroke: string, fill: string): React.ReactNode {
  switch (kind) {
    case 'AND':
      return <path d="M -22 -20 L 0 -20 A 20 20 0 0 1 0 20 L -22 20 Z" fill={fill} stroke={stroke} strokeWidth={2} />;
    case 'NAND':
      return (
        <>
          <path d="M -22 -20 L -4 -20 A 20 20 0 0 1 -4 20 L -22 20 Z" fill={fill} stroke={stroke} strokeWidth={2} />
          <circle cx={21} cy={0} r={4.5} fill="#0c1322" stroke={stroke} strokeWidth={2} />
        </>
      );
    case 'OR':
      return (
        <path
          d="M -24 -20 Q -12 0 -24 20 L -4 20 Q 14 20 24 0 Q 14 -20 -4 -20 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth={2}
        />
      );
    case 'NOR':
      return (
        <>
          <path
            d="M -24 -20 Q -12 0 -24 20 L -6 20 Q 10 20 18 0 Q 10 -20 -6 -20 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
          />
          <circle cx={22} cy={0} r={4.5} fill="#0c1322" stroke={stroke} strokeWidth={2} />
        </>
      );
    case 'XOR':
      return (
        <>
          <path d="M -29 -20 Q -17 0 -29 20" fill="none" stroke={stroke} strokeWidth={2} />
          <path
            d="M -22 -20 Q -10 0 -22 20 L -4 20 Q 14 20 24 0 Q 14 -20 -4 -20 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth={2}
          />
        </>
      );
    case 'NOT':
      return (
        <>
          <polygon points="-20,-18 -20,18 14,0" fill={fill} stroke={stroke} strokeWidth={2} />
          <circle cx={19} cy={0} r={4.5} fill="#0c1322" stroke={stroke} strokeWidth={2} />
        </>
      );
  }
}

export const ComponentSymbol: React.FC<SymbolProps> = ({
  type,
  props = {},
  result,
  isSimulating = false,
  strokeColor = '#cbd5e1',
}) => {
  const fill = '#0d1628';
  const def = COMPONENT_DEFINITIONS[type];
  const isPlanned = def.support === 'planned';
  const stroke = isPlanned ? '#64748b' : strokeColor;

  switch (type) {
    // ── 1. Sources ──
    case 'battery':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-12} stroke={stroke} strokeWidth={2} />
          <line x1={-17} y1={-12} x2={17} y2={-12} stroke="#22d3ee" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={-9} y1={-4} x2={9} y2={-4} stroke={stroke} strokeWidth={3} strokeLinecap="round" />
          <line x1={-17} y1={4} x2={17} y2={4} stroke="#22d3ee" strokeWidth={2.5} strokeLinecap="round" />
          <line x1={-9} y1={12} x2={9} y2={12} stroke={stroke} strokeWidth={3} strokeLinecap="round" />
          <line x1={0} y1={12} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
          <text x={14} y={-19} fontSize={12} fontWeight={600} fill="#22d3ee" className="font-mono">+</text>
          <text x={14} y={28} fontSize={13} fontWeight={600} fill="#94a3b8" className="font-mono">−</text>
        </g>
      );

    case 'dc_source':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-22} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={22} fill={fill} stroke="#22d3ee" strokeWidth={2} />
          <line x1={-6} y1={-8} x2={6} y2={-8} stroke="#22d3ee" strokeWidth={2} strokeLinecap="round" />
          <line x1={0} y1={-14} x2={0} y2={-2} stroke="#22d3ee" strokeWidth={2} strokeLinecap="round" />
          <line x1={-6} y1={9} x2={6} y2={9} stroke="#94a3b8" strokeWidth={2} strokeLinecap="round" />
          <line x1={0} y1={22} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'ac_source':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-22} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={22} fill={fill} stroke="#fbbf24" strokeWidth={2} />
          <path d="M -12 0 Q -6 -12 0 0 T 12 0" fill="none" stroke="#fbbf24" strokeWidth={2.2} strokeLinecap="round" />
          <line x1={0} y1={22} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'current_source':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-22} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={22} fill={fill} stroke="#34d399" strokeWidth={2} />
          <line x1={0} y1={12} x2={0} y2={-10} stroke="#34d399" strokeWidth={2.2} strokeLinecap="round" />
          <polygon points="0,-14 -6,-5 6,-5" fill="#34d399" />
          <line x1={0} y1={22} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'pulse_source':
      return (
        <g>
          <line x1={0} y1={-40} x2={0} y2={-22} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={22} fill={fill} stroke="#a78bfa" strokeWidth={2} />
          <polyline
            points="-13,6 -9,6 -9,-8 -1,-8 -1,6 7,6 7,-8 13,-8"
            fill="none"
            stroke="#a78bfa"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <line x1={0} y1={22} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'ground':
      return (
        <g>
          <line x1={0} y1={-20} x2={0} y2={-2} stroke={stroke} strokeWidth={2} />
          <line x1={-16} y1={-2} x2={16} y2={-2} stroke="#34d399" strokeWidth={2.2} strokeLinecap="round" />
          <line x1={-10} y1={5} x2={10} y2={5} stroke="#34d399" strokeWidth={2} strokeLinecap="round" />
          <line x1={-4} y1={12} x2={4} y2={12} stroke="#34d399" strokeWidth={2} strokeLinecap="round" />
        </g>
      );

    case 'vcc_rail':
      return (
        <g>
          <line x1={0} y1={20} x2={0} y2={-2} stroke={stroke} strokeWidth={2} />
          <polyline points="-12,-2 0,-16 12,-2" fill="rgba(34,211,238,0.18)" stroke="#22d3ee" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
      );

    // ── 2. Passive ──
    case 'resistor':
      return (
        <g>
          <line x1={-40} y1={0} x2={-24} y2={0} stroke={stroke} strokeWidth={2} />
          <polyline points="-24,0 -20,-9 -12,9 -4,-9 4,9 12,-9 20,9 24,0" fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={24} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'potentiometer':
      return (
        <g>
          <line x1={-40} y1={0} x2={-24} y2={0} stroke={stroke} strokeWidth={2} />
          <polyline points="-24,0 -20,-9 -12,9 -4,-9 4,9 12,-9 20,9 24,0" fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <line x1={24} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={0} y1={-40} x2={0} y2={-11} stroke="#22d3ee" strokeWidth={2} />
          <polygon points="0,-9 -5,-17 5,-17" fill="#22d3ee" />
        </g>
      );

    case 'photoresistor':
      return (
        <g>
          <line x1={-40} y1={0} x2={-24} y2={0} stroke={stroke} strokeWidth={2} />
          <polyline points="-24,0 -20,-8 -12,8 -4,-8 4,8 12,-8 20,8 24,0" fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" />
          <line x1={24} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={18} fill="none" stroke="#fbbf24" strokeWidth={1.3} strokeDasharray="3 2" opacity={0.7} />
          <g stroke="#fbbf24" strokeWidth={1.5} strokeLinecap="round">
            <line x1={-16} y1={-22} x2={-8} y2={-14} />
            <polyline points="-12,-14 -8,-14 -8,-18" fill="none" />
            <line x1={-8} y1={-26} x2={0} y2={-18} />
            <polyline points="-4,-18 0,-18 0,-22" fill="none" />
          </g>
        </g>
      );

    case 'capacitor': {
      const v = isSimulating ? Math.abs(result?.voltageDrop ?? 0) : 0;
      const tint = v > 0.2 ? '#22d3ee' : stroke;
      return (
        <g>
          <line x1={-40} y1={0} x2={-5} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-5} y1={-14} x2={-5} y2={14} stroke={tint} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={5} y1={-14} x2={5} y2={14} stroke={tint} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={5} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'electrolytic_cap': {
      const rev = isSimulating && (result?.voltageDrop ?? 0) < -0.5;
      const tint = rev ? '#fb7185' : '#22d3ee';
      return (
        <g>
          <line x1={-40} y1={0} x2={-5} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-5} y1={-14} x2={-5} y2={14} stroke={tint} strokeWidth={2.8} strokeLinecap="round" />
          <path d="M 8 -14 Q 2 0 8 14" fill="none" stroke={stroke} strokeWidth={2.4} strokeLinecap="round" />
          <line x1={5} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <text x={-16} y={-9} fontSize={10} fontWeight={700} fill={tint} className="font-mono">+</text>
        </g>
      );
    }

    case 'inductor':
      return (
        <g>
          <line x1={-40} y1={0} x2={-24} y2={0} stroke={stroke} strokeWidth={2} />
          <path d="M -24 0 A 6 8 0 0 1 -12 0 A 6 8 0 0 1 0 0 A 6 8 0 0 1 12 0 A 6 8 0 0 1 24 0" fill="none" stroke={stroke} strokeWidth={2} strokeLinecap="round" />
          <line x1={24} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );

    case 'transformer':
      return (
        <g>
          <line x1={-40} y1={-20} x2={-16} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-16} y2={20} stroke={stroke} strokeWidth={2} />
          <path d="M -16 -20 A 8 7 0 0 1 -16 -7 A 8 7 0 0 1 -16 7 A 8 7 0 0 1 -16 20" fill="none" stroke="#22d3ee" strokeWidth={2} />
          <line x1={-3} y1={-22} x2={-3} y2={22} stroke="#94a3b8" strokeWidth={1.6} />
          <line x1={3} y1={-22} x2={3} y2={22} stroke="#94a3b8" strokeWidth={1.6} />
          <path d="M 16 -20 A 8 7 0 0 0 16 -7 A 8 7 0 0 0 16 7 A 8 7 0 0 0 16 20" fill="none" stroke="#fbbf24" strokeWidth={2} />
          <line x1={16} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={16} y1={20} x2={40} y2={20} stroke={stroke} strokeWidth={2} />
        </g>
      );

    // ── 3. Switches & Protection ──
    case 'switch': {
      const closed = Boolean(props.closed);
      const swColor = closed ? '#34d399' : '#fbbf24';
      return (
        <g>
          <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={-18} cy={0} r={3.5} fill={fill} stroke={swColor} strokeWidth={2} />
          <circle cx={18} cy={0} r={3.5} fill={fill} stroke={swColor} strokeWidth={2} />
          <line x1={-15} y1={0} x2={closed ? 15 : 13} y2={closed ? 0 : -16} stroke={swColor} strokeWidth={2.6} strokeLinecap="round" />
          <rect x={-22} y={-20} width={44} height={32} fill="transparent" />
        </g>
      );
    }

    case 'push_button': {
      const closed = Boolean(props.closed);
      const c = closed ? '#34d399' : '#fbbf24';
      return (
        <g>
          <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={-16} cy={0} r={3} fill={fill} stroke={c} strokeWidth={2} />
          <circle cx={16} cy={0} r={3} fill={fill} stroke={c} strokeWidth={2} />
          <line x1={-18} y1={closed ? -2 : -11} x2={18} y2={closed ? -2 : -11} stroke={c} strokeWidth={2.4} strokeLinecap="round" />
          <line x1={0} y1={closed ? -2 : -11} x2={0} y2={closed ? -10 : -20} stroke={c} strokeWidth={2} strokeLinecap="round" />
          <line x1={-8} y1={closed ? -10 : -20} x2={8} y2={closed ? -10 : -20} stroke={c} strokeWidth={2.4} strokeLinecap="round" />
          <rect x={-22} y={-22} width={44} height={32} fill="transparent" />
        </g>
      );
    }

    case 'spdt_switch': {
      const pos = String(props.position ?? 'a');
      return (
        <g>
          <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={20} x2={40} y2={20} stroke={stroke} strokeWidth={2} />
          <circle cx={-16} cy={0} r={3.2} fill={fill} stroke="#22d3ee" strokeWidth={2} />
          <circle cx={16} cy={-20} r={3.2} fill={fill} stroke={pos === 'a' ? '#34d399' : '#64748b'} strokeWidth={2} />
          <circle cx={16} cy={20} r={3.2} fill={fill} stroke={pos === 'b' ? '#34d399' : '#64748b'} strokeWidth={2} />
          <line x1={-13} y1={0} x2={13} y2={pos === 'a' ? -18 : 18} stroke="#34d399" strokeWidth={2.4} strokeLinecap="round" />
          <rect x={-24} y={-26} width={48} height={52} fill="transparent" />
        </g>
      );
    }

    case 'relay': {
      const active = isSimulating && Boolean(result?.relayActive);
      return (
        <g>
          <rect x={-30} y={-32} width={60} height={64} rx={5} fill={fill} stroke={active ? '#34d399' : stroke} strokeWidth={1.6} />
          <line x1={-40} y1={-20} x2={-16} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-16} y2={20} stroke={stroke} strokeWidth={2} />
          <rect x={-22} y={-14} width={12} height={28} rx={2} fill="none" stroke={active ? '#34d399' : '#22d3ee'} strokeWidth={1.8} />
          <line x1={-6} y1={0} x2={8} y2={0} stroke="#64748b" strokeWidth={1.4} strokeDasharray="3 3" />
          <line x1={16} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={16} y1={20} x2={40} y2={20} stroke={stroke} strokeWidth={2} />
          <circle cx={16} cy={-16} r={2.5} fill={fill} stroke={active ? '#34d399' : '#fbbf24'} strokeWidth={1.8} />
          <circle cx={16} cy={16} r={2.5} fill={fill} stroke={active ? '#34d399' : '#fbbf24'} strokeWidth={1.8} />
          <line x1={16} y1={14} x2={active ? 16 : 6} y2={-13} stroke={active ? '#34d399' : '#fbbf24'} strokeWidth={2.2} strokeLinecap="round" />
        </g>
      );
    }

    case 'fuse': {
      const blown = Boolean(props.blown) || Boolean(isSimulating && result?.fuseBlown);
      return (
        <g>
          <line x1={-40} y1={0} x2={-22} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={22} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <rect x={-22} y={-10} width={44} height={20} rx={3} fill={fill} stroke={blown ? '#fb7185' : stroke} strokeWidth={1.8} />
          {blown ? (
            <path d="M -18 0 L -6 0 L -2 -5 M 4 5 L 8 0 L 18 0" fill="none" stroke="#fb7185" strokeWidth={2} strokeLinecap="round" />
          ) : (
            <path d="M -22 0 Q -11 -9 0 0 T 22 0" fill="none" stroke="#fbbf24" strokeWidth={2} />
          )}
        </g>
      );
    }

    case 'circuit_breaker':
      return (
        <g>
          <line x1={-40} y1={0} x2={-20} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={20} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <rect x={-20} y={-12} width={40} height={24} rx={3} fill={fill} stroke={stroke} strokeWidth={1.6} strokeDasharray="4 2" />
          <text x={0} y={4} textAnchor="middle" fontSize={8.5} fill="#94a3b8" className="font-mono">CB</text>
        </g>
      );

    // ── 4. Semiconductors ──
    case 'diode': {
      const conducting = isSimulating && (result?.current ?? 0) > 1e-4;
      const dStroke = conducting ? '#34d399' : stroke;
      return (
        <g>
          <line x1={-40} y1={0} x2={-11} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon points="-11,-11 -11,11 11,0" fill={conducting ? 'rgba(52,211,153,0.22)' : fill} stroke={dStroke} strokeWidth={2} strokeLinejoin="round" />
          <line x1={11} y1={-11} x2={11} y2={11} stroke={dStroke} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={11} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'zener_diode': {
      const clamp = isSimulating && result?.operatingState?.startsWith('Zener');
      const dStroke = clamp ? '#fbbf24' : stroke;
      return (
        <g>
          <line x1={-40} y1={0} x2={-11} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon points="-11,-11 -11,11 11,0" fill={clamp ? 'rgba(251,191,36,0.2)' : fill} stroke={dStroke} strokeWidth={2} strokeLinejoin="round" />
          <polyline points="6,-13 11,-11 11,11 16,13" fill="none" stroke={dStroke} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          <line x1={11} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'schottky_diode': {
      const on = isSimulating && (result?.current ?? 0) > 1e-4;
      const dStroke = on ? '#22d3ee' : stroke;
      return (
        <g>
          <line x1={-40} y1={0} x2={-11} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon points="-11,-11 -11,11 11,0" fill={on ? 'rgba(34,211,238,0.2)' : fill} stroke={dStroke} strokeWidth={2} strokeLinejoin="round" />
          <polyline points="15,-7 15,-11 11,-11 11,11 7,11 7,7" fill="none" stroke={dStroke} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          <line x1={11} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'led': {
      const colorKey = String(props.color ?? 'red');
      const meta = LED_COLORS[colorKey] ?? LED_COLORS.red;
      const brightness = isSimulating ? Math.max(0, Math.min(1, result?.ledBrightness ?? 0)) : 0;
      const isBurn = isSimulating && Boolean(result?.ledOvercurrent);
      const glowRadius = 14 + brightness * 16;
      return (
        <g>
          {brightness > 0.03 && (
            <circle cx={0} cy={0} r={glowRadius} fill={isBurn ? '#fb7185' : meta.hex} opacity={0.14 + brightness * 0.34} style={{ filter: `blur(${6 + brightness * 4}px)` }} />
          )}
          <line x1={-40} y1={0} x2={-12} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon
            points="-12,-12 -12,12 12,0"
            fill={brightness > 0.05 ? meta.hex : fill}
            fillOpacity={brightness > 0.05 ? 0.35 + brightness * 0.65 : 1}
            stroke={brightness > 0.05 ? meta.hex : stroke}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <line x1={12} y1={-12} x2={12} y2={12} stroke={brightness > 0.05 ? meta.hex : stroke} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={12} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <g stroke={brightness > 0.05 ? meta.hex : '#64748b'} strokeWidth={1.5} strokeLinecap="round" opacity={brightness > 0.05 ? 0.95 : 0.6}>
            <line x1={2} y1={-14} x2={10} y2={-22} />
            <polyline points="6,-22 10,-22 10,-18" fill="none" />
            <line x1={10} y1={-12} x2={18} y2={-20} />
            <polyline points="14,-20 18,-20 18,-16" fill="none" />
          </g>
          {isBurn && (
            <text x={0} y={-24} textAnchor="middle" fontSize={10} fontWeight={600} fill="#fb7185">OVERCURRENT</text>
          )}
        </g>
      );
    }

    case 'npn': {
      const active = isSimulating && (result?.operatingState === 'Active' || result?.operatingState === 'Saturation');
      const s = active ? '#34d399' : stroke;
      return (
        <g>
          <circle cx={4} cy={0} r={24} fill={fill} stroke={s} strokeWidth={1.6} />
          <line x1={-40} y1={0} x2={-6} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-6} y1={-14} x2={-6} y2={14} stroke={s} strokeWidth={3} strokeLinecap="round" />
          <polyline points="-6,-6 20,-24 20,-40" fill="none" stroke={stroke} strokeWidth={2} />
          <polyline points="-6,6 20,24 20,40" fill="none" stroke={stroke} strokeWidth={2} />
          <polygon points="15,21 10,12 4,18" fill={s} />
        </g>
      );
    }

    case 'pnp': {
      const active = isSimulating && (result?.operatingState === 'Active' || result?.operatingState === 'Saturation');
      const s = active ? '#34d399' : stroke;
      return (
        <g>
          <circle cx={4} cy={0} r={24} fill={fill} stroke={s} strokeWidth={1.6} />
          <line x1={-40} y1={0} x2={-6} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-6} y1={-14} x2={-6} y2={14} stroke={s} strokeWidth={3} strokeLinecap="round" />
          <polyline points="-6,-6 20,-24 20,-40" fill="none" stroke={stroke} strokeWidth={2} />
          <polygon points="-2,-9 8,-10 4,-17" fill={s} />
          <polyline points="-6,6 20,24 20,40" fill="none" stroke={stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'mosfet': {
      const on = isSimulating && (result?.current ?? 0) > 1e-4;
      const s = on ? '#22d3ee' : stroke;
      return (
        <g>
          <circle cx={4} cy={0} r={24} fill={fill} stroke={s} strokeWidth={1.6} />
          <polyline points="-40,20 -10,20 -10,-14" fill="none" stroke={stroke} strokeWidth={2} />
          <line x1={-2} y1={-15} x2={-2} y2={-7} stroke={s} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={-2} y1={-4} x2={-2} y2={4} stroke={s} strokeWidth={2.5} strokeLinecap="round" />
          <line x1={-2} y1={7} x2={-2} y2={15} stroke={s} strokeWidth={2.5} strokeLinecap="round" />
          <polyline points="-2,-11 20,-11 20,-40" fill="none" stroke={stroke} strokeWidth={2} />
          <polyline points="-2,11 20,11 20,40" fill="none" stroke={stroke} strokeWidth={2} />
          <polyline points="-2,0 20,0 20,11" fill="none" stroke={stroke} strokeWidth={1.5} />
          <polygon points="-1,0 7,-3.5 7,3.5" fill={s} />
        </g>
      );
    }

    case 'scr':
      return (
        <g>
          <line x1={-40} y1={0} x2={-11} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon points="-11,-11 -11,11 11,0" fill={fill} stroke={stroke} strokeWidth={2} strokeDasharray="3 2" />
          <line x1={11} y1={-11} x2={11} y2={11} stroke={stroke} strokeWidth={2.2} strokeDasharray="3 2" />
          <line x1={11} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <polyline points="11,8 0,20 0,40" fill="none" stroke={stroke} strokeWidth={1.8} strokeDasharray="3 2" />
        </g>
      );

    // ── 5. Analog ICs ──
    case 'opamp':
    case 'comparator':
    case 'instrumentation_amp': {
      const accent = type === 'comparator' ? '#fbbf24' : type === 'instrumentation_amp' ? '#64748b' : '#22d3ee';
      return (
        <g>
          <line x1={-40} y1={-20} x2={-24} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-24} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={26} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <polygon points="-24,-28 -24,28 28,0" fill={fill} stroke={accent} strokeWidth={2} strokeDasharray={isPlanned ? '4 2' : 'none'} strokeLinejoin="round" />
          <text x={-18} y={type === 'opamp' ? -12 : 17} fontSize={11} fontWeight={600} fill="#fb7185" className="font-mono">−</text>
          <text x={-18} y={type === 'opamp' ? 18 : -11} fontSize={11} fontWeight={600} fill="#34d399" className="font-mono">+</text>
          {type === 'comparator' && <text x={-2} y={4} fontSize={8} fill="#fbbf24" className="font-mono">CMP</text>}
          {type === 'instrumentation_amp' && <text x={-4} y={4} fontSize={8} fill="#94a3b8" className="font-mono">INA</text>}
        </g>
      );
    }

    case 'regulator_7805':
      return (
        <g>
          <rect x={-28} y={-28} width={56} height={56} rx={4} fill={fill} stroke="#22d3ee" strokeWidth={1.8} />
          <line x1={-40} y1={-20} x2={-28} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={28} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={0} y1={28} x2={0} y2={40} stroke={stroke} strokeWidth={2} />
          <text x={0} y={-4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#22d3ee" className="font-mono">7805</text>
          <text x={0} y={10} textAnchor="middle" fontSize={8} fill="#94a3b8" className="font-mono">REG</text>
        </g>
      );

    case 'timer_555':
      return (
        <g>
          <rect x={-28} y={-30} width={56} height={60} rx={4} fill={fill} stroke="#a78bfa" strokeWidth={1.8} />
          <line x1={-40} y1={-20} x2={-28} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-28} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={28} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#a78bfa" className="font-mono">555</text>
        </g>
      );

    // ── 6. Digital & Displays ──
    case 'logic_gate': {
      const kind = String(props.gateType ?? 'AND') as LogicGateKind;
      const isNot = kind === 'NOT';
      const outHigh = isSimulating && (result?.terminalVoltages.out ?? 0) >= Number(props.threshold ?? 2.5);
      const gStroke = outHigh ? '#34d399' : stroke;
      return (
        <g>
          {isNot ? (
            <line x1={-40} y1={0} x2={-20} y2={0} stroke={stroke} strokeWidth={2} />
          ) : (
            <>
              <line x1={-40} y1={-20} x2={-22} y2={-20} stroke={stroke} strokeWidth={2} />
              <line x1={-40} y1={20} x2={-22} y2={20} stroke={stroke} strokeWidth={2} />
            </>
          )}
          <line x1={24} y1={0} x2={40} y2={0} stroke={gStroke} strokeWidth={2} />
          {renderLogicShape(kind, gStroke, fill)}
          <text x={isNot ? -6 : -3} y={4} textAnchor="middle" fontSize={9} fontWeight={600} fill="#cbd5e1" className="font-mono">
            {kind}
          </text>
        </g>
      );
    }

    case 'd_flipflop':
    case 'counter_4bit': {
      const isCtr = type === 'counter_4bit';
      return (
        <g>
          <rect x={-28} y={-30} width={56} height={60} rx={4} fill={fill} stroke={isCtr ? '#64748b' : '#22d3ee'} strokeWidth={1.8} strokeDasharray={isCtr ? '4 2' : 'none'} />
          <line x1={-40} y1={-20} x2={-28} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-28} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={28} y1={-20} x2={40} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={28} y1={20} x2={40} y2={20} stroke={stroke} strokeWidth={2} />
          <text x={-22} y={-16} fontSize={8} fill="#94a3b8" className="font-mono">{isCtr ? 'CK' : 'D'}</text>
          <text x={-22} y={23} fontSize={8} fill="#94a3b8" className="font-mono">{isCtr ? 'RS' : 'CK'}</text>
          <text x={22} y={-16} textAnchor="end" fontSize={8} fill="#34d399" className="font-mono">{isCtr ? 'Q0' : 'Q'}</text>
          <text x={22} y={23} textAnchor="end" fontSize={8} fill="#94a3b8" className="font-mono">{isCtr ? 'Q1' : 'Q̄'}</text>
          <text x={0} y={4} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#cbd5e1" className="font-mono">{isCtr ? '4-BIT' : 'D-FF'}</text>
        </g>
      );
    }

    case 'seven_seg': {
      const seg = result?.segments ?? {};
      const onC = '#ff4d5e';
      const offC = '#1e2c44';
      return (
        <g>
          <rect x={-26} y={-32} width={52} height={82} rx={5} fill="#080d18" stroke={stroke} strokeWidth={1.8} />
          {/* Input lines */}
          <line x1={-40} y1={-20} x2={-26} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={0} x2={-26} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-26} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={40} x2={-26} y2={40} stroke={stroke} strokeWidth={2} />
          <line x1={0} y1={50} x2={0} y2={60} stroke="#34d399" strokeWidth={2} />
          {/* 7 segments */}
          <line x1={-10} y1={-20} x2={10} y2={-20} stroke={seg.a ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={12} y1={-17} x2={12} y2={-2} stroke={seg.b ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={12} y1={6} x2={12} y2={22} stroke={seg.c ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={-10} y1={25} x2={10} y2={25} stroke={seg.d ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={-12} y1={6} x2={-12} y2={22} stroke={seg.e ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={-12} y1={-17} x2={-12} y2={-2} stroke={seg.f ? onC : offC} strokeWidth={4} strokeLinecap="round" />
          <line x1={-10} y1={2} x2={10} y2={2} stroke={seg.g ? onC : offC} strokeWidth={4} strokeLinecap="round" />
        </g>
      );
    }

    case 'lcd_16x2':
      return (
        <g>
          <rect x={-48} y={-26} width={96} height={52} rx={4} fill="#0e221b" stroke="#64748b" strokeWidth={1.6} strokeDasharray="4 2" />
          <line x1={-60} y1={-20} x2={-48} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-60} y1={20} x2={-48} y2={20} stroke={stroke} strokeWidth={2} />
          <rect x={-38} y={-14} width={76} height={28} rx={2} fill="#143328" stroke="#2c5947" strokeWidth={1} />
          <text x={0} y={3} textAnchor="middle" fontSize={8} fill="#6ee7b7" className="font-mono" opacity={0.7}>LCD 16×2</text>
        </g>
      );

    case 'logic_probe': {
      const bit = result?.logicChannels?.IN ?? 0;
      const on = isSimulating && bit === 1;
      const c = on ? '#34d399' : '#64748b';
      return (
        <g>
          <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={6} cy={0} r={20} fill={on ? 'rgba(52,211,153,0.18)' : fill} stroke={c} strokeWidth={2} />
          <text x={6} y={6} textAnchor="middle" fontSize={16} fontWeight={700} fill={on ? '#6ee7b7' : '#94a3b8'} className="font-mono">
            {isSimulating ? String(bit) : '?'}
          </text>
        </g>
      );
    }

    case 'clock_gen':
      return (
        <g>
          <line x1={18} y1={0} x2={40} y2={0} stroke="#a78bfa" strokeWidth={2} />
          <rect x={-26} y={-18} width={44} height={36} rx={4} fill={fill} stroke="#a78bfa" strokeWidth={1.8} />
          <polyline points="-18,6 -12,6 -12,-7 -4,-7 -4,6 4,6 4,-7 10,-7" fill="none" stroke="#a78bfa" strokeWidth={2} strokeLinejoin="round" />
        </g>
      );

    case 'arduino': {
      const d13 = Boolean(props.d13High);
      const d2 = Boolean(props.d2High);
      const d3 = Boolean(props.d3High);
      return (
        <g>
          <rect x={-48} y={-54} width={96} height={108} rx={6} fill="#0c2434" stroke="#22d3ee" strokeWidth={1.8} />
          <rect x={-16} y={-60} width={32} height={12} rx={2} fill="#1f2f45" stroke="#64748b" strokeWidth={1.2} />
          <rect x={-14} y={-12} width={28} height={38} rx={2} fill="#0f172a" stroke="#334155" strokeWidth={1.2} />
          <text x={0} y={-24} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#22d3ee" className="font-mono">UNO</text>
          <text x={0} y={10} textAnchor="middle" fontSize={7} fill="#64748b" className="font-mono">328P</text>
          <line x1={-60} y1={-40} x2={-48} y2={-40} stroke="#22d3ee" strokeWidth={2} />
          <text x={-43} y={-37} fontSize={8} fill="#22d3ee" className="font-mono">5V</text>
          <line x1={-60} y1={40} x2={-48} y2={40} stroke="#34d399" strokeWidth={2} />
          <text x={-43} y={43} fontSize={8} fill="#34d399" className="font-mono">GND</text>
          <line x1={48} y1={-40} x2={60} y2={-40} stroke={d13 ? '#34d399' : '#64748b'} strokeWidth={2} />
          <text x={43} y={-37} textAnchor="end" fontSize={8} fill={d13 ? '#34d399' : '#94a3b8'} className="font-mono">D13</text>
          <line x1={48} y1={0} x2={60} y2={0} stroke={d2 ? '#34d399' : '#64748b'} strokeWidth={2} />
          <text x={43} y={3} textAnchor="end" fontSize={8} fill={d2 ? '#34d399' : '#94a3b8'} className="font-mono">D2</text>
          <line x1={48} y1={40} x2={60} y2={40} stroke={d3 ? '#34d399' : '#64748b'} strokeWidth={2} />
          <text x={43} y={43} textAnchor="end" fontSize={8} fill={d3 ? '#34d399' : '#94a3b8'} className="font-mono">D3</text>
        </g>
      );
    }

    // ── 7. Loads & Motors ──
    case 'lamp': {
      const b = isSimulating ? Math.max(0, Math.min(1, result?.lampBrightness ?? 0)) : 0;
      return (
        <g>
          {b > 0.04 && (
            <circle cx={0} cy={0} r={22 + b * 14} fill="#fde047" opacity={0.14 + b * 0.34} style={{ filter: `blur(${6 + b * 4}px)` }} />
          )}
          <line x1={-40} y1={0} x2={-18} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={18} fill={b > 0.05 ? `rgba(253,224,71,${0.18 + b * 0.48})` : fill} stroke={b > 0.05 ? '#fde047' : stroke} strokeWidth={2} />
          <line x1={-12} y1={-12} x2={12} y2={12} stroke={b > 0.05 ? '#fef08a' : stroke} strokeWidth={2} />
          <line x1={-12} y1={12} x2={12} y2={-12} stroke={b > 0.05 ? '#fef08a' : stroke} strokeWidth={2} />
        </g>
      );
    }

    case 'dc_motor': {
      const rpm = isSimulating ? (result?.motorRpm ?? 0) : 0;
      const active = rpm > 10;
      const reverse = (result?.voltageDrop ?? 0) < -0.05;
      // Scale angular period smoothly with real RPM (faster voltage -> faster spin)
      const spinDuration = active
        ? Math.max(0.14, Math.min(1.6, 180 / Math.max(rpm, 60)))
        : 0;
      const blurOpacity = active ? Math.min(0.42, 0.12 + rpm / 4500) : 0;
      const bladeFill = active ? '#34d399' : '#64748b';
      const bladeStroke = active ? '#a7f3d0' : '#94a3b8';

      return (
        <g>
          {/* Leads */}
          <line x1={-40} y1={0} x2={-21} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={21} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          {/* Subtle polarity ticks */}
          <text x={-28} y={-5} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#94a3b8" className="font-mono">+</text>
          <text x={28} y={-5} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#94a3b8" className="font-mono">−</text>
          {/* Motor outer casing */}
          <circle
            cx={0}
            cy={0}
            r={21}
            fill="#0b1322"
            stroke={active ? '#34d399' : stroke}
            strokeWidth={2}
          />
          {/* Inner stator / vent groove */}
          <circle
            cx={0}
            cy={0}
            r={17.5}
            fill="none"
            stroke={active ? 'rgba(52,211,153,0.35)' : '#243452'}
            strokeWidth={1.2}
            strokeDasharray="3 3"
          />
          {/* Faint motion-blur halo while spinning */}
          {active && (
            <circle
              cx={0}
              cy={0}
              r={15.5}
              fill={`rgba(52,211,153,${blurOpacity * 0.35})`}
              stroke={`rgba(110,231,183,${blurOpacity})`}
              strokeWidth={3.5}
            />
          )}
          {/* Subtle motor letter underneath the fan */}
          <text
            x={0}
            y={14}
            textAnchor="middle"
            fontSize={7.5}
            fontWeight={700}
            fill={active ? 'rgba(110,231,183,0.55)' : 'rgba(148,163,184,0.45)'}
            className="font-mono"
          >
            M
          </text>
          {/* Mounted 3-blade fan rotor spinning on shaft */}
          <g
            className={active ? 'motor-fan-anim' : undefined}
            style={
              active
                ? {
                    transformOrigin: '0px 0px',
                    animation: `${reverse ? 'electroMotorSpinReverse' : 'electroMotorSpin'} ${spinDuration.toFixed(3)}s linear infinite`,
                  }
                : undefined
            }
          >
            {[0, 120, 240].map((angle) => (
              <g key={angle} transform={`rotate(${angle})`}>
                <path
                  d="M 0 -2 C 5 -6, 6 -15, 0 -17.5 C -4.5 -15.5, -4 -7, 0 -2 Z"
                  fill={bladeFill}
                  fillOpacity={active ? 0.92 : 0.72}
                  stroke={bladeStroke}
                  strokeWidth={0.85}
                />
                {/* Leading edge highlight */}
                <path
                  d="M 0.8 -4.5 C 3 -8, 3.2 -13, 0.4 -15.5"
                  fill="none"
                  stroke={active ? '#ecfdf5' : '#cbd5e1'}
                  strokeWidth={0.7}
                  opacity={active ? 0.7 : 0.4}
                  strokeLinecap="round"
                />
              </g>
            ))}
          </g>
          {/* Center shaft hub & brass retaining nut */}
          <circle cx={0} cy={0} r={4.4} fill="#1e293b" stroke={active ? '#a7f3d0' : '#94a3b8'} strokeWidth={1.1} />
          <circle cx={0} cy={0} r={1.8} fill={active ? '#fbbf24' : '#cbd5e1'} />
          {/* Live RPM & spin direction readout */}
          {active && (
            <text x={0} y={32} textAnchor="middle" fontSize={8.5} fill="#34d399" className="font-mono tabular-nums">
              {reverse ? '↺ ' : '↻ '}
              {rpm} RPM
            </text>
          )}
        </g>
      );
    }

    case 'buzzer': {
      const on = isSimulating && Boolean(result?.buzzerActive);
      return (
        <g>
          <line x1={-40} y1={0} x2={-16} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={16} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <g
            className={on ? 'buzzer-vibe-anim' : undefined}
            style={
              on
                ? { animation: 'electroBuzzerVibe 0.08s linear infinite' }
                : undefined
            }
          >
            {/* Piezo housing */}
            <rect
              x={-16}
              y={-15}
              width={32}
              height={30}
              rx={5}
              fill={on ? '#1c1808' : fill}
              stroke={on ? '#fbbf24' : stroke}
              strokeWidth={2}
            />
            {/* Brass piezo disc dome */}
            <circle
              cx={0}
              cy={0}
              r={10.5}
              fill={on ? 'rgba(251,191,36,0.22)' : '#1a263d'}
              stroke={on ? '#fbbf24' : '#475569'}
              strokeWidth={1.2}
            />
            {/* Acoustic aperture */}
            <circle cx={0} cy={0} r={4.5} fill={on ? '#fbbf24' : '#334155'} />
            <circle cx={0} cy={0} r={1.8} fill={on ? '#fef3c7' : '#0f172a'} />
          </g>
          {/* Animated radiating sound waves */}
          {on && (
            <g stroke="#fbbf24" strokeWidth={1.6} fill="none" strokeLinecap="round">
              <path
                d="M -11 -20 Q 0 -27 11 -20"
                className="buzzer-wave-anim"
                style={{
                  transformOrigin: '0px -20px',
                  animation: 'electroBuzzerWave 0.65s ease-out infinite',
                }}
              />
              <path
                d="M -16 -24 Q 0 -34 16 -24"
                className="buzzer-wave-anim"
                style={{
                  transformOrigin: '0px -24px',
                  animation: 'electroBuzzerWave 0.65s ease-out 0.22s infinite',
                }}
              />
            </g>
          )}
        </g>
      );
    }

    case 'servo_motor':
      return (
        <g>
          <rect x={-26} y={-24} width={52} height={48} rx={4} fill={fill} stroke="#64748b" strokeWidth={1.6} strokeDasharray="4 2" />
          <line x1={-40} y1={-20} x2={-26} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={0} x2={-26} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-26} y2={20} stroke={stroke} strokeWidth={2} />
          <circle cx={4} cy={0} r={10} fill="none" stroke="#64748b" strokeWidth={1.6} />
          <text x={4} y={3} textAnchor="middle" fontSize={7.5} fill="#94a3b8" className="font-mono">SRV</text>
        </g>
      );

    // ── 8. Instruments ──
    case 'multimeter': {
      const mode = String(props.mode ?? 'V');
      const reading = isSimulating ? (result?.meterReading ?? '—') : `DMM ${mode}`;
      return (
        <g>
          <line x1={-40} y1={0} x2={-32} y2={0} stroke="#ef4444" strokeWidth={2} />
          <line x1={32} y1={0} x2={40} y2={0} stroke="#94a3b8" strokeWidth={2} />
          <rect x={-32} y={-24} width={64} height={48} rx={6} fill="#101c30" stroke="#fbbf24" strokeWidth={1.8} />
          <rect x={-25} y={-17} width={50} height={18} rx={2} fill="#08141c" stroke="#1f3b4d" strokeWidth={1} />
          <text x={0} y={-5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#34d399" className="font-mono tabular-nums">
            {reading}
          </text>
          <text x={0} y={16} textAnchor="middle" fontSize={8} fontWeight={600} fill="#fbbf24" className="font-mono">
            MODE: {mode}
          </text>
        </g>
      );
    }

    case 'wattmeter': {
      const reading = isSimulating ? (result?.meterReading ?? '0 W') : 'W';
      return (
        <g>
          <line x1={-40} y1={0} x2={-26} y2={0} stroke={stroke} strokeWidth={2} />
          <line x1={26} y1={0} x2={40} y2={0} stroke={stroke} strokeWidth={2} />
          <circle cx={0} cy={0} r={26} fill="#0f1729" stroke="#22d3ee" strokeWidth={2} />
          <text x={0} y={-4} textAnchor="middle" fontSize={10} fontWeight={700} fill="#22d3ee" className="font-mono">W</text>
          <text x={0} y={10} textAnchor="middle" fontSize={8} fill="#34d399" className="font-mono tabular-nums">
            {reading}
          </text>
        </g>
      );
    }

    case 'oscilloscope_probe':
      return (
        <g>
          <line x1={-40} y1={0} x2={-18} y2={0} stroke="#22d3ee" strokeWidth={2} />
          <rect x={-18} y={-16} width={44} height={32} rx={4} fill={fill} stroke="#22d3ee" strokeWidth={1.8} />
          <path d="M -10 2 Q -3 -10 4 2 T 18 2" fill="none" stroke="#22d3ee" strokeWidth={1.8} />
        </g>
      );

    case 'logic_analyzer':
      return (
        <g>
          <rect x={-26} y={-44} width={64} height={88} rx={5} fill="#0d1729" stroke="#a78bfa" strokeWidth={1.8} />
          <line x1={-40} y1={-40} x2={-26} y2={-40} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={-20} x2={-26} y2={-20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={20} x2={-26} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={-40} y1={40} x2={-26} y2={40} stroke={stroke} strokeWidth={2} />
          <text x={6} y={-10} textAnchor="middle" fontSize={9} fontWeight={700} fill="#a78bfa" className="font-mono">LOGIC</text>
          <text x={6} y={4} textAnchor="middle" fontSize={8} fill="#94a3b8" className="font-mono">ANLZ</text>
          <text x={6} y={22} textAnchor="middle" fontSize={10} fontWeight={700} fill="#34d399" className="font-mono tabular-nums">
            {isSimulating ? (result?.operatingState ?? '0000') : '4-CH'}
          </text>
        </g>
      );

    default:
      return null;
  }
};

export const ComponentThumbnail: React.FC<{ type: ComponentType }> = ({ type }) => {
  const isLarge = type === 'arduino' || type === 'seven_seg' || type === 'logic_analyzer';
  const viewBox = isLarge ? '-72 -66 144 132' : '-48 -44 96 88';
  return (
    <svg viewBox={viewBox} className="w-11 h-7 shrink-0 overflow-visible" aria-hidden="true">
      <ComponentSymbol type={type} strokeColor="#94a3b8" />
    </svg>
  );
};

export function getComponentBodyBounds(comp: CircuitComponent): { x: number; y: number; w: number; h: number } {
  if (comp.type === 'arduino') return { x: -50, y: -56, w: 100, h: 112 };
  if (comp.type === 'ground' || comp.type === 'vcc_rail') return { x: -20, y: -16, w: 40, h: 32 };
  if (comp.type === 'logic_analyzer' || comp.type === 'seven_seg') return { x: -30, y: -46, w: 68, h: 96 };
  if (comp.type === 'relay' || comp.type === 'transformer' || comp.type === 'd_flipflop' || comp.type === 'counter_4bit' || comp.type === 'timer_555') {
    return { x: -32, y: -34, w: 64, h: 68 };
  }
  if (comp.type === 'battery' || comp.type === 'dc_source' || comp.type === 'ac_source' || comp.type === 'current_source' || comp.type === 'pulse_source') {
    return { x: -26, y: -32, w: 52, h: 64 };
  }
  if (comp.type === 'opamp' || comp.type === 'comparator' || comp.type === 'instrumentation_amp' || comp.type === 'logic_gate' || comp.type === 'multimeter') {
    return { x: -34, y: -30, w: 68, h: 60 };
  }
  if (comp.type === 'npn' || comp.type === 'pnp' || comp.type === 'mosfet') {
    return { x: -30, y: -30, w: 60, h: 60 };
  }
  return { x: -32, y: -22, w: 64, h: 44 };
}

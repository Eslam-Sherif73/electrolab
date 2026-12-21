import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  COMPONENT_DEFINITIONS,
  GRID_SIZE,
  formatCurrent,
  formatVoltage,
  getComponentTerminals,
  getComponentValueBadge,
  getTerminalWorldPosition,
  isComponentType,
} from '../engine/components';
import {
  buildOrthogonalPath,
  computeFitTransform,
  findNearestTerminal,
  getComponentsInRect,
  getWirePolyline,
  pointsToSvgPath,
  screenToWorld,
  snapPoint,
  wireAlreadyExists,
  zoomAtPoint,
} from '../engine/editor';
import type {
  CircuitComponent,
  CircuitState,
  ComponentType,
  EditorTool,
  Point,
  SimulationResult,
  ViewTransform,
  Wire,
  WireEndpoint,
} from '../engine/types';
import { ComponentSymbol, getComponentBodyBounds } from './ComponentSymbol';

interface CircuitCanvasProps {
  circuit: CircuitState;
  simulation: SimulationResult | null;
  isSimulating: boolean;
  showFlow: boolean;
  showLabels: boolean;
  showNodeVoltages: boolean;
  snapToGrid: boolean;
  tool: EditorTool;
  selectedComponentIds: string[];
  selectedWireId: string | null;
  view: ViewTransform;
  fitNonce: number;
  onViewChange: (view: ViewTransform) => void;
  onSelectComponents: (ids: string[]) => void;
  onSelectWire: (id: string | null) => void;
  onMoveComponents: (positions: Record<string, Point>, commit: boolean) => void;
  onAddWire: (from: WireEndpoint, to: WireEndpoint) => void;
  onDropComponent: (type: ComponentType, worldPos: Point) => void;
  onToggleSwitch: (compId: string) => void;
  onOpenExamples: () => void;
}

type DragMode =
  | { kind: 'none' }
  | { kind: 'pan'; startScreen: Point; startView: ViewTransform }
  | {
      kind: 'move';
      startWorld: Point;
      initialPositions: Record<string, Point>;
      hasMoved: boolean;
      clickedSwitchId?: string;
    }
  | { kind: 'marquee'; startWorld: Point; currentWorld: Point };

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({
  circuit,
  simulation,
  isSimulating,
  showFlow,
  showLabels,
  showNodeVoltages,
  snapToGrid,
  tool,
  selectedComponentIds,
  selectedWireId,
  view,
  fitNonce,
  onViewChange,
  onSelectComponents,
  onSelectWire,
  onMoveComponents,
  onAddWire,
  onDropComponent,
  onToggleSwitch,
  onOpenExamples,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 900, height: 600 });
  const [drag, setDrag] = useState<DragMode>({ kind: 'none' });
  const [wireStart, setWireStart] = useState<WireEndpoint | null>(null);
  const [hoverWorld, setHoverWorld] = useState<Point | null>(null);
  const [snapTarget, setSnapTarget] = useState<{ endpoint: WireEndpoint; point: Point } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedComponentIds), [selectedComponentIds]);

  // Observe container size for responsive fit-to-screen and clean wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSize({ width: rect.width, height: rect.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Trigger fit-to-view whenever fitNonce increments
  useEffect(() => {
    if (size.width < 50 || size.height < 50) return;
    const next = computeFitTransform(circuit.components, size.width, size.height, 96);
    onViewChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitNonce]);

  // Keyboard Space (temporary pan) & Escape (cancel wiring)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        setSpacePressed(true);
      } else if (e.key === 'Escape') {
        setWireStart(null);
        setSnapTarget(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const getRelativeScreen = useCallback((clientX: number, clientY: number): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const screen = getRelativeScreen(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    onViewChange(zoomAtPoint(view, view.scale * factor, screen.x, screen.y));
  };

  const handleBackgroundMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button === 1 || tool === 'pan' || spacePressed) {
      e.preventDefault();
      setDrag({
        kind: 'pan',
        startScreen: { x: e.clientX, y: e.clientY },
        startView: view,
      });
      return;
    }

    if (e.button !== 0) return;

    // Cancel wire drawing if clicking empty space
    if (wireStart) {
      setWireStart(null);
      setSnapTarget(null);
      return;
    }

    const screen = getRelativeScreen(e.clientX, e.clientY);
    const world = screenToWorld(screen.x, screen.y, view);

    // Check if clicking near a terminal to start wiring even in Select mode
    if (tool === 'wire') {
      const hit = findNearestTerminal(world, circuit.components, 28);
      if (hit) {
        setWireStart(hit.endpoint);
      }
      return;
    }

    // Marquee selection
    if (!e.shiftKey) {
      onSelectComponents([]);
      onSelectWire(null);
    }
    setDrag({ kind: 'marquee', startWorld: world, currentWorld: world });
  };

  const handleTerminalMouseDown = (
    e: React.MouseEvent,
    comp: CircuitComponent,
    terminalId: string
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const ep: WireEndpoint = { componentId: comp.id, terminalId };

    if (!wireStart) {
      setWireStart(ep);
      onSelectWire(null);
    } else if (wireStart.componentId === ep.componentId && wireStart.terminalId === ep.terminalId) {
      setWireStart(null);
      setSnapTarget(null);
    } else {
      if (!wireAlreadyExists(circuit.wires, wireStart, ep)) {
        onAddWire(wireStart, ep);
      }
      setWireStart(null);
      setSnapTarget(null);
    }
  };

  const handleComponentMouseDown = (e: React.MouseEvent, comp: CircuitComponent) => {
    e.stopPropagation();
    if (e.button === 1 || tool === 'pan' || spacePressed) {
      setDrag({
        kind: 'pan',
        startScreen: { x: e.clientX, y: e.clientY },
        startView: view,
      });
      return;
    }
    if (e.button !== 0) return;

    // If in wire mode, snap to nearest terminal on this component
    if (tool === 'wire') {
      const screen = getRelativeScreen(e.clientX, e.clientY);
      const world = screenToWorld(screen.x, screen.y, view);
      const hit = findNearestTerminal(world, [comp], 48, wireStart);
      if (hit) {
        if (!wireStart) {
          setWireStart(hit.endpoint);
        } else {
          if (!wireAlreadyExists(circuit.wires, wireStart, hit.endpoint)) {
            onAddWire(wireStart, hit.endpoint);
          }
          setWireStart(null);
          setSnapTarget(null);
        }
      }
      return;
    }

    onSelectWire(null);
    let nextSelected: string[];
    if (e.shiftKey) {
      nextSelected = selectedSet.has(comp.id)
        ? selectedComponentIds.filter((id) => id !== comp.id)
        : [...selectedComponentIds, comp.id];
      onSelectComponents(nextSelected);
    } else if (!selectedSet.has(comp.id)) {
      nextSelected = [comp.id];
      onSelectComponents(nextSelected);
    } else {
      nextSelected = selectedComponentIds;
    }

    const screen = getRelativeScreen(e.clientX, e.clientY);
    const world = screenToWorld(screen.x, screen.y, view);
    const initialPositions: Record<string, Point> = {};
    for (const id of nextSelected) {
      const target = circuit.components.find((c) => c.id === id);
      if (target) initialPositions[id] = { x: target.x, y: target.y };
    }
    if (!initialPositions[comp.id]) {
      initialPositions[comp.id] = { x: comp.x, y: comp.y };
    }
    setDrag({
      kind: 'move',
      startWorld: world,
      initialPositions,
      hasMoved: false,
      clickedSwitchId:
        comp.type === 'switch' || comp.type === 'push_button' || comp.type === 'spdt_switch'
          ? comp.id
          : undefined,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const screen = getRelativeScreen(e.clientX, e.clientY);
    const world = screenToWorld(screen.x, screen.y, view);
    setHoverWorld(world);

    // Update terminal snapping indicator when wiring
    if (wireStart || tool === 'wire') {
      const hit = findNearestTerminal(world, circuit.components, 28, wireStart);
      setSnapTarget(hit ? { endpoint: hit.endpoint, point: hit.point } : null);
    } else if (snapTarget) {
      setSnapTarget(null);
    }

    if (drag.kind === 'pan') {
      const dx = e.clientX - drag.startScreen.x;
      const dy = e.clientY - drag.startScreen.y;
      onViewChange({
        ...drag.startView,
        x: drag.startView.x + dx,
        y: drag.startView.y + dy,
      });
    } else if (drag.kind === 'move') {
      const dx = world.x - drag.startWorld.x;
      const dy = world.y - drag.startWorld.y;
      if (Math.hypot(dx, dy) > 4) {
        const nextPositions: Record<string, Point> = {};
        for (const [id, init] of Object.entries(drag.initialPositions)) {
          nextPositions[id] = snapPoint({ x: init.x + dx, y: init.y + dy }, snapToGrid);
        }
        setDrag({ ...drag, hasMoved: true });
        onMoveComponents(nextPositions, false);
      }
    } else if (drag.kind === 'marquee') {
      setDrag({ ...drag, currentWorld: world });
    }
  };

  const handleMouseUp = () => {
    if (drag.kind === 'move') {
      if (drag.hasMoved) {
        const currentPos: Record<string, Point> = {};
        for (const id of Object.keys(drag.initialPositions)) {
          const c = circuit.components.find((item) => item.id === id);
          if (c) currentPos[id] = { x: c.x, y: c.y };
        }
        onMoveComponents(currentPos, true);
      } else if (drag.clickedSwitchId) {
        onToggleSwitch(drag.clickedSwitchId);
      }
    } else if (drag.kind === 'marquee') {
      const rect = {
        x1: drag.startWorld.x,
        y1: drag.startWorld.y,
        x2: drag.currentWorld.x,
        y2: drag.currentWorld.y,
      };
      if (Math.hypot(rect.x2 - rect.x1, rect.y2 - rect.y1) > 8) {
        const hits = getComponentsInRect(circuit.components, rect);
        onSelectComponents(hits);
      }
    }
    setDrag({ kind: 'none' });
  };

  // Drag-and-drop from left library
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    const isComponentDrag = Array.from(e.dataTransfer.types).includes(
      'application/x-electrolab-component'
    );
    if (!isComponentDrag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = (
      e.dataTransfer.getData('application/x-electrolab-component') ||
      e.dataTransfer.getData('text/plain')
    ).trim();
    if (!isComponentType(raw)) return;
    const screen = getRelativeScreen(e.clientX, e.clientY);
    const world = snapPoint(screenToWorld(screen.x, screen.y, view), snapToGrid);
    onDropComponent(raw, world);
  };

  // Build preview wire path if currently wiring
  const previewWirePath = useMemo(() => {
    if (!wireStart || !hoverWorld) return null;
    const startComp = circuit.components.find((c) => c.id === wireStart.componentId);
    if (!startComp) return null;
    const startPt = getTerminalWorldPosition(startComp, wireStart.terminalId);
    const endPt = snapTarget ? snapTarget.point : hoverWorld;
    return pointsToSvgPath(buildOrthogonalPath(startPt, endPt));
  }, [wireStart, hoverWorld, snapTarget, circuit.components]);

  // Unique error/warning component IDs
  const errorCompIds = useMemo(() => {
    const s = new Set<string>();
    if (!simulation) return s;
    for (const d of simulation.diagnostics) {
      if (d.severity === 'error' || d.code === 'OVERCURRENT') {
        for (const id of d.componentIds ?? []) s.add(id);
      }
    }
    return s;
  }, [simulation]);

  // Deduplicated node voltage markers
  const nodeBadges = useMemo(() => {
    if (!isSimulating || !showNodeVoltages || !simulation || !simulation.ok) return [];
    const items: Array<{ nodeId: number; point: Point; voltage: number }> = [];
    for (const [nodeIdStr, anchor] of Object.entries(simulation.nodeAnchors)) {
      const nodeId = Number(nodeIdStr);
      if (nodeId === 0) continue; // skip GND 0V badge clutter
      const voltage = simulation.nodeVoltages[nodeId] ?? 0;
      if (Math.abs(voltage) < 0.005) continue;
      items.push({ nodeId, point: anchor, voltage });
    }
    return items;
  }, [isSimulating, showNodeVoltages, simulation]);

  const cursorClass =
    drag.kind === 'pan'
      ? 'cursor-grabbing'
      : tool === 'pan' || spacePressed
      ? 'cursor-grab'
      : tool === 'wire' || wireStart
      ? 'cursor-crosshair'
      : 'cursor-default';

  const minorGrid = GRID_SIZE;
  const majorGrid = GRID_SIZE * 5;

  return (
    <div
      ref={containerRef}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      data-testid="circuit-canvas-container"
      className={`relative flex-1 w-full h-full overflow-hidden bg-[#080d18] select-none ${cursorClass}`}
    >
      <svg
        data-testid="circuit-svg"
        className="w-full h-full block"
        onWheel={handleWheel}
        onMouseDown={handleBackgroundMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          setHoverWorld(null);
          if (drag.kind !== 'none') handleMouseUp();
        }}
      >
        <defs>
          <pattern
            id="minorGrid"
            width={minorGrid}
            height={minorGrid}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${view.x % (minorGrid * view.scale)} ${view.y % (minorGrid * view.scale)}) scale(${view.scale})`}
          >
            <circle cx={0.75} cy={0.75} r={0.85} fill="#1b2b48" />
          </pattern>
          <pattern
            id="majorGrid"
            width={majorGrid}
            height={majorGrid}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${view.x % (majorGrid * view.scale)} ${view.y % (majorGrid * view.scale)}) scale(${view.scale})`}
          >
            <path
              d={`M ${majorGrid} 0 L 0 0 0 ${majorGrid}`}
              fill="none"
              stroke="#122038"
              strokeWidth={1 / Math.max(0.5, view.scale)}
            />
          </pattern>
        </defs>

        {/* Infinite blueprint grid */}
        <rect width="100%" height="100%" fill="#080d18" />
        <rect width="100%" height="100%" fill="url(#majorGrid)" />
        <rect width="100%" height="100%" fill="url(#minorGrid)" />

        {/* World transform group */}
        <g data-export-world="true" transform={`translate(${view.x}, ${view.y}) scale(${view.scale})`}>
          {/* 1. Electrical Wires */}
          <g>
            {circuit.wires.map((wire: Wire) => {
              const pts = getWirePolyline(wire, circuit.components);
              if (pts.length < 2) return null;
              const d = pointsToSvgPath(pts);
              const isSel = selectedWireId === wire.id;
              const wRes = simulation?.wires[wire.id];
              const isShort = Boolean(isSimulating && wRes?.isShorted);
              const absI = Math.abs(wRes?.current ?? 0);
              const hasCurrent = isSimulating && absI > 1e-5;
              const isEnergized = isSimulating && Boolean(wRes?.isEnergized);
              const voltage = wRes?.voltage ?? 0;

              let baseColor = '#4a6285';
              if (isSel) baseColor = '#22d3ee';
              else if (isShort) baseColor = '#fb7185';
              else if (isEnergized) {
                baseColor = voltage > 0.1 ? '#22d3ee' : voltage < -0.1 ? '#a78bfa' : '#34d399';
              }

              // Animation duration scales inversely with log of current magnitude (faster = higher current)
              const animDuration = hasCurrent
                ? `${Math.max(0.28, Math.min(2.2, 0.7 / Math.pow(absI * 50, 0.35))).toFixed(2)}s`
                : '0s';
              const animName =
                (wRes?.current ?? 0) >= 0 ? 'electroFlowForward' : 'electroFlowReverse';

              return (
                <g key={wire.id}>
                  {/* Invisible wider hit target */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      onSelectComponents([]);
                      onSelectWire(wire.id);
                    }}
                  />
                  {/* Subtle energized glow */}
                  {(isEnergized || isShort || isSel) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isShort ? '#fb7185' : isSel ? '#22d3ee' : baseColor}
                      strokeWidth={isShort ? 7 : 5}
                      strokeOpacity={isShort ? 0.32 : isSel ? 0.28 : 0.16}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                  )}
                  {/* Crisp conductor line */}
                  <path
                    d={d}
                    fill="none"
                    stroke={baseColor}
                    strokeWidth={isSel ? 2.8 : 2.1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  />
                  {/* Real current-flow animated dashes */}
                  {showFlow && hasCurrent && !isShort && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#6ee7b7"
                      strokeWidth={2.8}
                      strokeDasharray="4 20"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none current-flow-anim"
                      style={{
                        animation: `${animName} ${animDuration} linear infinite`,
                      }}
                    />
                  )}
                </g>
              );
            })}
          </g>

          {/* Wire preview while drawing */}
          {previewWirePath && (
            <path
              d={previewWirePath}
              fill="none"
              stroke="#22d3ee"
              strokeWidth={2}
              strokeDasharray="6 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none"
            />
          )}

          {/* 2. Circuit Components */}
          <g>
            {circuit.components.map((comp) => {
              const isSelected = selectedSet.has(comp.id);
              const isErr = isSimulating && errorCompIds.has(comp.id);
              const compRes = simulation?.components[comp.id];
              const body = getComponentBodyBounds(comp);
              const terminals = getComponentTerminals(comp);
              const valBadge = getComponentValueBadge(comp);
              const isPlanned = COMPONENT_DEFINITIONS[comp.type].support === 'planned';
              const isInteractiveSwitch =
                comp.type === 'switch' || comp.type === 'push_button' || comp.type === 'spdt_switch';
              const showLiveI =
                isSimulating &&
                !isPlanned &&
                compRes &&
                comp.type !== 'ground' &&
                comp.type !== 'arduino' &&
                comp.type !== 'logic_probe' &&
                comp.type !== 'oscilloscope_probe' &&
                comp.type !== 'logic_analyzer' &&
                comp.type !== 'multimeter' &&
                comp.type !== 'wattmeter' &&
                Math.abs(compRes.current) > 1e-6 &&
                Number.isFinite(compRes.current);

              // Position label cleanly outside the component body and away from wire leads
              const isVerticalSource =
                (comp.type === 'battery' ||
                  comp.type === 'dc_source' ||
                  comp.type === 'ac_source' ||
                  comp.type === 'current_source' ||
                  comp.type === 'pulse_source') &&
                comp.rotation % 180 === 0;
              const isVerticalTwoPin =
                comp.rotation % 180 === 90 &&
                comp.type !== 'ground' &&
                comp.type !== 'arduino' &&
                comp.type !== 'vcc_rail';

              let labelOffsetX = 0;
              let labelOffsetY = -36;
              let textAnchor: 'start' | 'middle' | 'end' = 'middle';

              if (comp.type === 'arduino') {
                labelOffsetX = 0;
                labelOffsetY = -72;
                textAnchor = 'middle';
              } else if (comp.type === 'ground') {
                labelOffsetX = 0;
                labelOffsetY = 30;
                textAnchor = 'middle';
              } else if (comp.type === 'vcc_rail') {
                labelOffsetX = 0;
                labelOffsetY = -30;
                textAnchor = 'middle';
              } else if (comp.type === 'seven_seg' || comp.type === 'logic_analyzer' || comp.type === 'counter_4bit') {
                labelOffsetX = 0;
                labelOffsetY = -58;
                textAnchor = 'middle';
              } else if (
                comp.type === 'relay' ||
                comp.type === 'transformer' ||
                comp.type === 'd_flipflop' ||
                comp.type === 'timer_555' ||
                comp.type === 'lcd_16x2' ||
                comp.type === 'servo_motor' ||
                (comp.type === 'buzzer' && !isVerticalTwoPin)
              ) {
                labelOffsetX = 0;
                labelOffsetY = comp.type === 'buzzer' ? -52 : -48;
                textAnchor = 'middle';
              } else if (comp.type === 'multimeter' || comp.type === 'wattmeter') {
                labelOffsetX = isVerticalTwoPin ? 44 : 0;
                labelOffsetY = isVerticalTwoPin ? -4 : -42;
                textAnchor = isVerticalTwoPin ? 'start' : 'middle';
              } else if (isVerticalSource) {
                labelOffsetX = -34;
                labelOffsetY = -4;
                textAnchor = 'end';
              } else if (isVerticalTwoPin) {
                labelOffsetX = 32;
                labelOffsetY = -4;
                textAnchor = 'start';
              } else if (
                comp.type === 'opamp' ||
                comp.type === 'comparator' ||
                comp.type === 'instrumentation_amp' ||
                comp.type === 'logic_gate'
              ) {
                labelOffsetX = 0;
                labelOffsetY = -42;
                textAnchor = 'middle';
              } else {
                // Horizontal 2-pin part (resistor, switch, cap, inductor, diode, led, lamp, fuse, etc.)
                labelOffsetX = 0;
                labelOffsetY = -40;
                textAnchor = 'middle';
              }

              return (
                <g
                  key={comp.id}
                  data-component-id={comp.id}
                  transform={`translate(${comp.x}, ${comp.y})`}
                  onMouseDown={(e) => handleComponentMouseDown(e, comp)}
                  className={isInteractiveSwitch ? 'cursor-pointer' : 'cursor-move'}
                >
                  {/* Rotated schematic symbol */}
                  <g transform={`rotate(${comp.rotation})`}>
                    {/* Transparent body hit area for easy dragging */}
                    <rect
                      x={body.x}
                      y={body.y}
                      width={body.w}
                      height={body.h}
                      rx={6}
                      fill="transparent"
                    />
                    {/* Selection or Error bounding frame */}
                    {(isSelected || isErr) && (
                      <rect
                        x={body.x - 4}
                        y={body.y - 4}
                        width={body.w + 8}
                        height={body.h + 8}
                        rx={6}
                        fill={isErr ? 'rgba(251,113,133,0.08)' : 'rgba(34,211,238,0.07)'}
                        stroke={isErr ? '#fb7185' : '#22d3ee'}
                        strokeWidth={1.25}
                        strokeDasharray={isErr ? 'none' : '4 3'}
                        className="pointer-events-none"
                      />
                    )}
                    <ComponentSymbol
                      type={comp.type}
                      props={comp.props}
                      result={compRes}
                      isSimulating={isSimulating}
                      strokeColor={isSelected ? '#e0f2fe' : '#cbd5e1'}
                    />
                  </g>

                  {/* Component reference designator, value & live current (unrotated for readability) */}
                  {showLabels && (
                    <g transform={`translate(${labelOffsetX}, ${labelOffsetY})`} className="pointer-events-none">
                      <text
                        x={0}
                        y={0}
                        textAnchor={textAnchor}
                        fontSize={10.5}
                        fontWeight={600}
                        fill={isSelected ? '#67e8f9' : '#cbd5e1'}
                        className="font-mono"
                      >
                        {comp.label}
                        {valBadge ? ` · ${valBadge}` : ''}
                      </text>
                      {showLiveI && compRes && (
                        <text
                          x={0}
                          y={13}
                          textAnchor={textAnchor}
                          fontSize={10}
                          fontWeight={500}
                          fill="#34d399"
                          className="font-mono tabular-nums"
                        >
                          {formatCurrent(Math.abs(compRes.current))}
                        </text>
                      )}
                    </g>
                  )}

                  {/* Interactive terminal connection pins */}
                  {terminals.map((term) => {
                    const pos = getTerminalWorldPosition(comp, term.id);
                    const lx = pos.x - comp.x;
                    const ly = pos.y - comp.y;
                    const isStart =
                      wireStart?.componentId === comp.id && wireStart?.terminalId === term.id;
                    const isSnapped =
                      snapTarget?.endpoint.componentId === comp.id &&
                      snapTarget?.endpoint.terminalId === term.id;
                    const wired = circuit.wires.some(
                      (w) =>
                        (w.from.componentId === comp.id && w.from.terminalId === term.id) ||
                        (w.to.componentId === comp.id && w.to.terminalId === term.id)
                    );

                    return (
                      <g key={term.id} transform={`translate(${lx}, ${ly})`}>
                        {/* Large snap target */}
                        <circle
                          r={11}
                          fill="transparent"
                          className="cursor-crosshair"
                          onMouseDown={(e) => handleTerminalMouseDown(e, comp, term.id)}
                        />
                        {(isStart || isSnapped) && (
                          <circle
                            r={9}
                            fill={isStart ? 'rgba(34,211,238,0.22)' : 'rgba(52,211,153,0.25)'}
                            stroke={isStart ? '#22d3ee' : '#34d399'}
                            strokeWidth={1.5}
                            className="pointer-events-none"
                          />
                        )}
                        <circle
                          r={isStart || isSnapped ? 4.2 : wired ? 3.2 : 3.6}
                          fill={
                            isStart
                              ? '#22d3ee'
                              : isSnapped
                              ? '#34d399'
                              : wired
                              ? '#94a3b8'
                              : '#080d18'
                          }
                          stroke={isStart ? '#ecfeff' : isSnapped ? '#6ee7b7' : '#64748b'}
                          strokeWidth={1.5}
                          className="pointer-events-none"
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>

          {/* 3. Node Voltage Readouts (unboxed monospace text with subtle backing) */}
          {nodeBadges.map((nb) => {
            const label = formatVoltage(nb.voltage);
            const w = Math.max(44, label.length * 6.8 + 8);
            const isVccPin = circuit.components.some(
              (c) =>
                c.type === 'vcc_rail' &&
                Math.abs(c.x - nb.point.x) < 4 &&
                Math.abs(c.y + 20 - nb.point.y) < 4
            );
            if (isVccPin) return null;
            const isTopPin = circuit.components.some(
              (c) =>
                (c.type === 'battery' ||
                  c.type === 'dc_source' ||
                  c.type === 'ac_source' ||
                  c.type === 'current_source' ||
                  c.type === 'pulse_source') &&
                Math.abs(c.x - nb.point.x) < 4 &&
                Math.abs(c.y - 40 - nb.point.y) < 4
            );
            const offsetY = isTopPin ? -18 : 20;
            return (
              <g
                key={nb.nodeId}
                transform={`translate(${nb.point.x}, ${nb.point.y + offsetY})`}
                className="pointer-events-none"
              >
                <rect
                  x={-w / 2}
                  y={-9}
                  width={w}
                  height={16}
                  rx={3}
                  fill="#0b1526"
                  fillOpacity={0.9}
                  stroke="#1f3a5f"
                  strokeWidth={0.8}
                />
                <text
                  x={0}
                  y={2.5}
                  textAnchor="middle"
                  fontSize={9.5}
                  fontWeight={600}
                  fill={nb.voltage > 0 ? '#22d3ee' : '#a78bfa'}
                  className="font-mono tabular-nums"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* 4. Marquee Selection Rectangle */}
          {drag.kind === 'marquee' && (
            <rect
              x={Math.min(drag.startWorld.x, drag.currentWorld.x)}
              y={Math.min(drag.startWorld.y, drag.currentWorld.y)}
              width={Math.abs(drag.currentWorld.x - drag.startWorld.x)}
              height={Math.abs(drag.currentWorld.y - drag.startWorld.y)}
              fill="rgba(34,211,238,0.08)"
              stroke="#22d3ee"
              strokeWidth={1 / Math.max(0.5, view.scale)}
              strokeDasharray="4 3"
              className="pointer-events-none"
            />
          )}
        </g>
      </svg>

      {/* Wiring instruction hint when actively drawing */}
      {wireStart && (
        <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-md bg-[#0f1b30]/95 border border-cyan-500/40 text-xs text-cyan-200">
          Click another terminal to complete wire · Press Esc to cancel
        </div>
      )}

      {/* Empty workspace state */}
      {circuit.components.length === 0 && (
        <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <div className="max-w-sm rounded-lg border border-[#1c2b47] bg-[#0c1322]/95 px-6 py-6">
            <h2 className="text-base font-semibold text-slate-100 mb-1.5">
              Start building your circuit
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              Drag or click components from the left library, wire their terminals together, and press Run to compute live voltages and currents.
            </p>
            <button
              type="button"
              onClick={onOpenExamples}
              className="px-4 py-2 rounded-md bg-cyan-500/15 border border-cyan-400/50 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 transition-colors"
            >
              Browse Example Circuits
            </button>
          </div>
        </div>
      )}

      {/* Subtle zoom readout bottom-right inside canvas */}
      <div className="pointer-events-none absolute bottom-2.5 right-3 flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
        <span>{Math.round(view.scale * 100)}%</span>
        {hoverWorld && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {Math.round(hoverWorld.x)}, {Math.round(hoverWorld.y)}
            </span>
          </>
        )}
      </div>
    </div>
  );
};

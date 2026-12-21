import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  FolderOpen,
  Grid,
  Hand,
  ImageUp,
  Maximize2,
  MousePointer2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Sliders,
  Spline,
  StepForward,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CircuitCanvas } from './components/CircuitCanvas';
import { ComponentLibrary } from './components/ComponentLibrary';
import { ElectroAiDrawer } from './components/ElectroAiDrawer';
import { ImportCircuitImageModal } from './components/ImportCircuitImageModal';
import { OscilloscopePanel } from './components/OscilloscopePanel';
import { ProjectsModal } from './components/ProjectsModal';
import { PropertiesPanel } from './components/PropertiesPanel';
import { SavedProjectsDropdown } from './components/SavedProjectsDropdown';
import { SaveMenu } from './components/SaveMenu';
import {
  applyApprovedAction,
  applyCircuitBlueprint,
  buildCircuitSnapshot,
  createEmptyThread,
  loadAiSettings,
  loadAiThreads,
  saveAiSettings,
  saveAiThreads,
  type AiCircuitBlueprint,
  type AiMessage,
  type AiMode,
  type AiProposedAction,
  type AiSettings,
  type AiThread,
} from './engine/ai-bridge';
import { buzzerAudio, loadSoundEnabled, saveSoundEnabled } from './engine/buzzer-audio';
import { createEmptyMemory } from './engine/circuit-engine';
import {
  createComponentInstance,
  getNextComponentLabel,
  isComponentType,
} from './engine/components';
import { downloadCircuitAsPng } from './engine/export-png';
import {
  clampZoom,
  createHistory,
  pushHistory,
  redoHistory,
  removeComponentsFromCircuit,
  rotateCW,
  screenToWorld,
  snapPoint,
  undoHistory,
} from './engine/editor';
import {
  recordWaveformSample,
  runDcOperatingPoint,
  stepTransientSimulation,
} from './engine/simulator';
import {
  EXAMPLE_PROJECTS,
  exportProjectJson,
  loadSavedProjects,
  parseImportedProjectJson,
  persistSavedProjects,
  upsertSavedProject,
} from './engine/storage';
import type {
  CircuitState,
  ComponentType,
  EditorTool,
  Point,
  SavedProject,
  SimulationResult,
  TransientMemory,
  ViewTransform,
  WaveformSample,
  WireEndpoint,
} from './engine/types';

export default function App() {
  const initialProject = EXAMPLE_PROJECTS[0];

  // Saved projects (LocalStorage)
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() =>
    loadSavedProjects()
  );
  const [projectId, setProjectId] = useState<string>(initialProject.id);
  const [projectName, setProjectName] = useState<string>(initialProject.name);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [importPngOpen, setImportPngOpen] = useState(false);

  // Undo/redo circuit state
  const [history, setHistory] = useState(() =>
    createHistory<CircuitState>(structuredClone(initialProject.circuit))
  );
  const circuit = history.present;
  const dragBaseRef = useRef<CircuitState | null>(null);

  // Editor state
  const [tool, setTool] = useState<EditorTool>('select');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [view, setView] = useState<ViewTransform>({ x: 400, y: 280, scale: 1 });
  const [fitNonce, setFitNonce] = useState(1);

  // Simulation state (start running on the default demo circuit!)
  const [isRunning, setIsRunning] = useState(true);
  const [simMode, setSimMode] = useState<'dc' | 'transient'>('dc');
  const [simSpeed, setSimSpeed] = useState(1);
  const [showFlow, setShowFlow] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showNodeVoltages, setShowNodeVoltages] = useState(true);
  const [showScope, setShowScope] = useState(false);
  const [scopeDefaultTab, setScopeDefaultTab] = useState<'scope' | 'logic'>('scope');
  const [scopeNonce, setScopeNonce] = useState(0);
  const [simTime, setSimTime] = useState(0);
  const [waveforms, setWaveforms] = useState<WaveformSample[]>([]);
  const memRef = useRef<TransientMemory>(createEmptyMemory());
  const simTimeRef = useRef(0);
  const [simulation, setSimulation] = useState<SimulationResult>(() =>
    runDcOperatingPoint(initialProject.circuit)
  );

  // Responsive drawers
  const [mobileLibOpen, setMobileLibOpen] = useState(false);
  const [mobilePropsOpen, setMobilePropsOpen] = useState(false);

  // ELECTRO AI assistant state (localStorage persisted threads & settings)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiThreads, setAiThreads] = useState<AiThread[]>(() => {
    const loaded = loadAiThreads();
    return loaded.length > 0 ? loaded : [createEmptyThread('tutor')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const loaded = loadAiThreads();
    return loaded.length > 0 ? loaded[0].id : '';
  });
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => loadAiSettings());
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRemaining, setAiRemaining] = useState<number | null>(null);
  const [aiServerConfigured, setAiServerConfigured] = useState<boolean | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());

  const activeThread = useMemo(
    () => aiThreads.find((t) => t.id === activeThreadId) ?? aiThreads[0],
    [aiThreads, activeThreadId]
  );

  // Ensure activeThreadId always points to an existing thread
  useEffect(() => {
    if (activeThread && activeThread.id !== activeThreadId) {
      setActiveThreadId(activeThread.id);
    }
  }, [activeThread, activeThreadId]);

  // Persist AI threads and settings in LocalStorage
  useEffect(() => {
    saveAiThreads(aiThreads);
  }, [aiThreads]);

  useEffect(() => {
    saveAiSettings(aiSettings);
  }, [aiSettings]);

  // Check whether the server-side Gemini proxy has GEMINI_API_KEY configured
  useEffect(() => {
    let cancelled = false;
    fetch('/api/ai/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setAiServerConfigured(data.configured);
        }
      })
      .catch(() => {
        if (!cancelled) setAiServerConfigured(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Subtle toast notification
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Recompute DC operating point whenever circuit changes in DC mode
  useEffect(() => {
    if (simMode === 'dc') {
      const res = runDcOperatingPoint(circuit);
      setSimulation(res);
    }
  }, [circuit, simMode]);

  // Transient real-time loop using Backward Euler sub-stepping (~20 Hz UI commit)
  useEffect(() => {
    if (!isRunning || simMode !== 'transient') return;
    let rafId = 0;
    let lastTs = performance.now();
    let accumUi = 0;

    const tick = (now: number) => {
      const elapsedSec = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      accumUi += elapsedSec;

      if (accumUi >= 0.05) {
        const totalDt = accumUi * simSpeed;
        accumUi = 0;
        const subSteps = Math.max(1, Math.min(8, Math.ceil(totalDt / 0.015)));
        const subDt = totalDt / subSteps;
        let nextRes: SimulationResult | null = null;
        for (let s = 0; s < subSteps; s++) {
          nextRes = stepTransientSimulation(
            circuit,
            simTimeRef.current,
            subDt,
            memRef.current
          );
          memRef.current = nextRes.memory;
          simTimeRef.current = nextRes.time;
        }
        if (nextRes) {
          setSimTime(nextRes.time);
          setSimulation(nextRes);
          setWaveforms((prev) => recordWaveformSample(prev, nextRes!));
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isRunning, simMode, simSpeed, circuit]);

  // Persist sound preference
  useEffect(() => {
    saveSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  // Unlock Web Audio on first user interaction so buzzer audio plays immediately when energized
  useEffect(() => {
    const unlockAudio = () => {
      buzzerAudio.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      buzzerAudio.dispose();
    };
  }, []);

  // Compute live piezo buzzer audio state from the real simulation engine
  const buzzerDrive = useMemo(() => {
    let bestActive = false;
    let bestFreq = 2400;
    let bestIntensity = 0;

    if (isRunning) {
      for (const comp of circuit.components) {
        if (comp.type !== 'buzzer') continue;
        const compRes = simulation.components[comp.id];
        if (!compRes?.buzzerActive) continue;
        const thA = Math.max(0.5e-3, (Number(comp.props.minCurrentMa) || 2) * 1e-3);
        const currentA = Math.abs(compRes.current ?? 0);
        const ratio = Math.min(1, currentA / (thA * 10));
        const intensity = Math.max(0.28, ratio);
        if (!bestActive || intensity > bestIntensity) {
          bestActive = true;
          bestIntensity = intensity;
          bestFreq = Number(comp.props.frequency) || 2400;
        }
      }
    }
    return { active: bestActive, frequencyHz: bestFreq, intensity: bestIntensity };
  }, [circuit.components, isRunning, simulation.components]);

  useEffect(() => {
    if (soundEnabled && buzzerDrive.active) {
      buzzerAudio.update(buzzerDrive);
    } else {
      buzzerAudio.silence();
    }
  }, [soundEnabled, buzzerDrive]);

  // Commit helper for undo/redo
  const commitCircuit = useCallback((next: CircuitState) => {
    setHistory((h) => pushHistory(h, next));
  }, []);

  const handleResetTransient = useCallback(() => {
    memRef.current = createEmptyMemory();
    simTimeRef.current = 0;
    setSimTime(0);
    setWaveforms([]);
    const res =
      simMode === 'dc'
        ? runDcOperatingPoint(circuit)
        : stepTransientSimulation(circuit, 0, 0.001, createEmptyMemory());
    setSimulation(res);
    if (simMode === 'transient') {
      setWaveforms(recordWaveformSample([], res));
    }
  }, [circuit, simMode]);

  const handleStepOnce = useCallback(() => {
    setIsRunning(false);
    const dt = 0.02 * simSpeed;
    const nextRes = stepTransientSimulation(circuit, simTimeRef.current, dt, memRef.current);
    memRef.current = nextRes.memory;
    simTimeRef.current = nextRes.time;
    setSimMode('transient');
    setShowScope(true);
    setSimTime(nextRes.time);
    setSimulation(nextRes);
    setWaveforms((prev) => recordWaveformSample(prev, nextRes));
  }, [circuit, simSpeed]);

  const handleModeSwitch = useCallback(
    (nextMode: 'dc' | 'transient') => {
      setSimMode(nextMode);
      memRef.current = createEmptyMemory();
      simTimeRef.current = 0;
      setSimTime(0);
      setWaveforms([]);
      if (nextMode === 'dc') {
        setSimulation(runDcOperatingPoint(circuit));
      } else {
        setShowScope(true);
        const res = stepTransientSimulation(circuit, 0, 0.005, createEmptyMemory());
        memRef.current = res.memory;
        simTimeRef.current = res.time;
        setSimTime(res.time);
        setSimulation(res);
        setWaveforms(recordWaveformSample([], res));
      }
    },
    [circuit]
  );

  // Add component from library click (places near canvas center)
  const handleAddComponent = useCallback(
    (type: ComponentType, atWorld?: Point) => {
      if (!isComponentType(type)) return;
      const target = atWorld
        ? snapPoint(atWorld, snapToGrid)
        : snapPoint(
            screenToWorld(
              window.innerWidth > 1024 ? (window.innerWidth - 512) / 2 : window.innerWidth / 2,
              window.innerHeight / 2 - 40,
              view
            ),
            snapToGrid
          );
      // Slight offset if stacking at same center spot
      const offset = circuit.components.some(
        (c) => Math.abs(c.x - target.x) < 18 && Math.abs(c.y - target.y) < 18
      )
        ? 40
        : 0;
      const comp = createComponentInstance(
        type,
        target.x + offset,
        target.y + offset,
        circuit.components
      );
      commitCircuit({
        ...circuit,
        components: [...circuit.components, comp],
      });
      setSelectedIds([comp.id]);
      setSelectedWireId(null);
      setTool('select');
      setMobileLibOpen(false);
    },
    [circuit, commitCircuit, snapToGrid, view]
  );

  // Move one or more components smoothly while dragging
  const handleMoveComponents = useCallback(
    (positions: Record<string, Point>, commit: boolean) => {
      setHistory((prev) => {
        if (!dragBaseRef.current && !commit) {
          dragBaseRef.current = prev.present;
        }
        const updated: CircuitState = {
          ...prev.present,
          components: prev.present.components.map((c) =>
            positions[c.id] ? { ...c, x: positions[c.id].x, y: positions[c.id].y } : c
          ),
        };
        if (commit) {
          const base = dragBaseRef.current ?? prev.present;
          dragBaseRef.current = null;
          return {
            past: [...prev.past, base].slice(-60),
            present: updated,
            future: [],
          };
        }
        return { ...prev, present: updated };
      });
    },
    []
  );

  const handleAddWire = useCallback(
    (from: WireEndpoint, to: WireEndpoint) => {
      const id = `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      commitCircuit({
        ...circuit,
        wires: [...circuit.wires, { id, from, to }],
      });
    },
    [circuit, commitCircuit]
  );

  const handleToggleSwitch = useCallback(
    (compId: string) => {
      commitCircuit({
        ...circuit,
        components: circuit.components.map((c) => {
          if (c.id !== compId) return c;
          if (c.type === 'spdt_switch') {
            return { ...c, props: { ...c.props, position: c.props.position === 'b' ? 'a' : 'b' } };
          }
          return { ...c, props: { ...c.props, closed: !c.props.closed } };
        }),
      });
    },
    [circuit, commitCircuit]
  );

  const handleUpdateProp = useCallback(
    (id: string, key: string, value: string | number | boolean) => {
      setHistory((h) => ({
        ...h,
        present: {
          ...h.present,
          components: h.present.components.map((c) =>
            c.id === id ? { ...c, props: { ...c.props, [key]: value } } : c
          ),
        },
      }));
    },
    []
  );

  const handleUpdateLabel = useCallback((id: string, label: string) => {
    setHistory((h) => ({
      ...h,
      present: {
        ...h.present,
        components: h.present.components.map((c) => (c.id === id ? { ...c, label } : c)),
      },
    }));
  }, []);

  const handleRotateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const set = new Set(selectedIds);
    commitCircuit({
      ...circuit,
      components: circuit.components.map((c) =>
        set.has(c.id) ? { ...c, rotation: rotateCW(c.rotation) } : c
      ),
    });
  }, [circuit, commitCircuit, selectedIds]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const nextComps = [...circuit.components];
    const newIds: string[] = [];
    for (const id of selectedIds) {
      const src = circuit.components.find((c) => c.id === id);
      if (!src) continue;
      const copy = createComponentInstance(
        src.type,
        src.x + 60,
        src.y + 40,
        nextComps,
        undefined,
        src.rotation,
        { ...src.props },
        getNextComponentLabel(src.type, nextComps)
      );
      nextComps.push(copy);
      newIds.push(copy.id);
    }
    commitCircuit({ ...circuit, components: nextComps });
    setSelectedIds(newIds);
  }, [circuit, commitCircuit, selectedIds]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedWireId) {
      commitCircuit({
        ...circuit,
        wires: circuit.wires.filter((w) => w.id !== selectedWireId),
      });
      setSelectedWireId(null);
      return;
    }
    if (selectedIds.length === 0) return;
    commitCircuit(removeComponentsFromCircuit(circuit, new Set(selectedIds)));
    setSelectedIds([]);
  }, [circuit, commitCircuit, selectedIds, selectedWireId]);

  const handleUndo = useCallback(() => setHistory((h) => undoHistory(h)), []);
  const handleRedo = useCallback(() => setHistory((h) => redoHistory(h)), []);

  // Project management handlers
  const handleNewProject = useCallback(() => {
    const emptyCircuit: CircuitState = { components: [], wires: [] };
    const existingNames = new Set(
      savedProjects.map((p) => p.name.trim().toLowerCase())
    );
    let idx = 1;
    while (existingNames.has(`new project ${idx}`)) {
      idx += 1;
    }
    const defaultName = `New Project ${idx}`;
    const newId = `proj_${Date.now().toString(36)}`;
    setProjectId(newId);
    setProjectName(defaultName);
    setHistory(createHistory<CircuitState>(emptyCircuit));
    setSelectedIds([]);
    setSelectedWireId(null);
    memRef.current = createEmptyMemory();
    simTimeRef.current = 0;
    setSimTime(0);
    setWaveforms([]);
    setSimMode('dc');
    setSimulation(runDcOperatingPoint(emptyCircuit));
    setIsRunning(true);
    setFitNonce((n) => n + 1);
    notify(`Created ${defaultName}`);
  }, [notify, savedProjects]);

  const handleSaveProject = useCallback(
    (name: string, saveAsNew: boolean) => {
      const id =
        saveAsNew || projectId.startsWith('ex_') ? `proj_${Date.now().toString(36)}` : projectId;
      const proj: SavedProject = {
        id,
        name,
        updatedAt: new Date().toISOString(),
        circuit: structuredClone(circuit),
      };
      const next = upsertSavedProject(savedProjects, proj);
      setSavedProjects(next);
      persistSavedProjects(next);
      setProjectId(id);
      setProjectName(name);
      notify(`Saved “${name}” to browser storage`);
    },
    [circuit, notify, projectId, savedProjects]
  );

  const handleQuickSave = useCallback(() => {
    handleSaveProject(projectName, false);
  }, [handleSaveProject, projectName]);

  const handleLoadProject = useCallback(
    (proj: SavedProject) => {
      setProjectId(proj.id);
      setProjectName(proj.name);
      setHistory(createHistory(structuredClone(proj.circuit)));
      setSelectedIds([]);
      setSelectedWireId(null);
      memRef.current = createEmptyMemory();
      simTimeRef.current = 0;
      setSimTime(0);
      setWaveforms([]);
      const isRc = proj.id === 'ex_rc_transient';
      const isDigital = proj.id === 'ex_digital_analyzer';
      const useTransient = isRc || isDigital;
      setSimMode(useTransient ? 'transient' : 'dc');
      if (useTransient) {
        setScopeDefaultTab(isDigital ? 'logic' : 'scope');
        setScopeNonce((n) => n + 1);
        setShowScope(true);
        const first = stepTransientSimulation(proj.circuit, 0, 0.005, createEmptyMemory());
        memRef.current = first.memory;
        simTimeRef.current = first.time;
        setSimTime(first.time);
        setSimulation(first);
        setWaveforms(recordWaveformSample([], first));
      } else {
        setSimulation(runDcOperatingPoint(proj.circuit));
      }
      setIsRunning(true);
      setFitNonce((n) => n + 1);
      notify(`Loaded “${proj.name}”`);
    },
    [notify]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      const next = savedProjects.filter((p) => p.id !== id);
      setSavedProjects(next);
      persistSavedProjects(next);
      notify('Project deleted');
    },
    [notify, savedProjects]
  );

  const handleExportJson = useCallback(() => {
    const json = exportProjectJson({
      id: projectId,
      name: projectName,
      updatedAt: new Date().toISOString(),
      circuit,
    });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'circuit'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported project JSON');
  }, [circuit, notify, projectId, projectName]);

  const handleExportPng = useCallback(async () => {
    if (circuit.components.length === 0) {
      notify('Add components before saving as PNG');
      return;
    }
    const svgEl = document.querySelector('[data-testid="circuit-svg"]') as SVGSVGElement | null;
    if (!svgEl) {
      notify('Canvas is not ready yet');
      return;
    }
    try {
      const filename = await downloadCircuitAsPng(svgEl, circuit, projectName, 2);
      notify(`Saved ${filename}`);
    } catch {
      notify('Could not export circuit image');
    }
  }, [circuit, notify, projectName]);

  const handleImportJson = useCallback(
    (raw: string): boolean => {
      const imported = parseImportedProjectJson(raw);
      if (!imported) return false;
      const next = upsertSavedProject(savedProjects, imported);
      setSavedProjects(next);
      persistSavedProjects(next);
      handleLoadProject(imported);
      return true;
    },
    [handleLoadProject, savedProjects]
  );

  const handleClearWorkspace = useCallback(() => {
    if (circuit.components.length === 0) return;
    commitCircuit({ components: [], wires: [] });
    setSelectedIds([]);
    setSelectedWireId(null);
    memRef.current = createEmptyMemory();
    simTimeRef.current = 0;
    setSimTime(0);
    setWaveforms([]);
    notify('Workspace cleared');
  }, [circuit.components.length, commitCircuit, notify]);

  // ELECTRO AI handlers
  const handleChangeAiMode = useCallback(
    (mode: AiMode) => {
      const targetId = activeThread.id;
      setAiThreads((prev) =>
        prev.map((t) =>
          t.id === targetId ? { ...t, mode, updatedAt: new Date().toISOString() } : t
        )
      );
    },
    [activeThread.id]
  );

  const sendToElectroAi = useCallback(
    async (text: string, overrideMode?: AiMode, replaceTrailingError = false) => {
      const trimmed = text.trim();
      if (!trimmed || aiLoading) return;

      const targetId = activeThread.id;
      const mode = overrideMode ?? activeThread.mode;
      const priorMessages = replaceTrailingError
        ? activeThread.messages.slice(
            0,
            activeThread.messages.length > 0 &&
              activeThread.messages[activeThread.messages.length - 1].isError
              ? -1
              : activeThread.messages.length
          )
        : activeThread.messages;

      const baseHistory = replaceTrailingError
        ? priorMessages
        : [
            ...priorMessages,
            {
              id: `msg_${Date.now().toString(36)}_u`,
              role: 'user' as const,
              text: trimmed,
              createdAt: new Date().toISOString(),
              mode,
            },
          ];

      const titleFromFirst =
        priorMessages.length === 0
          ? trimmed.length > 42
            ? `${trimmed.slice(0, 42)}…`
            : trimmed
          : activeThread.title;

      setAiThreads((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? {
                ...t,
                mode,
                title: titleFromFirst,
                updatedAt: new Date().toISOString(),
                messages: baseHistory,
              }
            : t
        )
      );
      setAiLoading(true);

      const controller = new AbortController();
      aiAbortRef.current = controller;

      try {
        const circuitContext = buildCircuitSnapshot(projectName, circuit, simulation);
        const payloadMessages = baseHistory
          .filter((m) => !m.isError)
          .map((m) => ({ role: m.role, text: m.text }));

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            mode,
            model: aiSettings.model,
            thinkingLevel: aiSettings.thinkingLevel,
            messages: payloadMessages,
            circuitContext,
          }),
        });

        const remHeader = res.headers.get('X-RateLimit-Remaining');
        if (remHeader !== null && Number.isFinite(Number(remHeader))) {
          setAiRemaining(Number(remHeader));
        }

        const data = await res.json().catch(() => null);

        if (!res.ok) {
          if (res.status === 503 && data?.error?.code === 'MISSING_API_KEY') {
            setAiServerConfigured(false);
          }
          const errEn = data?.error?.message || `Request failed (HTTP ${res.status}).`;
          const errAr = data?.error?.messageAr || '';
          const errMsg: AiMessage = {
            id: `msg_${Date.now().toString(36)}_e`,
            role: 'assistant',
            text: errAr ? `${errEn}\n\n${errAr}` : errEn,
            createdAt: new Date().toISOString(),
            mode,
            isError: true,
            errorCode: data?.error?.code || `HTTP_${res.status}`,
          };
          setAiThreads((prev) =>
            prev.map((t) =>
              t.id === targetId
                ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, errMsg] }
                : t
            )
          );
          return;
        }

        setAiServerConfigured(true);
        const actions: AiProposedAction[] = Array.isArray(data?.proposedActions)
          ? data.proposedActions.map((a: AiProposedAction) => ({ ...a, status: 'pending' as const }))
          : [];

        const assistantMsg: AiMessage = {
          id: `msg_${Date.now().toString(36)}_a`,
          role: 'assistant',
          text: typeof data?.reply === 'string' ? data.reply : 'No response text returned.',
          createdAt: new Date().toISOString(),
          mode,
          model: data?.model ?? aiSettings.model,
          findings: Array.isArray(data?.findings) ? data.findings : [],
          proposedActions: actions,
        };

        setAiThreads((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, assistantMsg] }
              : t
          )
        );
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        const netMsg: AiMessage = isAbort
          ? {
              id: `msg_${Date.now().toString(36)}_stop`,
              role: 'assistant',
              text: 'Stopped by user.\n\nتم إيقاف تفكير المساعد.',
              createdAt: new Date().toISOString(),
              mode,
              isError: true,
              errorCode: 'CANCELLED',
            }
          : {
              id: `msg_${Date.now().toString(36)}_net`,
              role: 'assistant',
              text:
                'Could not reach the ELECTRO AI server endpoint. Check your connection and try again.\n\nتعذر الاتصال بخادم ELECTRO AI. تحقق من الاتصال وحاول مجدداً.',
              createdAt: new Date().toISOString(),
              mode,
              isError: true,
              errorCode: 'NETWORK_ERROR',
            };
        setAiThreads((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, netMsg] }
              : t
          )
        );
      } finally {
        if (aiAbortRef.current === controller) {
          aiAbortRef.current = null;
          setAiLoading(false);
        }
      }
    },
    [activeThread, aiLoading, aiSettings.model, aiSettings.thinkingLevel, circuit, projectName, simulation]
  );

  const stopElectroAi = useCallback(() => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
    }
  }, []);

  const handleAnalyzeCircuit = useCallback(() => {
    void sendToElectroAi(
      'Analyze my current circuit in detail using the live engine snapshot: explain the verified node voltages, currents, power, and any faults or warnings, then propose concrete reviewable actions (do not apply anything automatically).',
      'analyzer'
    );
  }, [sendToElectroAi]);

  const handleRetryLastAi = useCallback(() => {
    const lastUser = [...activeThread.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) return;
    void sendToElectroAi(lastUser.text, lastUser.mode ?? activeThread.mode, true);
  }, [activeThread, sendToElectroAi]);

  const handleNewAiThread = useCallback(() => {
    const fresh = createEmptyThread(activeThread.mode);
    setAiThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
  }, [activeThread.mode]);

  const handleSelectAiThread = useCallback((threadId: string) => {
    setActiveThreadId(threadId);
  }, []);

  const handleDeleteAiThread = useCallback((threadId: string) => {
    setAiThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createEmptyThread('tutor');
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  }, [activeThreadId]);

  const markActionStatus = useCallback(
    (messageId: string, actionId: string, status: 'applied' | 'dismissed') => {
      const targetId = activeThread.id;
      setAiThreads((prev) =>
        prev.map((t) => {
          if (t.id !== targetId) return t;
          return {
            ...t,
            messages: t.messages.map((m) => {
              if (m.id !== messageId || !m.proposedActions) return m;
              return {
                ...m,
                proposedActions: m.proposedActions.map((a) =>
                  a.id === actionId ? { ...a, status } : a
                ),
              };
            }),
          };
        })
      );
    },
    [activeThread.id]
  );

  const handleApplyAiAction = useCallback(
    (messageId: string, action: AiProposedAction) => {
      if (action.type === 'run_analysis') {
        if (simMode === 'dc') {
          setSimulation(runDcOperatingPoint(circuit));
        } else {
          handleResetTransient();
        }
        markActionStatus(messageId, action.id, 'applied');
        notify('Re-ran circuit analysis');
        return;
      }
      const res = applyApprovedAction(circuit, action);
      if (!res.ok) {
        notify(res.summary);
        return;
      }
      commitCircuit(res.nextCircuit);
      if (action.type === 'build_circuit') {
        const nextMode = res.simMode ?? 'dc';
        if (action.circuitBlueprint?.replaceWorkspace && action.label.trim()) {
          setProjectName(action.label.trim().slice(0, 48));
        }
        memRef.current = createEmptyMemory();
        simTimeRef.current = 0;
        setSimTime(0);
        setWaveforms([]);
        setSelectedIds([]);
        setSelectedWireId(null);
        setSimMode(nextMode);
        if (nextMode === 'transient') {
          setShowScope(true);
          const first = stepTransientSimulation(res.nextCircuit, 0, 0.005, createEmptyMemory());
          memRef.current = first.memory;
          simTimeRef.current = first.time;
          setSimTime(first.time);
          setSimulation(first);
          setWaveforms(recordWaveformSample([], first));
        } else {
          setSimulation(runDcOperatingPoint(res.nextCircuit));
        }
        setIsRunning(true);
        setFitNonce((n) => n + 1);
      } else if (res.addedComponentId) {
        setSelectedIds([res.addedComponentId]);
        setSelectedWireId(null);
      }
      markActionStatus(messageId, action.id, 'applied');
      notify(res.summary);
    },
    [circuit, commitCircuit, handleResetTransient, markActionStatus, notify, simMode]
  );

  const handleDismissAiAction = useCallback(
    (messageId: string, actionId: string) => {
      markActionStatus(messageId, actionId, 'dismissed');
    },
    [markActionStatus]
  );

  const handleInsertImportedBlueprint = useCallback(
    (title: string, blueprint: AiCircuitBlueprint) => {
      const res = applyCircuitBlueprint(circuit, blueprint);
      if (!res.ok) {
        notify(res.summary);
        return;
      }
      commitCircuit(res.nextCircuit);
      if (blueprint.replaceWorkspace && title.trim()) {
        setProjectId(`proj_${Date.now().toString(36)}`);
        setProjectName(title.trim().slice(0, 48));
      }
      memRef.current = createEmptyMemory();
      simTimeRef.current = 0;
      setSimTime(0);
      setWaveforms([]);
      setSelectedIds([]);
      setSelectedWireId(null);
      setSimMode(res.simMode);
      if (res.simMode === 'transient') {
        setShowScope(true);
        const first = stepTransientSimulation(res.nextCircuit, 0, 0.005, createEmptyMemory());
        memRef.current = first.memory;
        simTimeRef.current = first.time;
        setSimTime(first.time);
        setSimulation(first);
        setWaveforms(recordWaveformSample([], first));
      } else {
        setSimulation(runDcOperatingPoint(res.nextCircuit));
      }
      setIsRunning(true);
      setFitNonce((n) => n + 1);
      notify(`Imported ${res.addedComponents} parts & ${res.addedWires} wires`);
    },
    [circuit, commitCircuit, notify]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleQuickSave();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        handleRotateSelected();
      } else if (e.key.toLowerCase() === 'w') {
        setTool('wire');
      } else if (e.key.toLowerCase() === 'v') {
        setTool('select');
      } else if (e.key.toLowerCase() === 'f') {
        setFitNonce((n) => n + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteSelected, handleQuickSave, handleRedo, handleRotateSelected, handleUndo]);

  // Concise status label with explicit glyph (never hue-only)
  const statusInfo = useMemo(() => {
    if (!isRunning) return { label: 'Paused', color: 'text-slate-400', Icon: Pause };
    if (simulation.status === 'empty') return { label: 'Ready', color: 'text-slate-400', Icon: CheckCircle2 };
    if (simulation.status === 'error') {
      const firstErr = simulation.diagnostics.find((d) => d.severity === 'error');
      return {
        label: firstErr?.code === 'NO_GROUND' ? 'No ground' : firstErr?.code === 'SHORT_CIRCUIT' ? 'Short circuit' : 'Error',
        color: 'text-rose-400',
        Icon: AlertCircle,
      };
    }
    if (simulation.status === 'warning') {
      const warn = simulation.diagnostics.find((d) => d.severity === 'warning');
      const warnLabel =
        warn?.code === 'OVERCURRENT'
          ? 'Overcurrent'
          : warn?.code === 'FUSE_BLOWN'
          ? 'Fuse blown'
          : warn?.code === 'REVERSE_POLARITY'
          ? 'Reverse polarity'
          : 'Check wiring';
      return {
        label: warnLabel,
        color: 'text-amber-300',
        Icon: AlertTriangle,
      };
    }
    const open = simulation.diagnostics.some((d) => d.code === 'OPEN_CIRCUIT');
    if (open) return { label: 'Open circuit', color: 'text-cyan-300', Icon: AlertTriangle };
    return { label: 'Nominal', color: 'text-emerald-400', Icon: CheckCircle2 };
  }, [isRunning, simulation]);

  const StatusIcon = statusInfo.Icon;

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden bg-[#080d18] text-slate-100"
      data-sim-status={simulation.status}
      data-sim-running={isRunning ? 'true' : 'false'}
    >
      {/* Top Navigation Bar (Clean 3-Zone Contract) */}
      <header className="relative z-40 h-12 shrink-0 flex items-center justify-between gap-4 px-4 bg-[#0c1322] border-b border-[#1c2b47]">
        {/* Zone 1: Brand wordmark */}
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[15px] font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            ELECTRO <span className="text-cyan-400">LAB</span>
          </span>
        </div>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden sm:flex items-center gap-5 text-xs font-medium text-slate-300">
          <button
            type="button"
            onClick={handleNewProject}
            data-testid="new-project-btn"
            title="Start a new blank circuit project"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 hover:border-cyan-400/60 transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New Project
          </button>
          <button
            type="button"
            onClick={() => setProjectsOpen(true)}
            data-testid="projects-modal-btn"
            className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            {savedProjects.length > 0 ? `Projects (${savedProjects.length})` : 'Projects'}
          </button>
          <SaveMenu
            hasComponents={circuit.components.length > 0}
            onSaveToProjects={handleQuickSave}
            onSaveAsPng={() => void handleExportPng()}
          />
          <button
            type="button"
            onClick={() => setImportPngOpen(true)}
            data-testid="import-png-btn"
            title="Upload a circuit PNG schematic to import it into the simulator"
            className="flex items-center gap-1 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
          >
            <ImageUp className="w-3.5 h-3.5" />
            Import PNG
          </button>
          <button
            type="button"
            onClick={handleClearWorkspace}
            className="hover:text-rose-300 transition-colors whitespace-nowrap shrink-0"
          >
            Clear
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNewProject}
            aria-label="New project"
            title="New project"
            className="sm:hidden p-2 rounded-md border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20"
          >
            <FilePlus2 className="w-4 h-4" />
          </button>
          <SaveMenu
            compact
            hasComponents={circuit.components.length > 0}
            onSaveToProjects={handleQuickSave}
            onSaveAsPng={() => void handleExportPng()}
          />
          <button
            type="button"
            onClick={() => setImportPngOpen(true)}
            aria-label="Import circuit PNG"
            title="Import circuit PNG"
            className="sm:hidden p-2 rounded-md border border-[#1c2b47] text-slate-300 hover:text-cyan-300"
          >
            <ImageUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setProjectsOpen(true)}
            aria-label="Open projects"
            className="sm:hidden p-2 rounded-md border border-[#1c2b47] text-slate-300 hover:text-cyan-300"
          >
            <FolderOpen className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isRunning
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                : 'bg-cyan-500 border border-cyan-400 text-[#04101f] hover:bg-cyan-400'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause' : 'Run'}
          </button>
        </div>
      </header>

      {/* Secondary Editor Toolbar */}
      <div className="relative z-30 h-10 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#0a101d] border-b border-[#1c2b47] overflow-x-auto md:overflow-visible lab-scroll">
        <div className="flex items-center gap-1 shrink-0">
          {/* Mobile panel toggles */}
          <button
            type="button"
            onClick={() => setMobileLibOpen(true)}
            aria-label="Open components library"
            className="lg:hidden flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-[#142038] border border-[#1c2b47]"
          >
            <Wrench className="w-3.5 h-3.5" />
            Parts
          </button>
          <button
            type="button"
            onClick={() => setMobilePropsOpen(true)}
            aria-label="Open properties panel"
            className="lg:hidden flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-300 hover:bg-[#142038] border border-[#1c2b47] mr-1"
          >
            <Sliders className="w-3.5 h-3.5" />
            Inspect
          </button>

          {/* Tool selector */}
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#080d18] border border-[#1c2b47]">
            <button
              type="button"
              onClick={() => setTool('select')}
              title="Select & Move (V)"
              aria-label="Select tool"
              aria-pressed={tool === 'select'}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                tool === 'select' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Select</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('wire')}
              title="Wire Tool (W)"
              aria-label="Wire tool"
              aria-pressed={tool === 'wire'}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                tool === 'wire' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Spline className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Wire</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('pan')}
              title="Pan Canvas (Space)"
              aria-label="Pan tool"
              aria-pressed={tool === 'pan'}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                tool === 'pan' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Pan</span>
            </button>
          </div>

          <span className="w-px h-5 bg-[#1c2b47] mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={handleRotateSelected}
            disabled={selectedIds.length === 0}
            title="Rotate selected (R)"
            aria-label="Rotate selected component"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038] hover:text-cyan-200 disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={selectedIds.length === 0 && !selectedWireId}
            title="Delete selected (Del)"
            aria-label="Delete selected"
            className="p-1.5 rounded text-slate-300 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-5 bg-[#1c2b47] mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={history.past.length === 0}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038] disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={history.future.length === 0}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038] disabled:opacity-35 disabled:hover:bg-transparent"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Active project switcher & saved projects dropdown */}
        <SavedProjectsDropdown
          currentProjectId={projectId}
          currentProjectName={projectName}
          componentCount={circuit.components.length}
          savedProjects={savedProjects}
          onNewProject={handleNewProject}
          onQuickSave={handleQuickSave}
          onLoadProject={handleLoadProject}
          onDeleteProject={handleDeleteProject}
          onOpenFullModal={() => setProjectsOpen(true)}
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setSnapToGrid((s) => !s)}
            title="Toggle grid snapping"
            aria-label="Toggle grid snapping"
            aria-pressed={snapToGrid}
            className={`p-1.5 rounded transition-colors ${
              snapToGrid ? 'text-cyan-300 bg-cyan-500/10' : 'text-slate-400 hover:bg-[#142038]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, scale: clampZoom(v.scale / 1.15) }))}
            title="Zoom out"
            aria-label="Zoom out"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setView((v) => ({ ...v, scale: clampZoom(v.scale * 1.15) }))}
            title="Zoom in"
            aria-label="Zoom in"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setFitNonce((n) => n + 1)}
            title="Fit circuit to view (F)"
            aria-label="Fit to view"
            className="p-1.5 rounded text-slate-300 hover:bg-[#142038]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleQuickSave}
            title="Save project (Ctrl+S)"
            aria-label="Save project"
            className="hidden sm:inline-flex p-1.5 rounded text-slate-300 hover:bg-[#142038] hover:text-cyan-200"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main 3-Column Engineering Workspace */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Desktop Left Components Library */}
        <div className="hidden lg:block w-[258px] shrink-0 h-full">
          <ComponentLibrary onAddComponent={handleAddComponent} />
        </div>

        {/* Center Canvas + Collapsible Oscilloscope */}
        <main className="flex-1 flex flex-col min-w-0 h-full relative">
          <CircuitCanvas
            circuit={circuit}
            simulation={simulation}
            isSimulating={isRunning}
            showFlow={showFlow}
            showLabels={showLabels}
            showNodeVoltages={showNodeVoltages}
            snapToGrid={snapToGrid}
            tool={tool}
            selectedComponentIds={selectedIds}
            selectedWireId={selectedWireId}
            view={view}
            fitNonce={fitNonce}
            onViewChange={setView}
            onSelectComponents={setSelectedIds}
            onSelectWire={setSelectedWireId}
            onMoveComponents={handleMoveComponents}
            onAddWire={handleAddWire}
            onDropComponent={handleAddComponent}
            onToggleSwitch={handleToggleSwitch}
            onOpenExamples={() => setProjectsOpen(true)}
          />
          {showScope && (
            <OscilloscopePanel
              key={`${projectId}-${scopeNonce}`}
              samples={waveforms}
              components={circuit.components}
              selectedComponentId={selectedIds.length === 1 ? selectedIds[0] : null}
              defaultTab={scopeDefaultTab}
              onClose={() => setShowScope(false)}
            />
          )}

          {/* Inline subtle toast notification */}
          {toast && (
            <div
              role="status"
              className="pointer-events-none absolute top-3 right-3 px-3 py-1.5 rounded-md border border-cyan-500/40 bg-[#0e1a2e]/95 text-xs text-cyan-200 shadow-lg"
            >
              {toast}
            </div>
          )}
        </main>

        {/* Desktop Right Properties & Analysis Panel */}
        <div className="hidden lg:block w-[278px] shrink-0 h-full">
          <PropertiesPanel
            circuit={circuit}
            simulation={simulation}
            selectedComponentIds={selectedIds}
            selectedWireId={selectedWireId}
            onUpdateComponentProp={handleUpdateProp}
            onUpdateComponentLabel={handleUpdateLabel}
            onRotateSelected={handleRotateSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onSelectComponent={(id) => {
              setSelectedIds([id]);
              setSelectedWireId(null);
            }}
          />
        </div>

        {/* Mobile Left Drawer */}
        {mobileLibOpen && (
          <div
            className="lg:hidden fixed inset-0 z-40 flex bg-black/60"
            onClick={() => setMobileLibOpen(false)}
          >
            <div className="w-[270px] max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
              <ComponentLibrary
                onAddComponent={handleAddComponent}
                onCloseMobile={() => setMobileLibOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Mobile Right Drawer */}
        {mobilePropsOpen && (
          <div
            className="lg:hidden fixed inset-0 z-40 flex justify-end bg-black/60"
            onClick={() => setMobilePropsOpen(false)}
          >
            <div className="w-[290px] max-w-[88vw] h-full" onClick={(e) => e.stopPropagation()}>
              <PropertiesPanel
                circuit={circuit}
                simulation={simulation}
                selectedComponentIds={selectedIds}
                selectedWireId={selectedWireId}
                onUpdateComponentProp={handleUpdateProp}
                onUpdateComponentLabel={handleUpdateLabel}
                onRotateSelected={handleRotateSelected}
                onDuplicateSelected={handleDuplicateSelected}
                onDeleteSelected={handleDeleteSelected}
                onSelectComponent={(id) => {
                  setSelectedIds([id]);
                  setSelectedWireId(null);
                }}
                onCloseMobile={() => setMobilePropsOpen(false)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Simulation Control Bar */}
      <footer
        aria-label="Simulation Controls"
        className="h-11 shrink-0 flex items-center justify-between gap-3 px-3.5 bg-[#0c1322] border-t border-[#1c2b47] overflow-x-auto lab-scroll"
      >
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            aria-label={isRunning ? 'Pause simulation' : 'Start simulation'}
            className="p-1.5 rounded bg-[#142038] border border-[#1c2b47] text-cyan-300 hover:border-cyan-400/50"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleStepOnce}
            title="Step forward (transient)"
            aria-label="Step simulation"
            className="p-1.5 rounded bg-[#0f1729] border border-[#1c2b47] text-slate-300 hover:text-cyan-200"
          >
            <StepForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetTransient}
            title="Reset simulation time & capacitor charge"
            aria-label="Reset simulation"
            className="p-1.5 rounded bg-[#0f1729] border border-[#1c2b47] text-slate-300 hover:text-cyan-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#080d18] border border-[#1c2b47] ml-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('dc')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                simMode === 'dc' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              DC
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('transient')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                simMode === 'transient' ? 'bg-[#172540] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Transient
            </button>
          </div>

          {simMode === 'transient' && (
            <>
              <select
                value={simSpeed}
                aria-label="Simulation speed"
                onChange={(e) => setSimSpeed(parseFloat(e.target.value))}
                className="rounded border border-[#1c2b47] bg-[#080d18] px-1.5 py-1 text-[11px] font-mono text-slate-200 focus:border-cyan-400 focus:outline-none"
              >
                <option value={0.1}>0.1×</option>
                <option value={0.25}>0.25×</option>
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={5}>5×</option>
              </select>
              <span className="text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                t = {simTime.toFixed(2)} s
              </span>
            </>
          )}
        </div>

        {/* Display toggles */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowFlow((v) => !v)}
            aria-pressed={showFlow}
            className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
              showFlow
                ? 'bg-emerald-500/12 border-emerald-400/40 text-emerald-300'
                : 'bg-[#080d18] border-[#1c2b47] text-slate-400'
            }`}
          >
            Current Flow
          </button>
          <button
            type="button"
            onClick={() => setShowNodeVoltages((v) => !v)}
            aria-pressed={showNodeVoltages}
            className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
              showNodeVoltages
                ? 'bg-cyan-500/12 border-cyan-400/40 text-cyan-300'
                : 'bg-[#080d18] border-[#1c2b47] text-slate-400'
            }`}
          >
            Node Volts
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            aria-pressed={showLabels}
            className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
              showLabels
                ? 'bg-[#172540] border-[#2c426b] text-slate-200'
                : 'bg-[#080d18] border-[#1c2b47] text-slate-400'
            }`}
          >
            Labels
          </button>
          <button
            type="button"
            onClick={() => setShowScope((v) => !v)}
            aria-pressed={showScope}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
              showScope
                ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200'
                : 'bg-[#080d18] border-[#1c2b47] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3 h-3" />
            Scope / Logic
          </button>
          <button
            type="button"
            onClick={() => {
              buzzerAudio.unlock();
              setSoundEnabled((v) => !v);
            }}
            aria-pressed={soundEnabled}
            data-testid="sound-toggle-btn"
            title={soundEnabled ? 'Mute buzzer sound · كتم صوت البازر' : 'Enable buzzer sound · تشغيل صوت البازر'}
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap ${
              !soundEnabled
                ? 'bg-[#080d18] border-[#1c2b47] text-slate-500 hover:text-slate-300'
                : buzzerDrive.active
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-[#080d18] border-[#1c2b47] text-slate-300 hover:text-slate-100'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            <span>{soundEnabled ? (buzzerDrive.active ? 'Sounding' : 'Sound') : 'Muted'}</span>
          </button>
        </div>

        {/* Simulation status with explicit text & glyph */}
        <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium">
          <span className={`flex items-center gap-1.5 whitespace-nowrap ${statusInfo.color}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {statusInfo.label}
          </span>
        </div>
      </footer>

      {/* Projects & Examples Modal */}
      <ProjectsModal
        open={projectsOpen}
        currentProjectId={projectId}
        currentName={projectName}
        savedProjects={savedProjects}
        onClose={() => setProjectsOpen(false)}
        onNewProject={handleNewProject}
        onSaveProject={handleSaveProject}
        onLoadProject={handleLoadProject}
        onDeleteProject={handleDeleteProject}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      {/* Import Circuit PNG Schematic Modal */}
      <ImportCircuitImageModal
        open={importPngOpen}
        model={aiSettings.model}
        onClose={() => setImportPngOpen(false)}
        onInsertBlueprint={handleInsertImportedBlueprint}
      />

      {/* ELECTRO AI Floating Launcher & Slide-over Side Drawer */}
      <ElectroAiDrawer
        open={aiOpen}
        onToggleOpen={() => {
          setAiOpen((o) => {
            const next = !o;
            if (next) {
              setMobileLibOpen(false);
              setMobilePropsOpen(false);
            }
            return next;
          });
        }}
        threads={aiThreads}
        activeThread={activeThread}
        settings={aiSettings}
        isLoading={aiLoading}
        remainingRequests={aiRemaining}
        serverConfigured={aiServerConfigured}
        onChangeMode={handleChangeAiMode}
        onChangeSettings={setAiSettings}
        onSendMessage={(txt, mode) => void sendToElectroAi(txt, mode)}
        onAnalyzeCircuit={handleAnalyzeCircuit}
        onNewThread={handleNewAiThread}
        onSelectThread={handleSelectAiThread}
        onDeleteThread={handleDeleteAiThread}
        onApplyAction={handleApplyAiAction}
        onDismissAction={handleDismissAiAction}
        onRetryLast={handleRetryLastAi}
        onStop={stopElectroAi}
      />
    </div>
  );
}

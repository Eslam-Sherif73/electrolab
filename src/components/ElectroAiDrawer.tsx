import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  Cpu,
  History,
  Info,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  ScanSearch,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  AI_MODELS,
  AI_MODES,
  type AiFinding,
  type AiMessage,
  type AiMode,
  type AiModelId,
  type AiProposedAction,
  type AiSettings,
  type AiThinkingLevel,
  type AiThread,
} from '../engine/ai-bridge';
import { AiMessageContent } from './AiMessageContent';

interface ElectroAiDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  threads: AiThread[];
  activeThread: AiThread;
  settings: AiSettings;
  isLoading: boolean;
  remainingRequests: number | null;
  serverConfigured: boolean | null;
  onChangeMode: (mode: AiMode) => void;
  onChangeSettings: (next: AiSettings) => void;
  onSendMessage: (text: string, overrideMode?: AiMode) => void;
  onAnalyzeCircuit: () => void;
  onNewThread: () => void;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onApplyAction: (messageId: string, action: AiProposedAction) => void;
  onDismissAction: (messageId: string, actionId: string) => void;
  onRetryLast: () => void;
  onStop: () => void;
}

const STARTER_PROMPTS: Record<AiMode, Array<{ label: string; prompt: string }>> = {
  tutor: [
    { label: 'اشرح قانون أوم بمثال', prompt: 'اشرح قانون أوم (Ohm’s Law) خطوة بخطوة مع مثال عملي ومعادلة.' },
    { label: 'How does an RC circuit work?', prompt: 'Explain how an RC charging circuit works and what τ = R·C means.' },
  ],
  designer: [
    { label: 'صمّم دائرة LED لبطارية 9V', prompt: 'أريد تشغيل LED أحمر (Vf=2V, I=20mA) من بطارية 9V. احسب المقاومة واقترح تعديلات.' },
    { label: '5V voltage divider from 12V', prompt: 'Design a voltage divider from 12V down to 5V and recommend resistor values.' },
  ],
  analyzer: [
    { label: 'راجع التيارات والقدرة', prompt: 'راجع نتائج المحرك الرياضي الحالية للتيارات والقدرة والجهود عند العقد.' },
    { label: 'Check component ratings', prompt: 'Audit the current circuit for any overcurrent, polarity, or wiring issues.' },
  ],
  troubleshooter: [
    { label: 'لماذا لا يضيء المصباح/LED؟', prompt: 'شخّص الدائرة الحالية واشرح أي سبب محتمل لعدم عمل الحمل أو انخفاض التيار.' },
    { label: 'Fix floating or open paths', prompt: 'Find any open switches, blown fuses, missing ground, or disconnected pins.' },
  ],
};

function FindingIcon({ severity }: { severity: AiFinding['severity'] }) {
  if (severity === 'error') return <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />;
  if (severity === 'warning') return <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />;
  if (severity === 'tip') return <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" />;
  return <Info className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />;
}

export const ElectroAiDrawer: React.FC<ElectroAiDrawerProps> = ({
  open,
  onToggleOpen,
  threads,
  activeThread,
  settings,
  isLoading,
  remainingRequests,
  serverConfigured,
  onChangeMode,
  onChangeSettings,
  onSendMessage,
  onAnalyzeCircuit,
  onNewThread,
  onSelectThread,
  onDeleteThread,
  onApplyAction,
  onDismissAction,
  onRetryLast,
  onStop,
}) => {
  const [draft, setDraft] = useState('');
  const [subView, setSubView] = useState<'chat' | 'history' | 'settings'>('chat');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const prevThinkingRef = useRef<Exclude<AiThinkingLevel, 'minimal'>>('medium');
  const thinkingOff = settings.thinkingLevel === 'minimal';

  const toggleThinking = () => {
    if (thinkingOff) {
      onChangeSettings({
        ...settings,
        thinkingLevel: prevThinkingRef.current,
      });
    } else {
      prevThinkingRef.current = settings.thinkingLevel as Exclude<AiThinkingLevel, 'minimal'>;
      onChangeSettings({
        ...settings,
        thinkingLevel: 'minimal',
      });
    }
  };

  useEffect(() => {
    if (open && subView === 'chat') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread.messages.length, isLoading, open, subView]);

  useEffect(() => {
    if (open && subView === 'chat') {
      const t = window.setTimeout(() => inputRef.current?.focus(), 120);
      return () => window.clearTimeout(t);
    }
  }, [open, subView]);

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed || isLoading) return;
    setDraft('');
    setSubView('chat');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <>
      {/* Floating launcher button (visible when drawer is closed) */}
      {!open && (
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Open ELECTRO AI assistant"
          data-testid="electro-ai-fab"
          className="fixed bottom-14 right-4 z-40 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#0e1b33] border border-cyan-400/50 text-cyan-200 shadow-[0_8px_28px_rgba(0,0,0,0.55)] hover:bg-[#14274a] hover:border-cyan-300 transition-colors"
        >
          <Bot className="w-4 h-4 text-cyan-300" />
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">ELECTRO AI</span>
        </button>
      )}

      {/* Side chat drawer */}
      {open && (
        <aside
          aria-label="ELECTRO AI Assistant"
          data-testid="electro-ai-drawer"
          className="fixed top-12 bottom-11 right-0 z-40 w-[420px] max-w-[96vw] flex flex-col bg-[#0c1322] border-l border-[#1c2b47] shadow-[-12px_0_32px_rgba(0,0,0,0.5)]"
        >
          {/* Header */}
          <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#1c2b47] bg-[#0a101d]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-cyan-300" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-bold tracking-tight text-slate-100 truncate">
                  ELECTRO AI
                </h2>
                <p className="text-[10px] font-mono text-slate-400 truncate">
                  {settings.model}
                  {remainingRequests !== null ? ` · ${remainingRequests} left/min` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onNewThread();
                  setSubView('chat');
                }}
                title="New conversation"
                aria-label="New conversation"
                className="p-1.5 rounded text-slate-300 hover:bg-[#142038] hover:text-cyan-200 transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSubView((v) => (v === 'history' ? 'chat' : 'history'))}
                title="Conversation history"
                aria-label="Conversation history"
                aria-pressed={subView === 'history'}
                className={`p-1.5 rounded transition-colors ${
                  subView === 'history'
                    ? 'bg-[#172540] text-cyan-300'
                    : 'text-slate-300 hover:bg-[#142038] hover:text-cyan-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSubView((v) => (v === 'settings' ? 'chat' : 'settings'))}
                title="AI Model Settings"
                aria-label="AI Model Settings"
                aria-pressed={subView === 'settings'}
                className={`p-1.5 rounded transition-colors ${
                  subView === 'settings'
                    ? 'bg-[#172540] text-cyan-300'
                    : 'text-slate-300 hover:bg-[#142038] hover:text-cyan-200'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onToggleOpen}
                title="Close ELECTRO AI"
                aria-label="Close ELECTRO AI"
                className="p-1.5 rounded text-slate-400 hover:bg-[#142038] hover:text-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4 Mode tabs */}
          <div className="shrink-0 grid grid-cols-4 gap-1 p-2 border-b border-[#1c2b47] bg-[#0a101d]/70">
            {AI_MODES.map((m) => {
              const active = activeThread.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={`${m.labelAr} — ${m.hint}`}
                  onClick={() => {
                    onChangeMode(m.id);
                    if (subView !== 'chat') setSubView('chat');
                  }}
                  className={`px-1.5 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200'
                      : 'bg-[#080d18] border border-[#1c2b47] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Primary Workspace Analysis trigger */}
          <div className="shrink-0 px-3 py-2 border-b border-[#1c2b47] bg-[#0b1322]">
            <button
              type="button"
              onClick={() => {
                setSubView('chat');
                onAnalyzeCircuit();
              }}
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-md bg-emerald-500/15 border border-emerald-400/45 text-[11.5px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ScanSearch className="w-3.5 h-3.5 shrink-0" />
              <span>Analyze My Circuit</span>
              <span className="text-emerald-300/60">·</span>
              <span dir="rtl" className="text-[11px] font-medium text-emerald-100/90">
                تحليل الدائرة
              </span>
            </button>
          </div>

          {/* Optional missing-key notice from server status */}
          {serverConfigured === false && (
            <div className="shrink-0 mx-3 mt-2.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200 leading-snug">
              <div className="font-semibold">Gemini key not configured</div>
              <div className="text-amber-200/80 mt-0.5">
                Add <code className="font-mono">GEMINI_API_KEY</code> in AI Studio <strong>Settings &gt; Secrets</strong> to activate live replies.
              </div>
            </div>
          )}

          {/* Body: Chat / History / Settings */}
          {subView === 'history' ? (
            <div className="flex-1 overflow-y-auto lab-scroll p-3 space-y-2">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[11px] font-semibold tracking-wide text-slate-300">
                  Saved Conversations ({threads.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setSubView('chat')}
                  className="text-[11px] text-cyan-300 hover:underline"
                >
                  Back to chat
                </button>
              </div>
              {threads.map((t) => {
                const isActive = t.id === activeThread.id;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 ${
                      isActive
                        ? 'border-cyan-400/50 bg-cyan-500/10'
                        : 'border-[#1c2b47] bg-[#080d18] hover:border-[#2c426b]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectThread(t.id);
                        setSubView('chat');
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="text-xs font-medium text-slate-100 truncate" dir="auto">
                        {t.title}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                        {t.mode} · {t.messages.length} msgs
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteThread(t.id)}
                      aria-label={`Delete ${t.title}`}
                      className="p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : subView === 'settings' ? (
            <div className="flex-1 overflow-y-auto lab-scroll p-3.5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Gemini Settings</h3>
                <button
                  type="button"
                  onClick={() => setSubView('chat')}
                  className="text-[11px] text-cyan-300 hover:underline"
                >
                  Done
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-medium text-slate-300">
                  Model Selection · اختيار النموذج
                </label>
                {AI_MODELS.map((m) => {
                  const selected = settings.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onChangeSettings({
                          ...settings,
                          model: m.id as AiModelId,
                        })
                      }
                      className={`w-full text-left rounded-md border px-3 py-2 transition-colors ${
                        selected
                          ? 'border-cyan-400/60 bg-cyan-500/10'
                          : 'border-[#1c2b47] bg-[#080d18] hover:border-[#2c426b]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100">{m.label}</span>
                        <span className="text-[10px] text-cyan-300" dir="rtl">
                          {m.labelAr}
                        </span>
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-400 mt-0.5">
                        {m.id} · {m.hint}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="ai-thinking-select" className="block text-[11px] font-medium text-slate-300">
                  Reasoning Depth · عمق التحليل
                </label>
                <select
                  id="ai-thinking-select"
                  value={settings.thinkingLevel}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      thinkingLevel: e.target.value as AiThinkingLevel,
                    })
                  }
                  className="w-full rounded-md border border-[#1c2b47] bg-[#080d18] px-2.5 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="minimal">Off / Minimal (بدون تفكير — أسرع رد)</option>
                  <option value="low">Low — fastest responses</option>
                  <option value="medium">Medium — balanced (recommended)</option>
                  <option value="high">High — deep circuit math</option>
                </select>
                <p className="text-[10.5px] text-slate-400 leading-snug" dir="auto">
                  {settings.model === 'gemini-3.5-flash-lite'
                    ? 'إيقاف التفكير يعطّله تماماً في Flash Lite للحصول على أسرع رد.'
                    : settings.model === 'gemini-4-hydrogen'
                      ? 'نموذج Hydrogen لا يدعم الإيقاف الكامل؛ عند اختيار إيقاف التفكير سيستخدم أقل مستوى (Low).'
                      : 'إيقاف التفكير يقلّل التفكير للحد الأدنى (Minimal) في Gemini Helium لتسريع الرد.'}
                </p>
              </div>

              <div className="rounded-md border border-[#1c2b47] bg-[#080d18] p-2.5 text-[11px] text-slate-400 space-y-1 leading-relaxed">
                <div className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-300" />
                  Server Proxy Protection
                </div>
                <p>
                  All requests pass through the secure backend proxy using your configured server secret. Rate limiting protects usage quotas (20 requests/min).
                </p>
                <p dir="rtl" className="text-slate-400/90">
                  لا يتم إرسال مفتاح API للمتصفح أبدًا، ولا ينفّذ المساعد أي تعديل على الدائرة دون موافقتك المباشرة.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto lab-scroll p-3 space-y-3">
              {activeThread.messages.length === 0 ? (
                <div className="space-y-3 pt-2">
                  <div className="rounded-lg border border-[#1c2b47] bg-[#080d18] p-3.5 space-y-1.5">
                    <div className="text-xs font-semibold text-cyan-200">
                      {AI_MODES.find((m) => m.id === activeThread.mode)?.label} ·{' '}
                      <span dir="rtl">{AI_MODES.find((m) => m.id === activeThread.mode)?.labelAr}</span>
                    </div>
                    <p className="text-[11.5px] text-slate-300 leading-relaxed" dir="auto">
                      Ask in Arabic or English about components, Ohm&apos;s/Kirchhoff&apos;s laws, or your live circuit. Real MNA calculations are kept strictly distinct from AI suggestions.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-medium text-slate-500">Quick prompts</div>
                    {STARTER_PROMPTS[activeThread.mode].map((sp, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onSendMessage(sp.prompt)}
                        className="w-full text-left rounded-md border border-[#1c2b47] bg-[#0a1220] hover:border-cyan-400/40 hover:bg-[#101c33] px-3 py-2 text-[11.5px] text-slate-200 transition-colors"
                        dir="auto"
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeThread.messages.map((msg: AiMessage) => (
                  <div
                    key={msg.id}
                    className={`rounded-lg border px-3 py-2.5 space-y-2 ${
                      msg.role === 'user'
                        ? 'ml-6 border-cyan-500/35 bg-cyan-500/10 text-slate-100'
                        : msg.isError
                        ? 'mr-2 border-rose-500/40 bg-rose-500/10 text-rose-100'
                        : 'mr-2 border-[#1c2b47] bg-[#080d18] text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                      <span className="font-semibold flex items-center gap-1">
                        {msg.role === 'user' ? (
                          'You'
                        ) : (
                          <>
                            <Bot className="w-3 h-3 text-cyan-300" />
                            ELECTRO AI
                          </>
                        )}
                      </span>
                      {msg.model && <span className="font-mono">{msg.model}</span>}
                    </div>

                    <AiMessageContent content={msg.text} />

                    {msg.isError && (
                      <button
                        type="button"
                        onClick={onRetryLast}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-rose-400/40 bg-rose-500/15 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    )}

                    {/* Structured findings explicitly labeled Engine vs AI */}
                    {msg.findings && msg.findings.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#1c2b47]">
                        <div className="text-[10px] font-semibold tracking-wide text-slate-400">
                          Findings · نتائج وملاحظات
                        </div>
                        {msg.findings.map((f, idx) => (
                          <div
                            key={idx}
                            className="flex items-start gap-2 rounded border border-[#1c2b47] bg-[#0c1322] px-2.5 py-1.5"
                          >
                            <FindingIcon severity={f.severity} />
                            <div className="min-w-0 flex-1 space-y-0.5" dir="auto">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[11px] font-semibold text-slate-100">
                                  {f.title}
                                </span>
                                <span
                                  className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded border ${
                                    f.source === 'engine'
                                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                                      : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-300'
                                  }`}
                                >
                                  {f.source === 'engine' ? 'Engine Math' : 'AI Suggestion'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-snug">{f.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Proposed changes requiring explicit user approval */}
                    {msg.proposedActions && msg.proposedActions.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#1c2b47]">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-amber-300">
                          <Wrench className="w-3 h-3" />
                          Proposed Changes · تعديلات مقترحة (تتطلب موافقتك)
                        </div>
                        {msg.proposedActions.map((act) => {
                          const status = act.status ?? 'pending';
                          const bp = act.type === 'build_circuit' ? act.circuitBlueprint : undefined;
                          return (
                            <div
                              key={act.id}
                              data-testid={bp ? 'ai-build-circuit-card' : 'ai-action-card'}
                              className={`rounded border px-2.5 py-2 space-y-1.5 ${
                                bp
                                  ? 'border-emerald-400/40 bg-[#081a1c]'
                                  : 'border-[#243757] bg-[#0b1526]'
                              }`}
                            >
                              <div dir="auto" className="space-y-1">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="text-[11.5px] font-semibold text-slate-100">
                                    {act.label}
                                  </span>
                                  {bp && (
                                    <span
                                      dir="ltr"
                                      className="text-[9.5px] font-mono px-1.5 py-0.5 rounded border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 whitespace-nowrap"
                                    >
                                      {bp.components.length} parts · {bp.wires.length} wires ·{' '}
                                      {bp.simMode === 'transient' ? 'Transient' : 'DC'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10.5px] text-slate-400 leading-snug">
                                  {act.reason}
                                </div>
                                {bp && (
                                  <div className="mt-1.5 rounded border border-[#1c2b47] bg-[#080d18]/90 px-2 py-1.5 space-y-1.5" dir="ltr">
                                    <div className="flex items-center justify-between text-[9.5px] text-slate-400">
                                      <span>Schematic preview</span>
                                      <span className="text-slate-500">
                                        {bp.replaceWorkspace ? 'Replaces canvas' : 'Adds beside existing'}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1">
                                      {bp.components.map((c) => {
                                        const val = c.props?.[0]?.value;
                                        return (
                                          <span
                                            key={c.ref}
                                            className="px-1.5 py-0.5 rounded bg-[#0f1a2d] border border-[#1f3152] text-[10px] font-mono text-cyan-200"
                                          >
                                            {c.label || c.ref.toUpperCase()} ({c.type}
                                            {val !== undefined ? `:${String(val)}` : ''})
                                          </span>
                                        );
                                      })}
                                    </div>
                                    {bp.wires.length > 0 && (
                                      <div className="text-[9.5px] font-mono text-slate-400 leading-relaxed max-h-16 overflow-y-auto lab-scroll">
                                        {bp.wires.slice(0, 8).map((w, wi) => (
                                          <span key={wi} className="inline-block mr-2">
                                            {w.fromRef}.{w.fromTerminal}→{w.toRef}.{w.toTerminal}
                                          </span>
                                        ))}
                                        {bp.wires.length > 8 && (
                                          <span className="text-slate-500">
                                            +{bp.wires.length - 8} more
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                              {status === 'pending' ? (
                                <div className="flex items-center gap-1.5 pt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onApplyAction(msg.id, act)}
                                    data-testid={bp ? 'ai-apply-blueprint-btn' : 'ai-apply-action-btn'}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-400/50 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30 transition-colors"
                                  >
                                    <Check className="w-3 h-3" />
                                    {bp ? 'Build & Wire · بناء وتوصيل' : 'Apply · تطبيق'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDismissAction(msg.id, act.id)}
                                    className="px-2.5 py-1 rounded border border-[#1c2b47] text-[11px] text-slate-400 hover:text-slate-200 hover:bg-[#142038] transition-colors"
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              ) : (
                                <div
                                  className={`inline-flex items-center gap-1 text-[10.5px] font-medium ${
                                    status === 'applied' ? 'text-emerald-300' : 'text-slate-500'
                                  }`}
                                >
                                  {status === 'applied' && <CheckCircle2 className="w-3 h-3" />}
                                  {status === 'applied'
                                    ? bp
                                      ? 'Built & Wired · تم البناء والتوصيل'
                                      : 'Applied · تم التطبيق'
                                    : 'Dismissed · تم التجاهل'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))
              )}

              {isLoading && (
                <div className="mr-4 flex items-center justify-between gap-2 rounded-lg border border-cyan-500/25 bg-[#081224] px-3 py-2 text-xs text-cyan-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-300 shrink-0" />
                    <span className="truncate">
                      {thinkingOff ? 'Generating fast reply…' : 'Thinking & checking circuit data…'}
                    </span>
                  </div>
                  <button
                    type="button"
                    dir="ltr"
                    onClick={onStop}
                    data-testid="ai-stop-btn"
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-rose-400/45 bg-rose-500/15 text-[10.5px] font-semibold text-rose-200 hover:bg-rose-500/25 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Stop · إيقاف</span>
                  </button>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}

          {/* Input composer */}
          <div className="shrink-0 p-2.5 border-t border-[#1c2b47] bg-[#0a101d]">
            <div className="flex items-end gap-1.5">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                dir={draft.trim() ? 'auto' : 'ltr'}
                placeholder="Ask in Arabic or English · اسأل عن دائرتك..."
                aria-label="Message ELECTRO AI"
                disabled={isLoading}
                className="flex-1 resize-none rounded-md border border-[#1c2b47] bg-[#080d18] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-60 lab-scroll"
              />
              {isLoading ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="Stop generating"
                  title="Stop · إيقاف"
                  data-testid="ai-composer-stop-btn"
                  className="h-[52px] px-3 rounded-md bg-rose-500/20 border border-rose-400/60 text-rose-200 hover:bg-rose-500/30 transition-colors flex items-center justify-center shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={submit}
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="h-[52px] px-3 rounded-md bg-cyan-500 text-[#04101f] hover:bg-cyan-400 disabled:opacity-40 disabled:hover:bg-cyan-500 transition-colors flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
              <button
                type="button"
                dir="ltr"
                onClick={toggleThinking}
                aria-pressed={thinkingOff}
                data-testid="toggle-thinking-btn"
                title={
                  thinkingOff
                    ? 'Thinking is off / minimal for faster replies. Click to turn thinking back on.'
                    : 'Click to turn off AI thinking for faster replies.'
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-medium transition-colors whitespace-nowrap ${
                  thinkingOff
                    ? 'border-amber-400/55 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-[#1c2b47] bg-[#080d18] text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200'
                }`}
              >
                {thinkingOff ? (
                  <>
                    <Zap className="w-3 h-3 shrink-0" />
                    <span>بدون تفكير</span>
                    <span className="text-amber-300/70">·</span>
                    <span>
                      {settings.model === 'gemini-4-hydrogen' ? 'Low' : 'Off'}
                    </span>
                  </>
                ) : (
                  <>
                    <Brain className="w-3 h-3 shrink-0 text-cyan-300" />
                    <span>التفكير:</span>
                    <span className="capitalize">{settings.thinkingLevel}</span>
                  </>
                )}
              </button>
              <span className="text-slate-500 truncate">Enter to send · AI needs approval</span>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};

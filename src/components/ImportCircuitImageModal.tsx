import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ImageUp,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type { AiCircuitBlueprint, AiModelId } from '../engine/ai-bridge';

interface ImportCircuitImageModalProps {
  open: boolean;
  model: AiModelId;
  onClose: () => void;
  onInsertBlueprint: (title: string, blueprint: AiCircuitBlueprint) => void;
}

interface ExtractedResult {
  model: string;
  title: string;
  summary: string;
  warnings: string[];
  elapsedMs?: number;
  circuitBlueprint: AiCircuitBlueprint;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_RAW_BYTES = 12 * 1024 * 1024;
const MAX_DIMENSION = 1024;
const REQUEST_TIMEOUT_MS = 45_000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Reads an uploaded image and optimizes resolution (<=1024px) & byte size so
 * vision extraction uploads and tokenizes rapidly while keeping labels crisp.
 */
async function prepareImagePayload(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string; sizeBytes: number }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const mimeType = ALLOWED_TYPES.has(file.type) ? file.type : 'image/png';

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image.'));
    el.src = rawDataUrl;
  });

  const needsResize = Math.max(img.width, img.height) > MAX_DIMENSION;
  // Keep already-small crisp PNGs/WebPs completely lossless
  if (!needsResize && file.size <= 350 * 1024) {
    const base64 = rawDataUrl.split(',')[1] ?? '';
    return { dataUrl: rawDataUrl, base64, mimeType, sizeBytes: file.size };
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  // Try PNG first for sharp schematic lines; switch to JPEG if still heavy (>450KB)
  let outMime = mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  let scaledUrl =
    outMime === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', 0.86);
  let base64 = scaledUrl.split(',')[1] ?? '';
  let approxBytes = Math.round((base64.length * 3) / 4);

  if (outMime === 'image/png' && approxBytes > 450 * 1024) {
    outMime = 'image/jpeg';
    scaledUrl = canvas.toDataURL('image/jpeg', 0.86);
    base64 = scaledUrl.split(',')[1] ?? '';
    approxBytes = Math.round((base64.length * 3) / 4);
  }

  return { dataUrl: scaledUrl, base64, mimeType: outMime, sizeBytes: approxBytes };
}

export const ImportCircuitImageModal: React.FC<ImportCircuitImageModalProps> = ({
  open,
  model,
  onClose,
  onInsertBlueprint,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState('image/png');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [notes, setNotes] = useState('');
  const [replaceWorkspace, setReplaceWorkspace] = useState(true);
  const [speedMode, setSpeedMode] = useState<'fast' | 'accurate'>('fast');
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<{ en: string; ar: string } | null>(null);
  const [result, setResult] = useState<ExtractedResult | null>(null);

  const cancelInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setLoading(false);
  }, []);

  const resetState = useCallback(() => {
    cancelInFlight();
    setDragging(false);
    setFileName('');
    setPreviewUrl(null);
    setImageBase64(null);
    setMimeType('image/png');
    setSizeBytes(0);
    setNotes('');
    setElapsedSec(0);
    setError(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [cancelInFlight]);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec((Date.now() - start) / 1000);
    }, 200);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    if (!open) {
      cancelInFlight();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (loading) cancelInFlight();
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelInFlight, loading, onClose, open]);

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setResult(null);

    const extOk = /\.(png|jpe?g|webp)$/i.test(file.name);
    if (!ALLOWED_TYPES.has(file.type) && !extOk) {
      setError({
        en: 'Please select a PNG, JPEG, or WebP circuit image.',
        ar: 'يرجى اختيار صورة دائرة بصيغة PNG أو JPEG أو WebP.',
      });
      return;
    }

    if (file.size > MAX_RAW_BYTES) {
      setError({
        en: 'Image file is too large (max 12 MB).',
        ar: 'حجم ملف الصورة كبير جدًا (الحد الأقصى 12 ميجابايت).',
      });
      return;
    }

    try {
      const prepared = await prepareImagePayload(file);
      if (prepared.sizeBytes > 6.8 * 1024 * 1024) {
        setError({
          en: 'Image is still too large after scaling. Try cropping the schematic.',
          ar: 'الصورة لا تزال كبيرة جدًا. جرّب قص منطقة الدائرة فقط.',
        });
        return;
      }
      setFileName(file.name);
      setPreviewUrl(prepared.dataUrl);
      setImageBase64(prepared.base64);
      setMimeType(prepared.mimeType);
      setSizeBytes(prepared.sizeBytes);
    } catch {
      setError({
        en: 'Could not read the selected image file.',
        ar: 'تعذرت قراءة ملف الصورة المختار.',
      });
    }
  }, []);

  const handleAnalyze = useCallback(async (overrideMode?: 'fast' | 'accurate') => {
    if (!imageBase64 || loading) return;
    const modeToUse = overrideMode ?? speedMode;
    if (overrideMode) setSpeedMode(overrideMode);
    setLoading(true);
    setError(null);
    setResult(null);

    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch('/api/ai/import-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64,
          mimeType,
          notes: notes.trim(),
          replaceWorkspace,
          model,
          speedMode: modeToUse,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError({
          en: data?.error?.message || `Failed to analyze image (HTTP ${res.status}).`,
          ar: data?.error?.messageAr || 'تعذر تحليل صورة الدائرة. يرجى المحاولة مرة أخرى.',
        });
        return;
      }

      if (!data?.circuitBlueprint) {
        setError({
          en: 'No valid circuit blueprint was returned.',
          ar: 'لم يتم إرجاع مخطط دائرة صالح من الصورة.',
        });
        return;
      }

      setResult({
        model: String(data.model ?? model),
        title: String(data.title ?? 'Imported Circuit'),
        summary: String(data.summary ?? ''),
        warnings: Array.isArray(data.warnings) ? data.warnings : [],
        elapsedMs: typeof data.elapsedMs === 'number' ? data.elapsedMs : undefined,
        circuitBlueprint: {
          ...data.circuitBlueprint,
          replaceWorkspace,
        },
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        if (timedOut) {
          setError({
            en: 'Analysis took too long and timed out. Try Fast mode or crop the schematic tightly.',
            ar: 'استغرق التحليل وقتًا طويلًا. جرّب الوضع السريع أو قص الصورة على الدائرة فقط.',
          });
        }
        return;
      }
      setError({
        en: 'Could not reach the server to analyze the image.',
        ar: 'تعذر الاتصال بالخادم لتحليل الصورة. تحقق من الاتصال.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  }, [imageBase64, loading, mimeType, model, notes, replaceWorkspace, speedMode]);

  const handleInsert = useCallback(() => {
    if (!result) return;
    onInsertBlueprint(result.title, {
      ...result.circuitBlueprint,
      replaceWorkspace,
    });
    resetState();
    onClose();
  }, [onClose, onInsertBlueprint, replaceWorkspace, resetState, result]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-png-modal-title"
      data-testid="import-png-modal"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-lg border border-[#223252] bg-[#0c1322] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1c2b47] bg-[#0a101d]">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
              <ImageUp className="w-4 h-4" />
            </span>
            <div>
              <h2 id="import-png-modal-title" className="text-sm font-semibold text-slate-100">
                Import Circuit Image (PNG) · إدخال دائرة من صورة
              </h2>
              <p className="text-[11px] text-slate-400">
                Upload a schematic PNG and convert it into a live, wired simulation
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Close import dialog"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto lab-scroll p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            data-testid="import-png-file-input"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />

          {/* Drop zone or preview */}
          {!previewUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                dragging
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-[#253657] bg-[#080d18] hover:border-cyan-400/50 hover:bg-[#0d172a]'
              }`}
            >
              <Upload className="w-8 h-8 mx-auto mb-3 text-cyan-400" />
              <p className="text-sm font-medium text-slate-100">
                Drop your circuit PNG here, or click to browse
              </p>
              <p className="text-xs text-slate-400 mt-1" dir="rtl">
                اسحب صورة الدائرة (PNG / JPG / WebP) هنا أو اضغط لاختيارها من جهازك
              </p>
              <p className="text-[10.5px] font-mono text-slate-500 mt-3">
                Supports ELECTRO LAB exports, textbook schematics &amp; clear hand drawings
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-[#1c2b47] bg-[#080d18] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#1c2b47] bg-[#0a111f]">
                <div className="min-w-0 flex items-center gap-2 text-xs">
                  <span className="truncate font-medium text-slate-200">{fileName}</span>
                  <span className="font-mono text-[10.5px] text-slate-500 shrink-0">
                    {formatBytes(sizeBytes)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => resetState()}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-cyan-200 hover:bg-[#142038] disabled:opacity-40 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Change Image
                </button>
              </div>
              <div className="p-3 flex items-center justify-center max-h-56 overflow-hidden bg-[#060a13]">
                <img
                  src={previewUrl}
                  alt="Uploaded circuit schematic preview"
                  className="max-h-52 max-w-full object-contain rounded"
                />
              </div>
            </div>
          )}

          {/* Optional notes + workspace mode */}
          {previewUrl && !result && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="import-png-notes"
                  className="block text-[11.5px] font-medium text-slate-300 mb-1"
                >
                  Optional notes · ملاحظات اختيارية (لو في قيم غير واضحة)
                </label>
                <input
                  id="import-png-notes"
                  type="text"
                  value={notes}
                  disabled={loading}
                  onChange={(e) => setNotes(e.target.value)}
                  dir="auto"
                  placeholder="مثال: بطارية 9 فولت ومقاومة 330 أوم وليد أحمر..."
                  className="w-full rounded-md border border-[#1c2b47] bg-[#080d18] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
                />
              </div>

              {/* Speed vs Accuracy mode */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#1c2b47] bg-[#080d18] px-3 py-2">
                <span className="text-[11.5px] font-medium text-slate-300">
                  Extraction Mode · وضع التحليل
                </span>
                <div className="flex items-center gap-1 p-0.5 rounded bg-[#0c1322] border border-[#1c2b47]">
                  <button
                    type="button"
                    data-testid="import-mode-fast"
                    disabled={loading}
                    onClick={() => setSpeedMode('fast')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                      speedMode === 'fast'
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    Fast · سريع
                  </button>
                  <button
                    type="button"
                    data-testid="import-mode-accurate"
                    disabled={loading}
                    onClick={() => setSpeedMode('accurate')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                      speedMode === 'accurate'
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    Accurate · أدق
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={replaceWorkspace}
                  disabled={loading}
                  onChange={(e) => setReplaceWorkspace(e.target.checked)}
                  className="rounded border-[#2a3f66] bg-[#080d18] text-cyan-400 focus:ring-cyan-400"
                />
                <span>
                  Replace current workspace{' '}
                  <span className="text-slate-500">· استبدال الدائرة الحالية</span>
                </span>
              </label>

              {loading && (
                <div className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-cyan-200">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Reading components &amp; wires... · جاري قراءة الدائرة</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-cyan-300 shrink-0">
                    {elapsedSec.toFixed(1)}s
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div
              role="alert"
              data-testid="import-png-error"
              className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs space-y-1"
            >
              <div className="flex items-center gap-1.5 font-medium text-rose-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{error.en}</span>
              </div>
              {error.ar && error.ar !== error.en && (
                <p className="text-[11px] text-rose-200/85" dir="rtl">
                  {error.ar}
                </p>
              )}
            </div>
          )}

          {/* Extracted schematic preview before insertion */}
          {result && (
            <div
              data-testid="import-png-result"
              className="rounded-lg border border-emerald-500/35 bg-[#08131d] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span dir="auto">{result.title}</span>
                  </div>
                  {result.summary && (
                    <p className="text-[11.5px] text-slate-300 mt-1" dir="auto">
                      {result.summary}
                    </p>
                  )}
                </div>
                <span
                  dir="ltr"
                  className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[10.5px] font-mono text-emerald-200 whitespace-nowrap shrink-0"
                >
                  {result.circuitBlueprint.components.length} parts ·{' '}
                  {result.circuitBlueprint.wires.length} wires ·{' '}
                  {result.circuitBlueprint.simMode.toUpperCase()}
                  {result.elapsedMs !== undefined ? ` · ${(result.elapsedMs / 1000).toFixed(1)}s` : ''}
                </span>
              </div>

              {result.warnings.length > 0 && (
                <div className="rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 space-y-0.5">
                  {result.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0 text-amber-300" />
                      <span dir="auto">{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3 text-[11px]">
                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                    Components ({result.circuitBlueprint.components.length})
                  </div>
                  <div className="max-h-44 overflow-y-auto lab-scroll space-y-1 pr-1">
                    {result.circuitBlueprint.components.map((c) => {
                      const propsStr = (c.props ?? [])
                        .map((p) => `${p.key}=${String(p.value)}`)
                        .join(', ');
                      return (
                        <div
                          key={c.ref}
                          dir="ltr"
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0c1829] border border-[#1a2c4a]"
                        >
                          <span className="font-mono text-cyan-300">
                            {c.label || c.ref}
                          </span>
                          <span className="text-slate-300 truncate">
                            {c.type}
                            {propsStr ? ` · ${propsStr}` : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                    Wires ({result.circuitBlueprint.wires.length})
                  </div>
                  <div className="max-h-44 overflow-y-auto lab-scroll space-y-1 pr-1">
                    {result.circuitBlueprint.wires.map((w, idx) => (
                      <div
                        key={idx}
                        dir="ltr"
                        className="px-2 py-1 rounded bg-[#0c1829] border border-[#1a2c4a] font-mono text-[10.5px] text-slate-300"
                      >
                        {w.fromRef}.{w.fromTerminal} → {w.toRef}.{w.toTerminal}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={replaceWorkspace}
                  onChange={(e) => setReplaceWorkspace(e.target.checked)}
                  className="rounded border-[#2a3f66] bg-[#080d18] text-cyan-400 focus:ring-cyan-400"
                />
                <span>
                  Replace current workspace{' '}
                  <span className="text-slate-500">· استبدال الدائرة الحالية</span>
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-[#1c2b47] bg-[#0a101d]">
          <button
            type="button"
            onClick={() => {
              if (loading) cancelInFlight();
              else onClose();
            }}
            className="px-3 py-1.5 rounded-md border border-[#1c2b47] text-xs font-medium text-slate-300 hover:bg-[#142038]"
          >
            {loading ? 'Stop · إيقاف' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2">
            {result ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleAnalyze('accurate')}
                  className="px-3 py-1.5 rounded-md border border-[#1c2b47] text-xs font-medium text-slate-300 hover:bg-[#142038]"
                >
                  Re-analyze (Accurate)
                </button>
                <button
                  type="button"
                  data-testid="insert-imported-circuit-btn"
                  onClick={handleInsert}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-emerald-500 border border-emerald-400 text-[#03130f] text-xs font-semibold hover:bg-emerald-400 transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Insert into Workspace · إدخال الدائرة
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="analyze-png-btn"
                disabled={!imageBase64 || loading}
                onClick={() => void handleAnalyze()}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-cyan-500 border border-cyan-400 text-[#04101f] text-xs font-semibold hover:bg-cyan-400 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Extracting ({elapsedSec.toFixed(1)}s)...
                  </>
                ) : (
                  <>
                    {speedMode === 'fast' ? (
                      <Zap className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Extract Circuit · استخراج الدائرة
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FolderPlus, ImageDown, Save } from 'lucide-react';

interface SaveMenuProps {
  hasComponents: boolean;
  onSaveToProjects: () => void;
  onSaveAsPng: () => void;
  /** Render compact icon-only button for small mobile screens */
  compact?: boolean;
}

export const SaveMenu: React.FC<SaveMenuProps> = ({
  hasComponents,
  onSaveToProjects,
  onSaveAsPng,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={compact ? 'relative sm:hidden' : 'relative'}>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Save options"
          aria-haspopup="menu"
          aria-expanded={open}
          title="Save to Projects or as PNG"
          className={`p-2 rounded-md border transition-colors ${
            open
              ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
              : 'border-[#1c2b47] text-slate-300 hover:text-cyan-300'
          }`}
        >
          <Save className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="button"
          data-testid="save-menu-trigger"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          title="Save to your projects or download as PNG"
          className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            open
              ? 'bg-[#142038] text-cyan-200'
              : 'text-slate-300 hover:text-cyan-300'
          }`}
        >
          <Save className="w-3.5 h-3.5" />
          Save
          <ChevronDown
            className={`w-3 h-3 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {open && (
        <div
          role="menu"
          data-testid={compact ? 'save-menu-mobile' : 'save-menu-dropdown'}
          className={`absolute top-full mt-2 z-50 w-64 rounded-lg border border-[#223252] bg-[#0c1322] shadow-2xl overflow-hidden ${
            compact ? 'right-0' : 'left-1/2 -translate-x-1/2'
          }`}
        >
          <div className="px-3 py-2 border-b border-[#1c2b47] bg-[#0a101d] flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
            <span>Save As · خيارات الحفظ</span>
          </div>

          <div className="p-1.5 space-y-1">
            <button
              type="button"
              role="menuitem"
              data-testid="save-option-projects"
              onClick={() => {
                setOpen(false);
                onSaveToProjects();
              }}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-left hover:bg-[#142038] transition-colors group"
            >
              <span className="mt-0.5 p-1.5 rounded bg-emerald-500/12 border border-emerald-400/30 text-emerald-300 shrink-0">
                <FolderPlus className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 group-hover:text-emerald-200">
                    Save to Projects
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">Ctrl+S</span>
                </div>
                <div className="text-[10.5px] text-slate-400" dir="rtl">
                  حفظ داخل قائمة مشاريعك
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="save-option-png"
              onClick={() => {
                setOpen(false);
                onSaveAsPng();
              }}
              disabled={!hasComponents}
              className="w-full flex items-start gap-2.5 px-2.5 py-2 rounded-md text-left hover:bg-[#142038] disabled:opacity-45 disabled:hover:bg-transparent transition-colors group"
            >
              <span className="mt-0.5 p-1.5 rounded bg-cyan-500/12 border border-cyan-400/30 text-cyan-300 shrink-0">
                <ImageDown className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100 group-hover:text-cyan-200">
                    Save as PNG
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">2× HD</span>
                </div>
                <div className="text-[10.5px] text-slate-400" dir="rtl">
                  {hasComponents
                    ? 'تحميل صورة عالية الدقة للدائرة'
                    : 'أضف مكونات أولاً لتصدير الصورة'}
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

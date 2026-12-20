import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FilePlus2,
  FolderOpen,
  Save,
  Trash2,
} from 'lucide-react';
import type { SavedProject } from '../engine/types';

interface SavedProjectsDropdownProps {
  currentProjectId: string;
  currentProjectName: string;
  componentCount: number;
  savedProjects: SavedProject[];
  onNewProject: () => void;
  onQuickSave: () => void;
  onLoadProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onOpenFullModal: () => void;
}

export const SavedProjectsDropdown: React.FC<SavedProjectsDropdownProps> = ({
  currentProjectId,
  currentProjectName,
  componentCount,
  savedProjects,
  onNewProject,
  onQuickSave,
  onLoadProject,
  onDeleteProject,
  onOpenFullModal,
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
    <div ref={containerRef} className="relative hidden md:block">
      <button
        type="button"
        data-testid="saved-projects-dropdown-trigger"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Switch saved project or create new project"
        className="flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#1c2b47] bg-[#0c1322] hover:border-cyan-400/50 text-xs text-slate-200 transition-colors max-w-[280px]"
      >
        <FolderOpen className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
        <span className="truncate font-medium" dir="auto">
          {currentProjectName}
        </span>
        <span className="text-slate-600 shrink-0">·</span>
        <span className="font-mono text-[10.5px] tabular-nums text-slate-400 shrink-0">
          {componentCount} parts
        </span>
        <span className="ml-0.5 px-1.5 py-0.5 rounded bg-[#142038] text-[10px] font-mono tabular-nums text-cyan-300 shrink-0">
          {savedProjects.length}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          data-testid="saved-projects-dropdown-menu"
          className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-50 w-80 max-w-[92vw] rounded-lg border border-[#223252] bg-[#0c1322] shadow-2xl overflow-hidden"
        >
          {/* Quick actions */}
          <div className="flex items-center gap-1.5 p-2 border-b border-[#1c2b47] bg-[#0a101d]">
            <button
              type="button"
              onClick={() => {
                onNewProject();
                setOpen(false);
              }}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-cyan-500/15 border border-cyan-400/45 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              New Project
            </button>
            <button
              type="button"
              onClick={() => {
                onQuickSave();
              }}
              className="flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-[#1c2b47] bg-[#111b30] text-[11px] font-medium text-slate-200 hover:border-cyan-400/40 transition-colors whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" />
              Save
            </button>
          </div>

          {/* Saved projects list */}
          <div className="px-2.5 pt-2 pb-1 flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
            <span>Saved Projects · المشاريع المحفوظة</span>
            <span className="font-mono tabular-nums text-cyan-300">{savedProjects.length}</span>
          </div>

          <div className="max-h-60 overflow-y-auto lab-scroll divide-y divide-[#17233b]">
            {savedProjects.length === 0 ? (
              <div className="px-3.5 py-5 text-center space-y-1">
                <p className="text-[11.5px] text-slate-300">No saved projects yet</p>
                <p className="text-[10.5px] text-slate-500" dir="rtl">
                  اضغط <span className="text-emerald-300 font-medium">Save</span> لحفظ مشروعك الحالي في القائمة
                </p>
              </div>
            ) : (
              savedProjects.map((proj) => {
                const isActive = proj.id === currentProjectId;
                return (
                  <div
                    key={proj.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                      isActive ? 'bg-cyan-500/10' : 'hover:bg-[#111c32]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadProject(proj);
                        setOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left flex items-start gap-2"
                    >
                      <span className="mt-0.5 w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                        {isActive && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-medium truncate ${
                            isActive ? 'text-cyan-200' : 'text-slate-100'
                          }`}
                          dir="auto"
                        >
                          {proj.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {proj.circuit.components.length} parts · {proj.circuit.wires.length} wires ·{' '}
                          {new Date(proj.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProject(proj.id);
                      }}
                      aria-label={`Delete project ${proj.name}`}
                      title="Delete project"
                      className="p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer link to full manager & examples */}
          <div className="p-1.5 border-t border-[#1c2b47] bg-[#0a101d]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenFullModal();
              }}
              className="w-full py-1.5 rounded text-[11px] font-medium text-slate-300 hover:text-cyan-200 hover:bg-[#142038] transition-colors"
            >
              Manage all & Examples · إدارة المشاريع والأمثلة
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

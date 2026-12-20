import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { EXAMPLE_PROJECTS } from '../engine/storage';
import type { SavedProject } from '../engine/types';

interface ProjectsModalProps {
  open: boolean;
  currentProjectId: string;
  currentName: string;
  savedProjects: SavedProject[];
  onClose: () => void;
  onNewProject: () => void;
  onSaveProject: (name: string, saveAsNew: boolean) => void;
  onLoadProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => boolean;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  open,
  currentProjectId,
  currentName,
  savedProjects,
  onClose,
  onNewProject,
  onSaveProject,
  onLoadProject,
  onDeleteProject,
  onExportJson,
  onImportJson,
}) => {
  const [nameInput, setNameInput] = useState(currentName);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setNameInput(currentName);
      setImportError(null);
    }
  }, [open, currentName]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      if (!ok) {
        setImportError('Invalid ELECTRO LAB JSON project file.');
      } else {
        setImportError(null);
        onClose();
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="projects-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-lg border border-[#223252] bg-[#0c1322] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1c2b47]">
          <h2 id="projects-modal-title" className="text-sm font-semibold text-slate-100">
            Projects & Saved Circuits · المشاريع المحفوظة
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects dialog"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto lab-scroll p-5 space-y-6">
          {/* Save & File Actions */}
          <div className="space-y-3">
            <label htmlFor="project-name-input" className="block text-xs font-medium text-slate-300">
              Current Project Name · اسم المشروع الحالي
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                id="project-name-input"
                type="text"
                dir="auto"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="My Circuit"
                className="flex-1 min-w-[180px] rounded-md border border-[#1c2b47] bg-[#080d18] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveProject(nameInput.trim() || 'Untitled Circuit', false);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-cyan-500/20 border border-cyan-400/50 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30 transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveProject(nameInput.trim() || 'Untitled Circuit', true);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#1c2b47] bg-[#111b30] text-xs font-medium text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                Save Copy
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onNewProject();
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500/15 border border-emerald-400/45 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                New Project
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#1c2b47] bg-[#0f1729] text-xs text-slate-200 hover:border-cyan-400/40"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#1c2b47] bg-[#0f1729] text-xs text-slate-200 hover:border-cyan-400/40"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
            {importError && <p className="text-xs text-rose-300">{importError}</p>}
          </div>

          {/* Saved LocalStorage Projects */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              Saved Projects · المشاريع المحفوظة ({savedProjects.length})
            </h3>
            {savedProjects.length === 0 ? (
              <div className="rounded-md border border-[#1c2b47] bg-[#080d18] px-4 py-4 text-xs text-slate-400">
                No saved projects yet. Click Save above to store circuits in your browser.
              </div>
            ) : (
              <div className="divide-y divide-[#1c2b47] rounded-md border border-[#1c2b47] bg-[#080d18]">
                {savedProjects.map((proj) => {
                  const isActive = proj.id === currentProjectId;
                  return (
                    <div
                      key={proj.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                        isActive ? 'bg-cyan-500/10' : 'hover:bg-[#0f1729]/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-slate-100 truncate" dir="auto">
                            {proj.name}
                          </span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-[9.5px] font-medium text-cyan-200 shrink-0">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {proj.circuit.components.length} parts · {proj.circuit.wires.length} wires ·{' '}
                          {new Date(proj.updatedAt).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadProject(proj);
                            onClose();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-400/40 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25"
                        >
                          <FolderOpen className="w-3 h-3" />
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProject(proj.id)}
                          aria-label={`Delete project ${proj.name}`}
                          className="p-1.5 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Built-in Example Circuits */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">
              Example Circuits
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXAMPLE_PROJECTS.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    onLoadProject(ex);
                    onClose();
                  }}
                  className="text-left rounded-md border border-[#1c2b47] bg-[#0f1729] px-3.5 py-2.5 hover:border-cyan-400/50 hover:bg-[#131f36] transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-100">{ex.name}</div>
                  <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                    {ex.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

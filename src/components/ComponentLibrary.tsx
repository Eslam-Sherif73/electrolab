import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import {
  COMPONENT_CATEGORIES,
  COMPONENT_COUNTS,
  COMPONENT_LIST,
  SUPPORT_TIER_META,
} from '../engine/components';
import type {
  ComponentCategory,
  ComponentDefinition,
  ComponentType,
  SimulationSupport,
} from '../engine/types';
import { ComponentThumbnail } from './ComponentSymbol';

interface ComponentLibraryProps {
  onAddComponent: (type: ComponentType) => void;
  onCloseMobile?: () => void;
}

const SUPPORT_DOT: Record<SimulationSupport, string> = {
  full: 'bg-emerald-400',
  partial: 'bg-amber-400',
  planned: 'bg-slate-500',
};

export const ComponentLibrary: React.FC<ComponentLibraryProps> = ({
  onAddComponent,
  onCloseMobile,
}) => {
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | SimulationSupport>('all');
  const [collapsed, setCollapsed] = useState<Partial<Record<ComponentCategory, boolean>>>({});

  const toggleSection = (catId: ComponentCategory) => {
    setCollapsed((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMPONENT_CATEGORIES.map((cat) => {
      const items = COMPONENT_LIST.filter((def) => {
        if (def.category !== cat.id) return false;
        if (tierFilter !== 'all' && def.support !== tierFilter) return false;
        if (!q) return true;
        return (
          def.name.toLowerCase().includes(q) ||
          def.nameAr.toLowerCase().includes(q) ||
          def.shortName.toLowerCase().includes(q) ||
          def.prefix.toLowerCase().includes(q) ||
          def.type.toLowerCase().includes(q)
        );
      });
      return { cat, items };
    }).filter((g) => g.items.length > 0);
  }, [query, tierFilter]);

  const totalMatches = grouped.reduce((acc, g) => acc + g.items.length, 0);

  const handleDragStart = (e: React.DragEvent<HTMLButtonElement>, type: ComponentType) => {
    e.dataTransfer.setData('application/x-electrolab-component', type);
    e.dataTransfer.setData('text/plain', type);
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside
      aria-label="Components Library"
      className="flex flex-col h-full w-full bg-[#0c1322] border-r border-[#1c2b47] select-none"
    >
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#1c2b47]">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-100">
            Components · {COMPONENT_COUNTS.total}
          </h2>
          <p className="text-[10.5px] text-slate-400 tabular-nums">
            <span className="text-emerald-400">{COMPONENT_COUNTS.full}</span> full ·{' '}
            <span className="text-amber-300">{COMPONENT_COUNTS.partial}</span> partial ·{' '}
            <span className="text-slate-400">{COMPONENT_COUNTS.planned}</span> planned
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close components library"
            className="lg:hidden p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800/60"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="px-2.5 pt-2.5 pb-2 space-y-2 border-b border-[#1c2b47]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالعربية أو English..."
            aria-label="Search components in Arabic or English"
            className="w-full rounded-md border border-[#1c2b47] bg-[#080d18] pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Simulation tier filter */}
        <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-md bg-[#080d18] border border-[#1c2b47]">
          {([
            ['all', 'الكل'],
            ['full', 'كامل'],
            ['partial', 'جزئي'],
            ['planned', 'تطوير'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTierFilter(key)}
              className={`py-1 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap ${
                tierFilter === key
                  ? 'bg-[#172540] text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto lab-scroll px-2.5 py-2">
        {grouped.map(({ cat, items }) => {
          const isOpen = query.trim().length > 0 || !collapsed[cat.id];
          return (
            <div key={cat.id} className="mb-2.5">
              <button
                type="button"
                onClick={() => toggleSection(cat.id)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-1 px-1 py-1.5 rounded text-left hover:bg-[#111c32] transition-colors"
              >
                <div className="flex items-center gap-1 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-200 truncate" dir="rtl">
                      {cat.nameAr}
                    </div>
                    <div className="text-[9.5px] text-slate-500 truncate">
                      {cat.nameEn}
                    </div>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono tabular-nums text-slate-500 shrink-0">
                  {items.length}
                </span>
              </button>

              {isOpen && (
                <div className="grid grid-cols-2 gap-1.5 mt-1">
                  {items.map((def: ComponentDefinition) => {
                    const tierMeta = SUPPORT_TIER_META[def.support];
                    return (
                      <button
                        key={def.type}
                        type="button"
                        draggable
                        onDragStart={(e) => handleDragStart(e, def.type)}
                        onClick={() => onAddComponent(def.type)}
                        title={`${def.nameAr} (${def.name}) — ${tierMeta.labelAr}\n${def.description}`}
                        className={`relative group flex flex-col items-center gap-0.5 rounded-md border px-1.5 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-grab active:cursor-grabbing ${
                          def.support === 'planned'
                            ? 'border-[#19243a] bg-[#0a101c] opacity-75 hover:border-slate-500/50'
                            : 'border-[#1c2b47] bg-[#0f1729] hover:border-cyan-400/60 hover:bg-[#142038]'
                        }`}
                      >
                        {/* Small honest support tier indicator in corner */}
                        <span
                          aria-label={tierMeta.labelEn}
                          title={`${tierMeta.labelAr} · ${tierMeta.labelEn}`}
                          className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${SUPPORT_DOT[def.support]}`}
                        />
                        <div className="flex items-center justify-center h-7 w-full">
                          <ComponentThumbnail type={def.type} />
                        </div>
                        <span className="text-[10.5px] font-medium text-slate-100 leading-tight truncate w-full group-hover:text-cyan-200">
                          {def.shortName}
                        </span>
                        <span className="text-[9.5px] text-slate-400 leading-tight truncate w-full" dir="rtl">
                          {def.nameAr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {totalMatches === 0 && (
          <div className="py-10 text-center">
            <p className="text-xs text-slate-400">لا توجد نتائج مطابقة لـ “{query}”.</p>
          </div>
        )}
      </div>

      {/* Quiet legend footer */}
      <div className="px-3 py-1.5 border-t border-[#1c2b47] flex items-center justify-between text-[10px] text-slate-400">
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          كامل
        </span>
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          جزئي
        </span>
        <span className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
          قيد التطوير
        </span>
      </div>
    </aside>
  );
};

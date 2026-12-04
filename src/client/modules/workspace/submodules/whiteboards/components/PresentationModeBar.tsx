import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X, Download, Presentation } from 'lucide-react';
import { FrameInfo } from '../engine/whiteboardTypes';

interface PresentationModeBarProps {
  frames: FrameInfo[];
  currentIndex: number;
  onNavigate: (index: number) => void;
  onExportCurrentFrame: () => void;
  onExit: () => void;
}

export const PresentationModeBar: React.FC<PresentationModeBarProps> = ({
  frames,
  currentIndex,
  onNavigate,
  onExportCurrentFrame,
  onExit,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        if (currentIndex < frames.length - 1) onNavigate(currentIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentIndex > 0) onNavigate(currentIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentIndex, frames.length, onNavigate, onExit]);

  const current = frames[currentIndex];

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white backdrop-blur-xl border border-slate-700 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center gap-3 animate-fadeIn">
      <div className="flex items-center gap-2 pr-2 border-r border-slate-700">
        <Presentation className="w-4 h-4 text-purple-400" />
        <div className="text-xs font-extrabold max-w-[180px] truncate">
          {current?.title || 'Presentación'}
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          {currentIndex + 1} / {frames.length}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={currentIndex <= 0}
          onClick={() => onNavigate(currentIndex - 1)}
          className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
          title="Slide anterior (←)"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          disabled={currentIndex >= frames.length - 1}
          onClick={() => onNavigate(currentIndex + 1)}
          className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
          title="Slide siguiente (→)"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={onExportCurrentFrame}
        className="px-2.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        title="Exportar este Frame como PNG"
      >
        <Download className="w-3.5 h-3.5" />
        <span>PNG</span>
      </button>

      <button
        type="button"
        onClick={onExit}
        className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        title="Salir de presentación (Esc)"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

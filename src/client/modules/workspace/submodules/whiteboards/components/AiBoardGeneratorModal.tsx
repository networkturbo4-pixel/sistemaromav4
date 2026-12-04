import React, { useState } from 'react';
import { Sparkles, X, GitBranch, Workflow, StickyNote, Route, Loader2 } from 'lucide-react';
import { AiBoardBlueprint } from '../engine/whiteboardTypes';

interface AiBoardGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (prompt: string, mode: 'mindmap' | 'flowchart' | 'brainstorm' | 'journey') => Promise<AiBoardBlueprint | null>;
}

const MODES = [
  { id: 'mindmap' as const, label: 'Mapa Mental', desc: 'Idea central y ramas conectadas', icon: GitBranch },
  { id: 'flowchart' as const, label: 'Flujograma', desc: 'Pasos, procesos y decisiones', icon: Workflow },
  { id: 'brainstorm' as const, label: 'Lluvia de Ideas', desc: 'Cuadrícula de post-its agrupados', icon: StickyNote },
  { id: 'journey' as const, label: 'User Journey', desc: 'Etapas del cliente paso a paso', icon: Route },
];

export const AiBoardGeneratorModal: React.FC<AiBoardGeneratorModalProps> = ({
  isOpen,
  onClose,
  onGenerate,
}) => {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'mindmap' | 'flowchart' | 'brainstorm' | 'journey'>('mindmap');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    try {
      const bp = await onGenerate(prompt.trim(), mode);
      if (bp) {
        setPrompt('');
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl animate-scaleUp">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-purple-50 dark:bg-purple-950 text-purple-600 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                ROMITA IA — Arquitecto de Pizarra
              </h3>
              <p className="text-xs text-slate-500">
                Genera diagramas, mapas mentales y lluvias de ideas al instante
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {MODES.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    mode === m.id
                      ? 'border-purple-500 bg-purple-50/70 dark:bg-purple-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-purple-300'
                  }`}
                >
                  <Icon className="w-4 h-4 text-purple-600 mb-1" />
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">{m.label}</div>
                  <div className="text-[10px] text-slate-500">{m.desc}</div>
                </button>
              );
            })}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              ¿Sobre qué tema o proyecto quieres construir?
            </label>
            <textarea
              autoFocus
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ej: Lanzamiento de campaña de branding para cafetería de especialidad en Lima..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50 cursor-pointer shadow-lg shadow-purple-500/20"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{loading ? 'Generando...' : 'Generar en el lienzo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

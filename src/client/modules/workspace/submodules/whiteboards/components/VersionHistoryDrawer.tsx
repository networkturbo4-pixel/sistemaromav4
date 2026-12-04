import React, { useState } from 'react';
import { History, Plus, RotateCcw, X } from 'lucide-react';
import { WhiteboardVersion } from '../../../../../../shared/types';

interface VersionHistoryDrawerProps {
  isOpen: boolean;
  versions: WhiteboardVersion[];
  onClose: () => void;
  onSaveSnapshot: (label: string) => Promise<void>;
  onRestoreVersion: (versionId: string) => Promise<void>;
}

export const VersionHistoryDrawer: React.FC<VersionHistoryDrawerProps> = ({
  isOpen,
  versions,
  onClose,
  onSaveSnapshot,
  onRestoreVersion,
}) => {
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSnapshot(label.trim() || `Versión ${versions.length + 1}`);
      setLabel('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="absolute top-4 right-4 bottom-24 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-2xl z-35 flex flex-col animate-fadeIn">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-3">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
          <History className="w-4 h-4 text-purple-600" />
          Historial de Versiones
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSave} className="flex items-center gap-1.5 mb-4">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nombre del snapshot..."
          className="flex-1 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="submit"
          disabled={saving}
          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Guardar</span>
        </button>
      </form>

      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
        {versions.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400">
            Aún no hay versiones guardadas. Crea un snapshot antes de hacer cambios grandes.
          </div>
        ) : (
          versions.map((v) => (
            <div
              key={v.id}
              className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-2"
            >
              {v.thumbnail && (
                <img
                  src={v.thumbnail}
                  alt={v.label}
                  className="w-full h-24 object-cover rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {v.label}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {v.createdByName || 'Usuario'} • {new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRestoreVersion(v.id)}
                  className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 hover:border-purple-500 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

import React from 'react';
import {
  Copy,
  Trash2,
  Lock,
  Unlock,
  ArrowUpToLine,
  ArrowDownToLine,
  Group,
  Ungroup,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  LayoutGrid,
  GitBranch,
  Pencil,
  ThumbsUp,
} from 'lucide-react';
import { ConnectorStyle, STICKY_COLORS, StickyColorOption } from '../engine/whiteboardTypes';

interface ContextualInspectorBarProps {
  selectedObject: any;
  isMultiSelection: boolean;
  isSticky: boolean;
  isConnector: boolean;
  isMindMap: boolean;
  isLocked: boolean;
  votingActive: boolean;
  objectVotesCount: number;
  onEditText: () => void;
  onChangeStickyColor: (opt: StickyColorOption) => void;
  onChangeFill: (color: string) => void;
  onChangeStroke: (color: string) => void;
  onChangeOpacity: (opacity: number) => void;
  onChangeConnectorStyle: (style: ConnectorStyle) => void;
  onToggleConnectorDashed: () => void;
  onAddMindMapBranch: () => void;
  onDuplicate: () => void;
  onToggleLock: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onAlign: (dir: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  onTidyUp: () => void;
  onCastVote: (delta: 1 | -1) => void;
  onDelete: () => void;
}

const QUICK_COLORS = ['#7c3aed', '#2563eb', '#059669', '#d97706', '#dc2626', '#db2777', '#0f172a', '#ffffff'];

export const ContextualInspectorBar: React.FC<ContextualInspectorBarProps> = ({
  selectedObject,
  isMultiSelection,
  isSticky,
  isConnector,
  isMindMap,
  isLocked,
  votingActive,
  objectVotesCount,
  onEditText,
  onChangeStickyColor,
  onChangeFill,
  onChangeStroke,
  onChangeOpacity,
  onChangeConnectorStyle,
  onToggleConnectorDashed,
  onAddMindMapBranch,
  onDuplicate,
  onToggleLock,
  onBringToFront,
  onSendToBack,
  onGroup,
  onUngroup,
  onAlign,
  onTidyUp,
  onCastVote,
  onDelete,
}) => {
  if (!selectedObject) return null;

  const isGroup = selectedObject.type === 'group' && !isSticky && !isConnector && !isMindMap;
  const currentOpacity = Math.round((selectedObject.opacity ?? 1) * 100);

  return (
    <div className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800/90 rounded-2xl px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5 max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar animate-fadeIn">
      {/* Editar texto en Sticky o MindMap */}
      {(isSticky || isMindMap) && (
        <>
          <button
            type="button"
            onClick={onEditText}
            className="px-2.5 py-1 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Editar</span>
          </button>
          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0" />
        </>
      )}

      {/* MindMap: Añadir rama */}
      {isMindMap && (
        <>
          <button
            type="button"
            onClick={onAddMindMapBranch}
            className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
            title="Añadir rama hija (Tab)"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>+ Rama (Tab)</span>
          </button>
          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0" />
        </>
      )}

      {/* Colores de Sticky */}
      {isSticky && (
        <div className="flex items-center gap-1 shrink-0">
          {STICKY_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeStickyColor(c)}
              className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 hover:scale-125 transition cursor-pointer"
              style={{ backgroundColor: c.bg }}
              title={c.name}
            />
          ))}
        </div>
      )}

      {/* Conector: estilo (recta / curva / codo) + punteado */}
      {isConnector && (
        <div className="flex items-center gap-1 shrink-0">
          {(['straight', 'curved', 'elbow'] as ConnectorStyle[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onChangeConnectorStyle(st)}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                selectedObject.wbConnector?.style === st
                  ? 'bg-purple-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {st === 'straight' ? 'Recta' : st === 'curved' ? 'Curva' : 'Ortogonal'}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleConnectorDashed}
            className={`px-2 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              selectedObject.wbConnector?.dashed
                ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            Punteada
          </button>
        </div>
      )}

      {/* Colores generales para formas / texto / trazos */}
      {!isSticky && !isConnector && !isMultiSelection && (
        <div className="flex items-center gap-1 shrink-0">
          {QUICK_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() =>
                selectedObject.type === 'path' || selectedObject.type === 'line'
                  ? onChangeStroke(hex)
                  : onChangeFill(hex)
              }
              className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 hover:scale-125 transition cursor-pointer"
              style={{ backgroundColor: hex }}
              title={`Color ${hex}`}
            />
          ))}
          <div className="flex items-center gap-1 ml-1 text-[10px] font-bold text-slate-400">
            <span>Op</span>
            <input
              type="range"
              min={15}
              max={100}
              value={currentOpacity}
              onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
              className="w-14 accent-purple-600 cursor-pointer"
              title="Opacidad"
            />
          </div>
        </div>
      )}

      {/* Selección múltiple: Alinear, Ordenar en cuadrícula y Agrupar */}
      {isMultiSelection && (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onAlign('left')}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Alinear a la izquierda"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlign('center')}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Centrar horizontalmente"
          >
            <AlignCenterHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAlign('right')}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Alinear a la derecha"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTidyUp}
            className="px-2 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 hover:bg-purple-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            title="Ordenar selección en cuadrícula (Tidy up)"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Ordenar</span>
          </button>
          <button
            type="button"
            onClick={onGroup}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Agrupar (Ctrl+G)"
          >
            <Group className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isGroup && (
        <button
          type="button"
          onClick={onUngroup}
          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          title="Desagrupar"
        >
          <Ungroup className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Votación por puntos si está activa */}
      {votingActive && !isMultiSelection && !isConnector && (
        <>
          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0" />
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onCastVote(1)}
              className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              title="Votar por este elemento"
            >
              <ThumbsUp className="w-3 h-3" />
              <span>+1 ({objectVotesCount})</span>
            </button>
            {objectVotesCount > 0 && (
              <button
                type="button"
                onClick={() => onCastVote(-1)}
                className="px-1.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
                title="Quitar mi voto"
              >
                -1
              </button>
            )}
          </div>
        </>
      )}

      <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0" />

      {/* Acciones universales: Capas, Duplicar, Bloquear, Eliminar */}
      {!isConnector && (
        <>
          <button
            type="button"
            onClick={onBringToFront}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            title="Traer al frente"
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onSendToBack}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            title="Enviar atrás"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            title="Duplicar (Ctrl+D)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLock}
            className={`p-1.5 rounded-lg cursor-pointer shrink-0 ${
              isLocked
                ? 'bg-amber-100 dark:bg-amber-950 text-amber-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={isLocked ? 'Desbloquear objeto' : 'Bloquear objeto'}
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
        title="Eliminar (Supr)"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

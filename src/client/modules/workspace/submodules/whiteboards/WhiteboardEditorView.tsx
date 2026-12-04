import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ensureFabricLoaded, ensureJsPdfLoaded } from '../../../../utils/externalScripts';
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Check,
  Share2,
  Download,
  Trash2,
  ZoomIn,
  ZoomOut,
  Hand,
  MousePointer,
  Pencil,
  Highlighter,
  Eraser,
  Type,
  StickyNote,
  Square,
  Circle,
  Triangle,
  MoveRight,
  Minus,
  Sparkles,
  Image as ImageIcon,
  Grid,
  ChevronDown,
  FileDown,
  FileCode,
  LayoutTemplate,
  Kanban,
  Columns,
  Layers,
  SmilePlus,
  HelpCircle,
  Keyboard,
  Laptop,
  Maximize,
  Diamond,
  X,
  MessageSquare,
  GitBranch,
  Presentation,
  History,
  Radio,
  Waypoints,
  Wifi,
  Eye,
} from 'lucide-react';
import {
  Whiteboard,
  WhiteboardComment,
  WhiteboardFolder,
  WhiteboardTimerState,
  WhiteboardVersion,
  WhiteboardVotingSession,
} from '../../../../../shared/types';
import { useApp } from '../../../../context/AppContext';
import { WhiteboardShareModal } from './WhiteboardShareModal';
import {
  ActiveTool,
  AiBoardBlueprint,
  BgType,
  ConnectorStyle,
  FrameInfo,
  ShapeFillMode,
  STICKY_COLORS,
  StickyColorOption,
} from './engine/whiteboardTypes';
import {
  addMindMapChildBranch,
  alignSelectedObjects,
  attachFrameContainment,
  attachSmartGuides,
  createMindMapNode,
  createRealFrame,
  createSmartConnector,
  drawInfiniteBackground,
  ensureObjectId,
  findObjectByWbId,
  focusOnBounds,
  generateWbId,
  getCanvasFrames,
  MinimapTransform,
  renderAiBlueprintOnCanvas,
  renderInteractiveMinimap,
  serializeCanvas,
  serializeObject,
  tidyUpSelectionGrid,
  toggleLockObject,
  updateConnectorsForObject,
} from './engine/canvasEngine';
import { useWhiteboardRealtime } from './hooks/useWhiteboardRealtime';
import { ContextualInspectorBar } from './components/ContextualInspectorBar';
import { CommentsOverlay } from './components/CommentsOverlay';
import { FacilitationToolsBar, LiveCursorsOverlay } from './components/FacilitationToolsBar';
import { PresentationModeBar } from './components/PresentationModeBar';
import { AiBoardGeneratorModal } from './components/AiBoardGeneratorModal';
import { VersionHistoryDrawer } from './components/VersionHistoryDrawer';

export { STICKY_COLORS };
export type { StickyColorOption };

// Parche preventivo para error de CanvasTextBaseline en Fabric 5.3.1
if (typeof window !== 'undefined' && typeof CanvasRenderingContext2D !== 'undefined') {
  try {
    const proto = CanvasRenderingContext2D.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'textBaseline');
    if (desc && desc.set) {
      Object.defineProperty(proto, 'textBaseline', {
        ...desc,
        set(val: string) {
          return desc.set!.call(this, val === 'alphabetical' ? 'alphabetic' : val);
        },
      });
    }
  } catch {}
}

interface WhiteboardEditorViewProps {
  whiteboardId: string;
  onBack?: () => void;
  folder?: WhiteboardFolder | null;
  publicToken?: string;
  guestName?: string;
  initialBoard?: Whiteboard | null;
  readOnly?: boolean;
}

interface StickerItem {
  id: string;
  label: string;
  emoji?: string;
  badge?: {
    text: string;
    bg: string;
    textColor: string;
    border: string;
  };
  category: 'reactions' | 'badges';
}

const STICKERS_CATALOG: StickerItem[] = [
  { id: 'fire', label: 'Fuego', emoji: '🔥', category: 'reactions' },
  { id: 'star', label: 'Estrella', emoji: '⭐', category: 'reactions' },
  { id: 'rocket', label: 'Cohete', emoji: '🚀', category: 'reactions' },
  { id: 'heart', label: 'Amor', emoji: '❤️', category: 'reactions' },
  { id: 'bulb', label: 'Idea', emoji: '💡', category: 'reactions' },
  { id: 'target', label: 'Objetivo', emoji: '🎯', category: 'reactions' },
  { id: 'check', label: 'Listo', emoji: '✅', category: 'reactions' },
  { id: 'party', label: 'Celebración', emoji: '🎉', category: 'reactions' },
  { id: 'pin', label: 'Fijar', emoji: '📌', category: 'reactions' },
  { id: 'warning', label: 'Atención', emoji: '⚠️', category: 'reactions' },
  { id: 'clap', label: 'Aplausos', emoji: '👏', category: 'reactions' },
  { id: 'lightning', label: 'Rápido', emoji: '⚡', category: 'reactions' },
  { id: 'gem', label: 'Calidad', emoji: '💎', category: 'reactions' },
  { id: 'chart', label: 'Métrica', emoji: '📈', category: 'reactions' },
  { id: 'trophy', label: 'Premio', emoji: '🏆', category: 'reactions' },
  { id: 'comment', label: 'Mensaje', emoji: '💬', category: 'reactions' },
  { id: 'eyes', label: 'Revisando', emoji: '👀', category: 'reactions' },
  { id: 'palette', label: 'Diseño', emoji: '🎨', category: 'reactions' },
  { id: 'crown', label: 'Destacado', emoji: '👑', category: 'reactions' },
  { id: 'clock', label: 'A tiempo', emoji: '⏰', category: 'reactions' },
  {
    id: 'b-approved',
    label: 'Aprobado',
    category: 'badges',
    badge: { text: '✓ APROBADO', bg: '#ecfdf5', textColor: '#047857', border: '#10b981' },
  },
  {
    id: 'b-urgent',
    label: 'Urgente',
    category: 'badges',
    badge: { text: '🔥 URGENTE', bg: '#fef2f2', textColor: '#b91c1c', border: '#ef4444' },
  },
  {
    id: 'b-review',
    label: 'En Revisión',
    category: 'badges',
    badge: { text: '⏳ EN REVISIÓN', bg: '#fffbeb', textColor: '#b45309', border: '#f59e0b' },
  },
  {
    id: 'b-draft',
    label: 'Borrador',
    category: 'badges',
    badge: { text: '✏️ BORRADOR', bg: '#f8fafc', textColor: '#475569', border: '#94a3b8' },
  },
  {
    id: 'b-idea',
    label: 'Idea Top',
    category: 'badges',
    badge: { text: '💡 IDEA TOP', bg: '#faf5ff', textColor: '#7e22ce', border: '#a855f7' },
  },
  {
    id: 'b-feedback',
    label: 'Feedback',
    category: 'badges',
    badge: { text: '💬 FEEDBACK', bg: '#eff6ff', textColor: '#1d4ed8', border: '#3b82f6' },
  },
];

interface ActiveInlineEditor {
  group: any;
  kind: 'sticky' | 'mindmap';
  text: string;
  color: StickyColorOption;
  screenX: number;
  screenY: number;
  width: number;
}

export const WhiteboardEditorView: React.FC<WhiteboardEditorViewProps> = ({
  whiteboardId,
  onBack,
  folder,
  publicToken,
  guestName,
  initialBoard,
  readOnly = false,
}) => {
  const { toast, apiFetch, user, token, resolvedTheme } = useApp();
  const isDark = resolvedTheme === 'dark';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapTransformRef = useRef<MinimapTransform | null>(null);
  const fabricCanvasRef = useRef<any>(null);
  const resizeHandlerRef = useRef<(() => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const clipboardRef = useRef<any>(null);

  // Refs para evitar closures obsoletos en listeners de Fabric
  const activeToolRef = useRef<ActiveTool>(readOnly ? 'pan' : 'select');
  const canvasBgRef = useRef<BgType>('dots');
  const solidBgColorRef = useRef<string>('#f8fafc');
  const isDarkRef = useRef<boolean>(isDark);
  const connectorSourceRef = useRef<any>(null);
  const isUndoRedoAction = useRef(false);
  const isRemoteAction = useRef(false);
  const autoSaveTimerRef = useRef<any>(null);

  // Datos de la pizarra
  const [board, setBoard] = useState<Whiteboard | null>(initialBoard || null);
  const [boardTitle, setBoardTitle] = useState(initialBoard?.title || 'Pizarra Creativa');
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  // Herramientas
  const [activeTool, setActiveTool] = useState<ActiveTool>(readOnly ? 'pan' : 'select');
  const [currentColor, setCurrentColor] = useState('#7c3aed');
  const [selectedStickyColor, setSelectedStickyColor] = useState<StickyColorOption>(STICKY_COLORS[0]);
  const [brushWidth] = useState(3);
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('soft');
  const [canvasBg, setCanvasBg] = useState<BgType>('dots');
  const [solidBgColor] = useState('#f8fafc');
  const [connectorSourceLabel, setConnectorSourceLabel] = useState<string | null>(null);

  // Menús, modales y paneles
  const [showBgDropdown, setShowBgDropdown] = useState(false);
  const [showShapesDropdown, setShowShapesDropdown] = useState(false);
  const [showFramesDropdown, setShowFramesDropdown] = useState(false);
  const [showExportDropdown, setShowExportDropdown] = useState(false);
  const [showTemplatesSidebar, setShowTemplatesSidebar] = useState(false);
  const [showStickersModal, setShowStickersModal] = useState(false);
  const [stickersCategory, setStickersCategory] = useState<'reactions' | 'badges'>('reactions');
  const [showStickyPalette, setShowStickyPalette] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showZoomDropdown, setShowZoomDropdown] = useState(false);
  const [showMinimap] = useState(true);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showVersionsDrawer, setShowVersionsDrawer] = useState(false);

  // Selección e inspector universal
  const [selectedObject, setSelectedObject] = useState<any | null>(null);
  const [selectionTick, setSelectionTick] = useState(0);
  const [inlineEditor, setInlineEditor] = useState<ActiveInlineEditor | null>(null);
  const [tempEditorText, setTempEditorText] = useState('');

  // Zoom, Viewport & Presentación
  const [zoomLevel, setZoomLevel] = useState(100);
  const [viewportTransform, setViewportTransform] = useState<number[]>([1, 0, 0, 1, 0, 0]);
  const prevToolBeforeSpace = useRef<ActiveTool>('select');
  const [presentationFrames, setPresentationFrames] = useState<FrameInfo[] | null>(null);
  const [presentationIndex, setPresentationIndex] = useState(0);

  // Comentarios, Versiones, Votación y Temporizador
  const [comments, setComments] = useState<WhiteboardComment[]>(initialBoard?.comments || []);
  const [showComments, setShowComments] = useState(true);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [pendingCommentPin, setPendingCommentPin] = useState<{ x: number; y: number } | null>(null);
  const [versions, setVersions] = useState<WhiteboardVersion[]>(initialBoard?.versions || []);
  const [votingSession, setVotingSession] = useState<WhiteboardVotingSession | null>(
    initialBoard?.votingSession || null
  );
  const [timerState, setTimerState] = useState<WhiteboardTimerState | null>(
    initialBoard?.timerState || null
  );

  // Guardado & Historial Undo/Redo
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyIndexRef = useRef(-1);

  useEffect(() => {
    activeToolRef.current = activeTool;
    if (activeTool !== 'connector') {
      connectorSourceRef.current = null;
      setConnectorSourceLabel(null);
    }
  }, [activeTool]);

  useEffect(() => {
    canvasBgRef.current = canvasBg;
    solidBgColorRef.current = solidBgColor;
    isDarkRef.current = isDark;
    fabricCanvasRef.current?.requestRenderAll();
    updateMinimap();
  }, [canvasBg, solidBgColor, isDark]);

  useEffect(() => {
    historyIndexRef.current = historyIndex;
  }, [historyIndex]);

  const effectiveUserId = user?.id || `guest-${guestName || 'anon'}`;
  const effectiveUserName = user?.name || guestName || 'Invitado';

  // =========================================================================
  // REALTIME COLLABORATION (WS con fallback automático a SSE + HTTP)
  // =========================================================================
  const applyRemoteCanvasOp = useCallback((op: any) => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || !op) return;

    isRemoteAction.current = true;
    try {
      if (op.kind === 'replace' && op.content) {
        const parsed = typeof op.content === 'string' ? JSON.parse(op.content) : op.content;
        canvas.loadFromJSON(parsed, () => {
          canvas.renderAll();
          updateMinimap();
          isRemoteAction.current = false;
        });
        return;
      }

      if (op.kind === 'clear') {
        canvas.clear();
        canvas.renderAll();
        updateMinimap();
        isRemoteAction.current = false;
        return;
      }

      if (op.kind === 'remove' && op.wbId) {
        const existing = findObjectByWbId(canvas, op.wbId);
        if (existing) {
          canvas.remove(existing);
          canvas.requestRenderAll();
          updateMinimap();
        }
        isRemoteAction.current = false;
        return;
      }

      if (op.kind === 'upsert' && op.payload) {
        fabric.util.enlivenObjects([op.payload], (enlivened: any[]) => {
          const obj = enlivened?.[0];
          if (obj) {
            if (obj.isSticky || obj.wbType === 'mindmap') {
              obj.set({ objectCaching: false });
              obj.getObjects?.().forEach((child: any) => child.set?.({ objectCaching: false }));
            }
            const existing = findObjectByWbId(canvas, op.wbId || obj.wbId);
            if (existing) {
              canvas.remove(existing);
            }
            canvas.add(obj);
            if (obj.isFrame || obj.wbType === 'frame') {
              canvas.sendToBack(obj);
            }
            canvas.requestRenderAll();
            updateMinimap();
          }
          isRemoteAction.current = false;
        });
        return;
      }
    } catch {
      isRemoteAction.current = false;
    }
    isRemoteAction.current = false;
  }, []);

  const realtime = useWhiteboardRealtime({
    boardId: board?.id || whiteboardId,
    publicToken,
    userId: effectiveUserId,
    userName: effectiveUserName,
    userAvatar: (user as any)?.avatar || '',
    role: readOnly ? 'viewer' : 'editor',
    authToken: token,
    enabled: Boolean(board?.id || whiteboardId),
    onRemoteCanvasOp: applyRemoteCanvasOp,
    onBringAll: (vpt, presenterName) => {
      const canvas = fabricCanvasRef.current;
      if (!canvas || !Array.isArray(vpt) || vpt.length !== 6) return;
      canvas.setViewportTransform(vpt);
      setViewportTransform([...vpt]);
      setZoomLevel(Math.round((vpt[0] || 1) * 100));
      canvas.requestRenderAll();
      updateMinimap();
      toast(`${presenterName} te llevó a su vista`, 'info');
    },
    onCommentsSync: (nextComments) => setComments(nextComments),
    onTimerSync: (nextTimer) => setTimerState(nextTimer),
    onVotingSync: (nextSession) => setVotingSession(nextSession),
  });

  // Follow mode: sync camera whenever followed participant updates viewport
  useEffect(() => {
    if (!realtime.followingClientId) return;
    const target = realtime.participants.find((p) => p.clientId === realtime.followingClientId);
    if (target?.viewport && target.viewport.length === 6 && fabricCanvasRef.current) {
      fabricCanvasRef.current.setViewportTransform([...target.viewport]);
      setViewportTransform([...target.viewport]);
      setZoomLevel(Math.round((target.viewport[0] || 1) * 100));
      fabricCanvasRef.current.requestRenderAll();
      updateMinimap();
    }
  }, [realtime.followingClientId, realtime.participants]);

  // Helpers de tipo de objeto
  const isStickyObject = useCallback((obj: any) => {
    if (!obj) return false;
    if (obj.isSticky) return true;
    if (obj.wbType === 'mindmap' || obj.wbType === 'connector') return false;
    if (obj.type === 'group' && obj.getObjects) {
      return obj.stickyText != null;
    }
    return false;
  }, []);

  const isMindMapObject = useCallback((obj: any) => obj?.wbType === 'mindmap', []);

  // Abrir editor inline para Sticky Note o Nodo de Mapa Mental
  const openInlineEditor = useCallback(
    (group: any) => {
      if (readOnly) return;
      const canvas = fabricCanvasRef.current;
      if (!canvas || !group) return;

      const isMM = group.wbType === 'mindmap';
      const objs = group.getObjects ? group.getObjects() : [];
      const textObj =
        group.stickyText ||
        objs.find((o: any) => o.type === 'textbox' || o.type === 'i-text' || o.type === 'text');
      const bgRect = group.stickyBg || objs.find((o: any) => o.type === 'rect');

      const currentText = textObj?.text || '';
      const currentBg = bgRect?.fill || selectedStickyColor.bg;
      const matchedColor = STICKY_COLORS.find((c) => c.bg === currentBg) || selectedStickyColor;
      const bound = group.getBoundingRect(true, true);

      setTempEditorText(
        currentText === 'Escribe tu nota aquí...' || currentText === 'Nueva rama...'
          ? ''
          : currentText
      );
      setInlineEditor({
        group,
        kind: isMM ? 'mindmap' : 'sticky',
        text: currentText,
        color: matchedColor,
        screenX: bound.left,
        screenY: bound.top,
        width: Math.max(210, bound.width),
      });
    },
    [readOnly, selectedStickyColor]
  );

  const updateStickyVisuals = useCallback((group: any, colorOpt: StickyColorOption) => {
    const canvas = fabricCanvasRef.current;
    if (!group || !canvas) return;

    const objs = group.getObjects ? group.getObjects() : [];
    const bgRect = group.stickyBg || objs.find((o: any) => o.type === 'rect');
    const stickyText =
      group.stickyText || objs.find((o: any) => o.type === 'textbox' || o.type === 'text');
    const tape = objs.find((o: any) => o !== bgRect && o !== stickyText);

    if (bgRect) bgRect.set({ fill: colorOpt.bg, stroke: colorOpt.border, objectCaching: false });
    if (stickyText) stickyText.set({ fill: colorOpt.text, objectCaching: false });
    if (tape && colorOpt.tape) tape.set({ fill: colorOpt.tape, objectCaching: false });

    group.set({ objectCaching: false, dirty: true });
    group.setCoords();
    canvas.requestRenderAll();
    realtime.sendCanvasOp({
      kind: 'upsert',
      wbId: ensureObjectId(group),
      payload: serializeObject(group),
    });
  }, [realtime]);

  const handleSaveInlineEditor = useCallback(
    (newText: string, colorOpt: StickyColorOption) => {
      if (!inlineEditor) return;
      const canvas = fabricCanvasRef.current;
      const group = inlineEditor.group;

      if (group && canvas) {
        const objs = group.getObjects ? group.getObjects() : [];
        const textObj =
          group.stickyText ||
          objs.find((o: any) => o.type === 'textbox' || o.type === 'i-text' || o.type === 'text');
        const bgRect = group.stickyBg || objs.find((o: any) => o.type === 'rect');
        const tape = objs.find((o: any) => o !== bgRect && o !== textObj);

        if (textObj) {
          textObj.set({
            text: newText.trim() === '' ? (inlineEditor.kind === 'mindmap' ? 'Idea' : 'Nota...') : newText,
            ...(inlineEditor.kind === 'sticky' ? { fill: colorOpt.text } : {}),
            objectCaching: false,
          });
          textObj.initDimensions?.();
        }
        if (inlineEditor.kind === 'sticky') {
          if (bgRect) bgRect.set({ fill: colorOpt.bg, stroke: colorOpt.border, objectCaching: false });
          if (tape && colorOpt.tape) tape.set({ fill: colorOpt.tape, objectCaching: false });
        }

        group.set({ objectCaching: false, dirty: true });
        group.setCoords();
        canvas.requestRenderAll();
        realtime.sendCanvasOp({
          kind: 'upsert',
          wbId: ensureObjectId(group),
          payload: serializeObject(group),
        });
        triggerAutoSave();
        pushHistoryState();
        updateMinimap();
      }
      setInlineEditor(null);
    },
    [inlineEditor, realtime]
  );

  // Minimapa interactivo
  const updateMinimap = useCallback(() => {
    if (!showMinimap) return;
    minimapTransformRef.current = renderInteractiveMinimap(
      fabricCanvasRef.current,
      minimapCanvasRef.current,
      isDarkRef.current
    );
  }, [showMinimap]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = fabricCanvasRef.current;
    const tr = minimapTransformRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!canvas || !tr) return;

    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const worldX = (clickX - tr.padX) / tr.scale + tr.minX;
    const worldY = (clickY - tr.padY) / tr.scale + tr.minY;

    const zoom = canvas.getZoom();
    const vpt = [...canvas.viewportTransform];
    vpt[4] = canvas.getWidth() / 2 - worldX * zoom;
    vpt[5] = canvas.getHeight() / 2 - worldY * zoom;
    canvas.setViewportTransform(vpt);
    setViewportTransform(vpt);
    canvas.requestRenderAll();
    updateMinimap();
  };

  // Cargar Pizarra
  const loadWhiteboard = useCallback(async () => {
    if (initialBoard) {
      setBoard(initialBoard);
      setBoardTitle(initialBoard.title);
      setComments(initialBoard.comments || []);
      setVersions(initialBoard.versions || []);
      setVotingSession(initialBoard.votingSession || null);
      setTimerState(initialBoard.timerState || null);
      initFabricCanvas(initialBoard.content);
      return;
    }
    try {
      const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}`);
      if (res && res.whiteboard) {
        setBoard(res.whiteboard);
        setBoardTitle(res.whiteboard.title);
        setComments(res.whiteboard.comments || []);
        setVersions(res.whiteboard.versions || []);
        setVotingSession(res.whiteboard.votingSession || null);
        setTimerState(res.whiteboard.timerState || null);
        initFabricCanvas(res.whiteboard.content);
      }
    } catch (err: any) {
      toast('Error al cargar la pizarra: ' + err.message, 'error');
    }
  }, [whiteboardId, initialBoard]);

  useEffect(() => {
    loadWhiteboard();
    return () => {
      if (resizeHandlerRef.current) {
        window.removeEventListener('resize', resizeHandlerRef.current);
        resizeHandlerRef.current = null;
      }
      if (fabricCanvasRef.current) {
        try {
          fabricCanvasRef.current.dispose();
        } catch {}
        fabricCanvasRef.current = null;
      }
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [loadWhiteboard]);

  // Inicializar Fabric Canvas con todas las capacidades Miro
  const initFabricCanvas = async (initialContent?: string) => {
    let fabric = (window as any).fabric;
    if (!fabric) {
      try {
        fabric = await ensureFabricLoaded();
      } catch {
        toast('No se pudo cargar el motor de pizarras (Fabric.js)', 'error');
        return;
      }
    }
    if (!fabric) return;

    const container = containerRef.current;
    if (!container) {
      setTimeout(() => initFabricCanvas(initialContent), 100);
      return;
    }

    if (fabricCanvasRef.current) {
      try {
        fabricCanvasRef.current.dispose();
      } catch {}
      fabricCanvasRef.current = null;
    }

    // Limpiar solo el canvas previo (manteniendo overlays de React intactos)
    const oldWrapper = container.querySelector('.canvas-container');
    if (oldWrapper) oldWrapper.remove();
    const oldRaw = container.querySelector('canvas[data-wb-main="1"]');
    if (oldRaw) oldRaw.remove();

    const canvasEl = document.createElement('canvas');
    canvasEl.setAttribute('data-wb-main', '1');
    canvasEl.className = 'touch-none';
    container.prepend(canvasEl);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const canvas = new fabric.Canvas(canvasEl, {
      width,
      height,
      selection: !readOnly,
      preserveObjectStacking: true,
      fireRightClick: true,
      stopContextMenu: true,
      renderOnAddRemove: true,
    });

    fabricCanvasRef.current = canvas;

    // 1. Fondo infinito sincronizado con zoom & pan
    canvas.on('before:render', () => {
      drawInfiniteBackground(canvas, canvasBgRef.current, solidBgColorRef.current, isDarkRef.current);
    });

    // 2. Smart Guides y Frames contenedores reales
    attachSmartGuides(canvas);
    attachFrameContainment(canvas, fabric);

    // 3. Cargar contenido inicial
    if (initialContent) {
      try {
        const json = typeof initialContent === 'string' ? JSON.parse(initialContent) : initialContent;
        isRemoteAction.current = true;
        canvas.loadFromJSON(json, () => {
          canvas.getObjects().forEach((o: any) => {
            ensureObjectId(o);
            if (o.isSticky || o.wbType === 'mindmap') {
              o.set({ objectCaching: false });
              o.getObjects?.().forEach((child: any) => child.set?.({ objectCaching: false }));
            }
            if (readOnly) {
              o.selectable = false;
              o.evented = false;
            }
          });
          canvas.renderAll();
          isRemoteAction.current = false;
          pushHistoryState();
          updateMinimap();
        });
      } catch {
        isRemoteAction.current = false;
      }
    } else {
      pushHistoryState();
      updateMinimap();
    }

    // 4. Eventos de modificación, conectores dinámicos y broadcast realtime
    canvas.on('object:moving', (e: any) => {
      if (e.target && e.target.wbType !== 'connector') {
        updateConnectorsForObject(canvas, fabric, e.target);
      }
    });

    canvas.on('object:scaling', (e: any) => {
      if (e.target && e.target.wbType !== 'connector') {
        updateConnectorsForObject(canvas, fabric, e.target);
      }
    });

    canvas.on('object:added', (e: any) => {
      const obj = e.target;
      if (obj) ensureObjectId(obj);
      if (!isUndoRedoAction.current && !isRemoteAction.current && !readOnly) {
        if (obj) {
          realtime.sendCanvasOp({
            kind: 'upsert',
            wbId: obj.wbId,
            payload: serializeObject(obj),
          });
        }
        triggerAutoSave();
        pushHistoryState();
        updateMinimap();
      }
    });

    canvas.on('object:modified', (e: any) => {
      const obj = e.target;
      if (obj && obj.wbType !== 'connector') {
        updateConnectorsForObject(canvas, fabric, obj);
      }
      if (!isUndoRedoAction.current && !isRemoteAction.current && !readOnly) {
        if (obj) {
          realtime.sendCanvasOp({
            kind: 'upsert',
            wbId: ensureObjectId(obj),
            payload: serializeObject(obj),
          });
        }
        triggerAutoSave();
        pushHistoryState();
        updateMinimap();
      }
    });

    canvas.on('object:removed', (e: any) => {
      const obj = e.target;
      if (!isUndoRedoAction.current && !isRemoteAction.current && !readOnly) {
        if (obj?.wbId) {
          realtime.sendCanvasOp({ kind: 'remove', wbId: obj.wbId });
        }
        triggerAutoSave();
        pushHistoryState();
        updateMinimap();
      }
    });

    // Doble clic: editar sticky o mindmap
    canvas.on('mouse:dblclick', (opt: any) => {
      const target = opt.target;
      if (!target || readOnly) return;
      if (isStickyObject(target) || isMindMapObject(target)) {
        openInlineEditor(target);
      }
    });

    // Selección -> inspector universal + presencia
    const syncSelection = () => {
      const active = canvas.getActiveObject();
      setSelectedObject(active || null);
      setSelectionTick((t) => t + 1);
      if (active) {
        const ids =
          active.type === 'activeSelection'
            ? active.getObjects().map((o: any) => ensureObjectId(o))
            : [ensureObjectId(active)];
        realtime.sendSelection(ids);
      } else {
        realtime.sendSelection([]);
      }
    };
    canvas.on('selection:created', syncSelection);
    canvas.on('selection:updated', syncSelection);
    canvas.on('selection:cleared', syncSelection);

    // Zoom & Pan (Mouse wheel + Trackpad)
    canvas.on('mouse:wheel', (opt: any) => {
      const evt = opt.e;
      evt.preventDefault();
      evt.stopPropagation();

      if (evt.ctrlKey || evt.metaKey) {
        const zoomDelta = Math.pow(0.994, evt.deltaY);
        let zoom = canvas.getZoom() * zoomDelta;
        zoom = Math.max(0.1, Math.min(5, zoom));
        canvas.zoomToPoint({ x: evt.offsetX, y: evt.offsetY }, zoom);
        setZoomLevel(Math.round(zoom * 100));
      } else {
        const vpt = canvas.viewportTransform;
        vpt[4] -= evt.deltaX;
        vpt[5] -= evt.deltaY;
        canvas.setViewportTransform(vpt);
      }
      const nextVpt = [...canvas.viewportTransform];
      setViewportTransform(nextVpt);
      realtime.sendViewport(nextVpt);
      canvas.requestRenderAll();
      updateMinimap();
    });

    // Mouse down / move / up: Pan, Eraser, Connector, Comment Pin & Live Cursor
    let isPanning = false;
    let lastPosX = 0;
    let lastPosY = 0;

    canvas.on('mouse:down', (opt: any) => {
      const evt = opt.e;
      const tool = activeToolRef.current;

      if (tool === 'pan' || readOnly || evt.altKey || evt.button === 1) {
        if (tool === 'comment' && !evt.altKey && evt.button !== 1) {
          // Allow commenting even in viewer mode
        } else {
          isPanning = true;
          canvas.selection = false;
          lastPosX = evt.clientX;
          lastPosY = evt.clientY;
          return;
        }
      }

      if (tool === 'comment') {
        const pointer = canvas.getPointer(evt);
        setPendingCommentPin({ x: pointer.x, y: pointer.y });
        setActiveTool(readOnly ? 'pan' : 'select');
        return;
      }

      if (tool === 'connector' && !readOnly) {
        const target = opt.target;
        if (target && target.wbType !== 'connector' && !target.isFrame) {
          if (!connectorSourceRef.current) {
            connectorSourceRef.current = target;
            setConnectorSourceLabel('Selecciona el nodo destino para conectar...');
          } else if (connectorSourceRef.current !== target) {
            createSmartConnector(canvas, fabric, connectorSourceRef.current, target, {
              style: 'curved',
              color: currentColor,
              strokeWidth: 2.5,
            });
            connectorSourceRef.current = null;
            setConnectorSourceLabel(null);
            setActiveTool('select');
            toast('Conector inteligente creado', 'success');
          }
        }
        return;
      }

      if (tool === 'eraser' && opt.target && !readOnly) {
        canvas.remove(opt.target);
        canvas.renderAll();
      }
    });

    canvas.on('mouse:move', (opt: any) => {
      const pointer = canvas.getPointer(opt.e);
      realtime.sendCursor(pointer.x, pointer.y);

      if (isPanning) {
        const evt = opt.e;
        const vpt = canvas.viewportTransform;
        vpt[4] += evt.clientX - lastPosX;
        vpt[5] += evt.clientY - lastPosY;
        lastPosX = evt.clientX;
        lastPosY = evt.clientY;
        canvas.setViewportTransform(vpt);
        setViewportTransform([...vpt]);
        canvas.requestRenderAll();
        updateMinimap();
      }
    });

    canvas.on('mouse:up', () => {
      if (isPanning) {
        isPanning = false;
        const vpt = [...canvas.viewportTransform];
        canvas.setViewportTransform(vpt);
        setViewportTransform(vpt);
        realtime.sendViewport(vpt);
        if (activeToolRef.current === 'select' && !readOnly) {
          canvas.selection = true;
        }
      }
    });

    if (resizeHandlerRef.current) {
      window.removeEventListener('resize', resizeHandlerRef.current);
      resizeHandlerRef.current = null;
    }

    const handleResize = () => {
      if (!containerRef.current || !canvas || fabricCanvasRef.current !== canvas || !canvas.lowerCanvasEl) {
        return;
      }
      try {
        canvas.setWidth(containerRef.current.clientWidth);
        canvas.setHeight(containerRef.current.clientHeight);
        canvas.renderAll();
        updateMinimap();
      } catch {}
    };
    resizeHandlerRef.current = handleResize;
    window.addEventListener('resize', handleResize);
  };

  // Actualizar modo de herramienta en Fabric
  useEffect(() => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric) return;

    canvas.isDrawingMode = false;
    canvas.selection = !readOnly && activeTool === 'select';
    canvas.defaultCursor = 'default';

    if (activeTool === 'pan' || readOnly) {
      canvas.defaultCursor = 'grab';
    } else if (activeTool === 'draw') {
      canvas.isDrawingMode = true;
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      canvas.freeDrawingBrush.color = currentColor;
      canvas.freeDrawingBrush.width = brushWidth;
    } else if (activeTool === 'highlighter') {
      canvas.isDrawingMode = true;
      canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
      const r = parseInt(currentColor.slice(1, 3) || 'ff', 16) || 250;
      const g = parseInt(currentColor.slice(3, 5) || 'cc', 16) || 204;
      const b = parseInt(currentColor.slice(5, 7) || '00', 16) || 21;
      canvas.freeDrawingBrush.color = `rgba(${r}, ${g}, ${b}, 0.35)`;
      canvas.freeDrawingBrush.width = 24;
    } else if (activeTool === 'eraser' || activeTool === 'connector' || activeTool === 'comment') {
      canvas.defaultCursor = 'crosshair';
    }
  }, [activeTool, currentColor, brushWidth, readOnly]);

  const getCanvasCenter = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return { x: 400, y: 300 };
    const zoom = canvas.getZoom();
    const vpt = canvas.viewportTransform;
    return {
      x: (canvas.getWidth() / 2 - vpt[4]) / zoom,
      y: (canvas.getHeight() / 2 - vpt[5]) / zoom,
    };
  };

  // =========================================================================
  // PORTAPAPELES DEL SISTEMA (PEGAR IMÁGENES) & DRAG-AND-DROP
  // =========================================================================
  const uploadAndInsertFile = useCallback(
    async (file: File) => {
      if (readOnly || !file.type.startsWith('image/')) return;
      if (publicToken) {
        // En modo público, insertar vía FileReader dataURL
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') insertImageOnCanvas(reader.result);
        };
        reader.readAsDataURL(file);
        return;
      }
      try {
        const formData = new FormData();
        formData.append('file', file);
        toast('Subiendo imagen...', 'info');
        const res = await apiFetch('/api/workspace/whiteboards/upload-asset', {
          method: 'POST',
          body: formData,
        });
        if (res?.url) insertImageOnCanvas(res.url);
      } catch (err: any) {
        toast('Error al subir imagen: ' + err.message, 'error');
      }
    },
    [readOnly, publicToken, apiFetch, toast]
  );

  useEffect(() => {
    if (readOnly) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            uploadAndInsertFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [readOnly, uploadAndInsertFile]);

  // =========================================================================
  // ACCIONES DE OBJETOS (DUPLICAR, COPIAR/PEGAR, AGRUPAR, MINDMAP, FORMAS)
  // =========================================================================
  const duplicateActiveObject = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || readOnly) return;
    const active = canvas.getActiveObject();
    if (!active) return;

    active.clone((cloned: any) => {
      canvas.discardActiveObject();
      cloned.set({ left: (cloned.left || 0) + 28, top: (cloned.top || 0) + 28, evented: true });
      if (cloned.type === 'activeSelection') {
        cloned.canvas = canvas;
        cloned.forEachObject((obj: any) => {
          obj.wbId = generateWbId('dup');
          canvas.add(obj);
        });
        cloned.setCoords();
      } else {
        cloned.wbId = generateWbId('dup');
        canvas.add(cloned);
      }
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
    });
  }, [readOnly]);

  const addText = () => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const center = getCanvasCenter();
    const text = new fabric.IText('Escribe tu idea aquí...', {
      left: center.x,
      top: center.y,
      fontSize: 24,
      fontFamily: 'Inter, sans-serif',
      fill: currentColor === '#ffffff' ? '#0f172a' : currentColor,
      originX: 'center',
      originY: 'center',
      editable: true,
    });
    text.wbId = generateWbId('txt');
    canvas.add(text);
    canvas.setActiveObject(text);
    text.enterEditing();
    text.selectAll();
    canvas.renderAll();
    setActiveTool('select');
  };

  const addStickyNote = (colorOpt: StickyColorOption = selectedStickyColor) => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const center = getCanvasCenter();
    const size = 190;

    const bgRect = new fabric.Rect({
      width: size,
      height: size,
      fill: colorOpt.bg,
      stroke: colorOpt.border,
      strokeWidth: 1,
      rx: 10,
      ry: 10,
      objectCaching: false,
      shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.12)', blur: 14, offsetX: 2, offsetY: 6 }),
    });
    const tape = new fabric.Rect({
      width: 52,
      height: 14,
      fill: colorOpt.tape,
      rx: 3,
      ry: 3,
      opacity: 0.85,
      top: 0,
      left: size / 2 - 26,
      objectCaching: false,
    });
    const stickyText = new fabric.Textbox('Escribe tu nota aquí...', {
      width: size - 32,
      fontSize: 16,
      fontFamily: 'Inter, sans-serif',
      fontWeight: '500',
      fill: colorOpt.text,
      top: 24,
      left: 16,
      textAlign: 'left',
      splitByGrapheme: true,
      objectCaching: false,
    });

    const group = new fabric.Group([bgRect, tape, stickyText], {
      left: center.x,
      top: center.y,
      originX: 'center',
      originY: 'center',
      subTargetCheck: true,
      objectCaching: false,
    });
    group.wbId = generateWbId('sticky');
    group.isSticky = true;
    group.stickyBg = bgRect;
    group.stickyText = stickyText;

    canvas.add(group);
    canvas.setActiveObject(group);
    canvas.renderAll();
    setActiveTool('select');
    setShowStickyPalette(false);

    setTimeout(() => openInlineEditor(group), 60);
  };

  const addMindMapRoot = () => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const center = getCanvasCenter();
    const node = createMindMapNode(canvas, fabric, center, 'Tema Central', currentColor, 0);
    canvas.setActiveObject(node);
    canvas.renderAll();
    setActiveTool('select');
    toast('Tip: presiona Tab sobre un nodo para crear ramas conectadas', 'info');
  };

  const addSticker = (sticker: StickerItem) => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const center = getCanvasCenter();

    if (sticker.emoji) {
      const circleBg = new fabric.Circle({
        radius: 36,
        fill: '#ffffff',
        stroke: '#e2e8f0',
        strokeWidth: 2,
        originX: 'center',
        originY: 'center',
        shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.12)', blur: 14, offsetY: 6 }),
      });
      const emojiText = new fabric.Text(sticker.emoji, {
        fontSize: 38,
        originX: 'center',
        originY: 'center',
        top: 2,
      });
      const group = new fabric.Group([circleBg, emojiText], {
        left: center.x,
        top: center.y,
        originX: 'center',
        originY: 'center',
      });
      group.wbId = generateWbId('stk');
      canvas.add(group);
      canvas.setActiveObject(group);
    } else if (sticker.badge) {
      const badgeText = new fabric.Text(sticker.badge.text, {
        fontSize: 15,
        fontFamily: 'Inter, sans-serif',
        fontWeight: 'bold',
        fill: sticker.badge.textColor,
        originX: 'center',
        originY: 'center',
      });
      const badgeBg = new fabric.Rect({
        width: (badgeText.width || 120) + 44,
        height: (badgeText.height || 20) + 20,
        fill: sticker.badge.bg,
        stroke: sticker.badge.border,
        strokeWidth: 2,
        rx: 16,
        ry: 16,
        originX: 'center',
        originY: 'center',
        shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.1)', blur: 12, offsetY: 4 }),
      });
      const group = new fabric.Group([badgeBg, badgeText], {
        left: center.x,
        top: center.y,
        originX: 'center',
        originY: 'center',
      });
      group.wbId = generateWbId('bdg');
      canvas.add(group);
      canvas.setActiveObject(group);
    }
    canvas.renderAll();
    setShowStickersModal(false);
    setActiveTool('select');
  };

  const addShape = (shapeType: 'rect' | 'square' | 'circle' | 'triangle' | 'diamond' | 'arrow' | 'line') => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;

    const center = getCanvasCenter();
    let obj: any = null;
    const strokeColor = currentColor === '#ffffff' ? '#0f172a' : currentColor;
    let shapeFill = '#ffffff';
    if (shapeFillMode === 'soft') {
      const r = parseInt(strokeColor.slice(1, 3) || '7c', 16) || 124;
      const g = parseInt(strokeColor.slice(3, 5) || '3a', 16) || 58;
      const b = parseInt(strokeColor.slice(5, 7) || 'ed', 16) || 237;
      shapeFill = `rgba(${r}, ${g}, ${b}, 0.14)`;
    } else if (shapeFillMode === 'outline') {
      shapeFill = 'transparent';
    } else if (shapeFillMode === 'solid-color') {
      shapeFill = strokeColor;
    }

    if (shapeType === 'rect') {
      obj = new fabric.Rect({
        left: center.x,
        top: center.y,
        width: 180,
        height: 110,
        fill: shapeFill,
        stroke: strokeColor,
        strokeWidth: 2.5,
        rx: 12,
        ry: 12,
        originX: 'center',
        originY: 'center',
      });
    } else if (shapeType === 'square') {
      obj = new fabric.Rect({
        left: center.x,
        top: center.y,
        width: 140,
        height: 140,
        fill: shapeFill,
        stroke: strokeColor,
        strokeWidth: 2.5,
        rx: 12,
        ry: 12,
        originX: 'center',
        originY: 'center',
      });
    } else if (shapeType === 'circle') {
      obj = new fabric.Circle({
        left: center.x,
        top: center.y,
        radius: 65,
        fill: shapeFill,
        stroke: strokeColor,
        strokeWidth: 2.5,
        originX: 'center',
        originY: 'center',
      });
    } else if (shapeType === 'triangle') {
      obj = new fabric.Triangle({
        left: center.x,
        top: center.y,
        width: 130,
        height: 115,
        fill: shapeFill,
        stroke: strokeColor,
        strokeWidth: 2.5,
        originX: 'center',
        originY: 'center',
      });
    } else if (shapeType === 'diamond') {
      const diamond = new fabric.Rect({
        width: 110,
        height: 110,
        angle: 45,
        fill: shapeFill,
        stroke: strokeColor,
        strokeWidth: 2.5,
        rx: 6,
        ry: 6,
        originX: 'center',
        originY: 'center',
      });
      obj = new fabric.Group([diamond], {
        left: center.x,
        top: center.y,
        originX: 'center',
        originY: 'center',
      });
    } else if (shapeType === 'line') {
      obj = new fabric.Line([center.x - 90, center.y, center.x + 90, center.y], {
        stroke: strokeColor,
        strokeWidth: 3,
        strokeLineCap: 'round',
      });
    } else if (shapeType === 'arrow') {
      const line = new fabric.Line([0, 0, 150, 0], {
        stroke: strokeColor,
        strokeWidth: 3.5,
        originX: 'center',
        originY: 'center',
      });
      const triangle = new fabric.Triangle({
        width: 18,
        height: 20,
        fill: strokeColor,
        left: 75,
        top: 0,
        angle: 90,
        originX: 'center',
        originY: 'center',
      });
      obj = new fabric.Group([line, triangle], {
        left: center.x,
        top: center.y,
        originX: 'center',
        originY: 'center',
      });
    }

    if (obj) {
      obj.wbId = generateWbId('shp');
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.renderAll();
      setActiveTool('select');
      setShowShapesDropdown(false);
    }
  };

  const addFrame = (frameType: '16:9' | '1:1' | '9:16' | 'a4') => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const framesCount = getCanvasFrames(canvas).length;
    createRealFrame(canvas, fabric, getCanvasCenter(), frameType, `Slide ${framesCount + 1} (${frameType.toUpperCase()})`);
    setActiveTool('select');
    setShowFramesDropdown(false);
    toast('Marco contenedor añadido — mueve el marco para arrastrar todo lo que contiene', 'success');
  };

  const insertTemplate = (templateType: 'kanban' | 'swot' | 'rotulo' | 'journey' | 'retro') => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || readOnly) return;
    const center = getCanvasCenter();

    if (templateType === 'kanban') {
      const cols = [
        { title: 'Por Hacer', color: '#ef4444' },
        { title: 'En Proceso', color: '#f59e0b' },
        { title: 'Terminado', color: '#10b981' },
      ];
      cols.forEach((c, idx) => {
        const colRect = new fabric.Rect({
          width: 260,
          height: 500,
          fill: '#f1f5f9',
          rx: 12,
          ry: 12,
          stroke: '#cbd5e1',
          strokeWidth: 1,
        });
        const colHeader = new fabric.Rect({ width: 260, height: 44, fill: c.color, rx: 12, ry: 12 });
        const colTitle = new fabric.Text(c.title, {
          fontSize: 16,
          fontWeight: 'bold',
          fill: '#ffffff',
          left: 16,
          top: 12,
          fontFamily: 'Inter, sans-serif',
        });
        const g = new fabric.Group([colRect, colHeader, colTitle], {
          left: center.x - 280 + idx * 280,
          top: center.y,
          originX: 'center',
          originY: 'center',
        });
        g.wbId = generateWbId('tpl');
        canvas.add(g);
      });
    } else if (templateType === 'swot') {
      const quads = [
        { label: 'Fortalezas (F)', color: '#dcfce7', textCol: '#15803d', x: -170, y: -170 },
        { label: 'Oportunidades (O)', color: '#dbeafe', textCol: '#1d4ed8', x: 170, y: -170 },
        { label: 'Debilidades (D)', color: '#fee2e2', textCol: '#b91c1c', x: -170, y: 170 },
        { label: 'Amenazas (A)', color: '#fef3c7', textCol: '#b45309', x: 170, y: 170 },
      ];
      quads.forEach((q) => {
        const box = new fabric.Rect({
          width: 320,
          height: 320,
          fill: q.color,
          rx: 16,
          ry: 16,
          stroke: '#cbd5e1',
          strokeWidth: 1,
        });
        const label = new fabric.Text(q.label, {
          fontSize: 18,
          fontWeight: 'bold',
          fill: q.textCol,
          left: 20,
          top: 20,
          fontFamily: 'Inter, sans-serif',
        });
        const g = new fabric.Group([box, label], {
          left: center.x + q.x,
          top: center.y + q.y,
          originX: 'center',
          originY: 'center',
        });
        g.wbId = generateWbId('tpl');
        canvas.add(g);
      });
    } else if (templateType === 'retro') {
      const cols = [
        { title: '🌟 Qué salió bien', color: '#10b981' },
        { title: '⚠️ Qué mejorar', color: '#f59e0b' },
        { title: '🚀 Acciones', color: '#7c3aed' },
      ];
      cols.forEach((c, idx) => {
        const colRect = new fabric.Rect({
          width: 280,
          height: 460,
          fill: '#ffffff',
          rx: 14,
          ry: 14,
          stroke: c.color,
          strokeWidth: 2,
        });
        const colHeader = new fabric.Rect({ width: 280, height: 46, fill: c.color, rx: 12, ry: 12 });
        const colTitle = new fabric.Text(c.title, {
          fontSize: 15,
          fontWeight: 'bold',
          fill: '#ffffff',
          left: 16,
          top: 13,
          fontFamily: 'Inter, sans-serif',
        });
        const g = new fabric.Group([colRect, colHeader, colTitle], {
          left: center.x - 300 + idx * 300,
          top: center.y,
          originX: 'center',
          originY: 'center',
        });
        g.wbId = generateWbId('tpl');
        canvas.add(g);
      });
    } else if (templateType === 'journey') {
      renderAiBlueprintOnCanvas(
        canvas,
        fabric,
        {
          title: 'User Journey',
          mode: 'journey',
          nodes: [
            { id: 'j1', label: '1. Descubrimiento', color: 'blue' },
            { id: 'j2', label: '2. Consideración', color: 'purple' },
            { id: 'j3', label: '3. Decisión', color: 'yellow' },
            { id: 'j4', label: '4. Onboarding', color: 'green' },
            { id: 'j5', label: '5. Retención', color: 'pink' },
          ],
          edges: [
            { from: 'j1', to: 'j2' },
            { from: 'j2', to: 'j3' },
            { from: 'j3', to: 'j4' },
            { from: 'j4', to: 'j5' },
          ],
        },
        center
      );
    } else if (templateType === 'rotulo') {
      const box = new fabric.Rect({
        width: 340,
        height: 110,
        fill: '#0f172a',
        rx: 12,
        ry: 12,
        shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.15)', blur: 12, offsetY: 4 }),
      });
      const title = new fabric.Text(boardTitle.toUpperCase(), {
        fontSize: 18,
        fontWeight: 'bold',
        fill: '#ffffff',
        left: 20,
        top: 20,
        fontFamily: 'Inter, sans-serif',
      });
      const sub = new fabric.Text(
        `CLIENTE: ${folder?.name || 'ROMA AGENCIA'} ⬢ ${new Date().toLocaleDateString()}`,
        {
          fontSize: 11,
          fontWeight: 'bold',
          fill: '#94a3b8',
          left: 20,
          top: 56,
          fontFamily: 'Inter, sans-serif',
        }
      );
      const g = new fabric.Group([box, title, sub], {
        left: center.x,
        top: center.y,
        originX: 'center',
        originY: 'center',
      });
      g.wbId = generateWbId('tpl');
      canvas.add(g);
    }

    canvas.renderAll();
    setShowTemplatesSidebar(false);
    toast('Plantilla insertada en el lienzo', 'success');
  };

  const insertImageOnCanvas = (url: string) => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric) return;
    fabric.Image.fromURL(
      url,
      (img: any) => {
        if (!img) return;
        const center = getCanvasCenter();
        img.scaleToWidth(Math.min(450, canvas.getWidth() * 0.4));
        img.set({
          left: center.x,
          top: center.y,
          originX: 'center',
          originY: 'center',
          shadow: new fabric.Shadow({ color: 'rgba(0,0,0,0.1)', blur: 10, offsetY: 4 }),
        });
        img.wbId = generateWbId('img');
        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
        toast('Imagen insertada', 'success');
      },
      { crossOrigin: 'anonymous' }
    );
  };

  // =========================================================================
  // GUARDADO & HISTORIAL UNDO / REDO
  // =========================================================================
  const saveCanvasData = useCallback(async () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || readOnly) return;
    try {
      setSaveStatus('saving');
      const contentJson = serializeCanvas(canvas);
      const thumbnail = canvas.toDataURL({ format: 'jpeg', quality: 0.6, multiplier: 0.25 });

      if (publicToken) {
        await fetch(`/api/public/whiteboards/${encodeURIComponent(publicToken)}/canvas`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: contentJson, thumbnail }),
        });
      } else {
        await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/canvas`, {
          method: 'PUT',
          body: JSON.stringify({ content: contentJson, thumbnail }),
        });
      }
      setSaveStatus('saved');
    } catch {
      setSaveStatus('unsaved');
    }
  }, [readOnly, publicToken, whiteboardId, apiFetch]);

  const triggerAutoSave = useCallback(() => {
    if (readOnly) return;
    setSaveStatus('unsaved');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveCanvasData();
    }, 2200);
  }, [readOnly, saveCanvasData]);

  const pushHistoryState = useCallback(() => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const json = serializeCanvas(canvas);
    setHistoryStack((prev) => {
      const next = prev.slice(0, historyIndexRef.current + 1);
      next.push(json);
      return next.slice(-30);
    });
    setHistoryIndex((prev) => Math.min(29, prev + 1));
  }, []);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0 || readOnly) return;
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    isUndoRedoAction.current = true;
    const targetState = historyStack[historyIndex - 1];
    canvas.loadFromJSON(JSON.parse(targetState), () => {
      canvas.renderAll();
      setHistoryIndex((prev) => prev - 1);
      isUndoRedoAction.current = false;
      realtime.sendCanvasOp({ kind: 'replace', content: targetState });
      updateMinimap();
      triggerAutoSave();
    });
  }, [historyIndex, historyStack, readOnly, realtime, updateMinimap, triggerAutoSave]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= historyStack.length - 1 || readOnly) return;
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    isUndoRedoAction.current = true;
    const targetState = historyStack[historyIndex + 1];
    canvas.loadFromJSON(JSON.parse(targetState), () => {
      canvas.renderAll();
      setHistoryIndex((prev) => prev + 1);
      isUndoRedoAction.current = false;
      realtime.sendCanvasOp({ kind: 'replace', content: targetState });
      updateMinimap();
      triggerAutoSave();
    });
  }, [historyIndex, historyStack, readOnly, realtime, updateMinimap, triggerAutoSave]);

  // =========================================================================
  // ATAJOS DE TECLADO COMPLETOS (MIRO + MINDMAP TAB + COPY/PASTE/DUPLICATE)
  // =========================================================================
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (inlineEditor || presentationFrames) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const canvas = fabricCanvasRef.current;
      const activeObj = canvas?.getActiveObject();
      if (activeObj && (activeObj as any).isEditing) return;

      const key = e.key.toLowerCase();
      const isCtrl = e.ctrlKey || e.metaKey;

      if (isCtrl && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isCtrl && key === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (isCtrl && key === 's') {
        e.preventDefault();
        saveCanvasData();
        toast('Guardando cambios...', 'info');
        return;
      }
      if (isCtrl && key === 'd' && !readOnly) {
        e.preventDefault();
        duplicateActiveObject();
        return;
      }
      if (isCtrl && key === 'c' && activeObj) {
        activeObj.clone((cloned: any) => {
          clipboardRef.current = cloned;
        });
        return;
      }
      if (isCtrl && key === 'v' && clipboardRef.current && !readOnly && canvas) {
        clipboardRef.current.clone((clonedObj: any) => {
          canvas.discardActiveObject();
          clonedObj.set({
            left: (clonedObj.left || 0) + 24,
            top: (clonedObj.top || 0) + 24,
            evented: true,
          });
          if (clonedObj.type === 'activeSelection') {
            clonedObj.canvas = canvas;
            clonedObj.forEachObject((o: any) => {
              o.wbId = generateWbId('pst');
              canvas.add(o);
            });
            clonedObj.setCoords();
          } else {
            clonedObj.wbId = generateWbId('pst');
            canvas.add(clonedObj);
          }
          canvas.setActiveObject(clonedObj);
          canvas.requestRenderAll();
        });
        return;
      }
      if (isCtrl && key === 'g' && activeObj?.type === 'activeSelection' && !readOnly) {
        e.preventDefault();
        const grp = activeObj.toGroup();
        grp.wbId = generateWbId('grp');
        canvas.requestRenderAll();
        return;
      }

      // MindMap: Tab crea rama hija conectada automáticamente
      if (key === 'tab' && activeObj?.wbType === 'mindmap' && !readOnly) {
        e.preventDefault();
        const fabric = (window as any).fabric;
        if (fabric) {
          const child = addMindMapChildBranch(canvas, fabric, activeObj);
          setTimeout(() => openInlineEditor(child), 50);
        }
        return;
      }

      if (key === 'enter' && activeObj && (isStickyObject(activeObj) || isMindMapObject(activeObj))) {
        e.preventDefault();
        openInlineEditor(activeObj);
        return;
      }

      if ((isCtrl && (key === '+' || key === '=')) || key === '+') {
        e.preventDefault();
        applyZoom(0.2);
        return;
      }
      if ((isCtrl && (key === '-' || key === '_')) || key === '-') {
        e.preventDefault();
        applyZoom(-0.2);
        return;
      }
      if ((isCtrl && key === '0') || key === '0') {
        e.preventDefault();
        resetZoom();
        return;
      }
      if (!isCtrl && (key === 'f' || (e.shiftKey && key === '!'))) {
        e.preventDefault();
        fitToContent();
        return;
      }
      if (key === '?' || (e.shiftKey && key === '/')) {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
        return;
      }
      if ((key === 'delete' || key === 'backspace') && activeObj && !readOnly) {
        e.preventDefault();
        if (activeObj.type === 'activeSelection') {
          activeObj.getObjects().forEach((o: any) => canvas.remove(o));
        } else {
          canvas.remove(activeObj);
        }
        canvas.discardActiveObject();
        canvas.renderAll();
        setSelectedObject(null);
        return;
      }
      if (key === 'escape') {
        setShowStickersModal(false);
        setShowShapesDropdown(false);
        setShowFramesDropdown(false);
        setShowTemplatesSidebar(false);
        setShowExportDropdown(false);
        setShowBgDropdown(false);
        setShowZoomDropdown(false);
        setShowShortcutsModal(false);
        setPendingCommentPin(null);
        connectorSourceRef.current = null;
        setConnectorSourceLabel(null);
        if (activeObj) {
          canvas.discardActiveObject();
          canvas.renderAll();
          setSelectedObject(null);
        } else {
          setActiveTool(readOnly ? 'pan' : 'select');
        }
        return;
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key) && activeObj && !readOnly) {
        e.preventDefault();
        const step = e.shiftKey ? 20 : 3;
        if (key === 'arrowup') activeObj.top = (activeObj.top || 0) - step;
        if (key === 'arrowdown') activeObj.top = (activeObj.top || 0) + step;
        if (key === 'arrowleft') activeObj.left = (activeObj.left || 0) - step;
        if (key === 'arrowright') activeObj.left = (activeObj.left || 0) + step;
        activeObj.setCoords();
        const fabric = (window as any).fabric;
        if (fabric) updateConnectorsForObject(canvas, fabric, activeObj);
        canvas.requestRenderAll();
        triggerAutoSave();
        return;
      }

      if (!isCtrl && !e.altKey && !readOnly) {
        if (key === 'v') setActiveTool('select');
        else if (key === 'h') setActiveTool('pan');
        else if (key === 'p' || key === 'd') setActiveTool('draw');
        else if (key === 'b') setActiveTool('highlighter');
        else if (key === 'e') setActiveTool('eraser');
        else if (key === 'a') setActiveTool('connector');
        else if (key === 'm') addMindMapRoot();
        else if (key === 'l') setActiveTool('comment');
        else if (key === 't') addText();
        else if (key === 's' || key === 'n') addStickyNote();
        else if (key === 'r') addShape('rect');
        else if (key === 'q') addShape('square');
        else if (key === 'c') addShape('circle');
        else if (key === 'k') setShowStickersModal((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    inlineEditor,
    presentationFrames,
    readOnly,
    handleUndo,
    handleRedo,
    saveCanvasData,
    duplicateActiveObject,
    isStickyObject,
    isMindMapObject,
    openInlineEditor,
    triggerAutoSave,
  ]);

  // Barra espaciadora para paneo temporal
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'Space' && !e.repeat && activeTool !== 'pan') {
        prevToolBeforeSpace.current = activeTool;
        setActiveTool('pan');
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space' && activeTool === 'pan' && !readOnly) {
        setActiveTool(prevToolBeforeSpace.current);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [activeTool, readOnly]);

  // Zoom & Fit
  const applyZoom = (delta: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const zoom = Math.max(0.1, Math.min(5, canvas.getZoom() + delta));
    canvas.zoomToPoint({ x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 }, zoom);
    setZoomLevel(Math.round(zoom * 100));
    setViewportTransform([...canvas.viewportTransform]);
    canvas.renderAll();
    updateMinimap();
  };

  const setExactZoom = (percent: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const zoom = percent / 100;
    canvas.zoomToPoint({ x: canvas.getWidth() / 2, y: canvas.getHeight() / 2 }, zoom);
    setZoomLevel(percent);
    setViewportTransform([...canvas.viewportTransform]);
    canvas.renderAll();
    updateMinimap();
    setShowZoomDropdown(false);
  };

  const resetZoom = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    setViewportTransform([1, 0, 0, 1, 0, 0]);
    setZoomLevel(100);
    canvas.renderAll();
    updateMinimap();
    setShowZoomDropdown(false);
  };

  const fitToContent = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const objects = canvas.getObjects();
    if (objects.length === 0) {
      resetZoom();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    objects.forEach((obj: any) => {
      const c = obj.getCenterPoint();
      const w = obj.getScaledWidth();
      const h = obj.getScaledHeight();
      minX = Math.min(minX, c.x - w / 2);
      minY = Math.min(minY, c.y - h / 2);
      maxX = Math.max(maxX, c.x + w / 2);
      maxY = Math.max(maxY, c.y + h / 2);
    });
    const newZoom = focusOnBounds(canvas, { left: minX, top: minY, width: maxX - minX, height: maxY - minY }, 90);
    setZoomLevel(newZoom);
    setViewportTransform([...canvas.viewportTransform]);
    updateMinimap();
    setShowZoomDropdown(false);
  };

  // =========================================================================
  // MODO PRESENTACIÓN SOBRE FRAMES
  // =========================================================================
  const startPresentation = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    const frames = getCanvasFrames(canvas);
    if (frames.length === 0) {
      toast('Agrega al menos un Marco (Frame) para usar el Modo Presentación', 'info');
      return;
    }
    setPresentationFrames(frames);
    setPresentationIndex(0);
    const z = focusOnBounds(canvas, frames[0], 40);
    setZoomLevel(z);
    setViewportTransform([...canvas.viewportTransform]);
    realtime.sendBringAll([...canvas.viewportTransform]);
  };

  const navigatePresentation = (idx: number) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !presentationFrames || !presentationFrames[idx]) return;
    setPresentationIndex(idx);
    const z = focusOnBounds(canvas, presentationFrames[idx], 40);
    setZoomLevel(z);
    setViewportTransform([...canvas.viewportTransform]);
    realtime.sendBringAll([...canvas.viewportTransform]);
  };

  const exportCurrentPresentationFrame = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || !presentationFrames) return;
    const frame = presentationFrames[presentationIndex];
    if (!frame) return;
    const dataUrl = canvas.toDataURL({ format: 'png', multiplier: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${frame.title.replace(/\s+/g, '_')}.png`;
    a.click();
    toast(`Slide "${frame.title}" exportado`, 'success');
  };

  // =========================================================================
  // COMENTARIOS, VERSIONES, VOTACIÓN, TIMER & IA
  // =========================================================================
  const handleCreateComment = async (x: number, y: number, text: string) => {
    try {
      const url = publicToken
        ? `/api/public/whiteboards/${encodeURIComponent(publicToken)}/comments`
        : `/api/workspace/whiteboards/${whiteboardId}/comments`;
      const res = publicToken
        ? await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ x, y, text, authorName: effectiveUserName, authorId: effectiveUserId }),
          }).then((r) => r.json())
        : await apiFetch(url, {
            method: 'POST',
            body: JSON.stringify({ x, y, text, authorColor: realtime.selfInfo?.color }),
          });
      if (res?.comments) setComments(res.comments);
      setPendingCommentPin(null);
      if (res?.comment?.id) setActiveCommentId(res.comment.id);
    } catch (err: any) {
      toast('Error al publicar comentario: ' + err.message, 'error');
    }
  };

  const handleReplyComment = async (commentId: string, text: string) => {
    if (publicToken) return;
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/comments/${commentId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ text, authorColor: realtime.selfInfo?.color }),
    });
    if (res?.comments) setComments(res.comments);
  };

  const handleToggleResolveComment = async (commentId: string, resolved: boolean) => {
    if (publicToken) return;
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/comments/${commentId}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ resolved }),
    });
    if (res?.comments) setComments(res.comments);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (publicToken) return;
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/comments/${commentId}`, {
      method: 'DELETE',
    });
    if (res?.comments) setComments(res.comments);
    setActiveCommentId(null);
  };

  const handleSaveSnapshot = async (label: string) => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || publicToken) return;
    const content = serializeCanvas(canvas);
    const thumbnail = canvas.toDataURL({ format: 'jpeg', quality: 0.55, multiplier: 0.25 });
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/versions`, {
      method: 'POST',
      body: JSON.stringify({ label, content, thumbnail }),
    });
    if (res?.versions) {
      setVersions(res.versions);
      toast(`Versión "${label}" guardada`, 'success');
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (publicToken) return;
    if (!window.confirm('¿Restaurar esta versión? El estado actual será reemplazado.')) return;
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/versions/${versionId}/restore`, {
      method: 'POST',
    });
    if (res?.whiteboard?.content) {
      applyRemoteCanvasOp({ kind: 'replace', content: res.whiteboard.content });
      toast('Versión restaurada', 'success');
      setShowVersionsDrawer(false);
    }
  };

  const handleUpdateTimer = async (next: WhiteboardTimerState) => {
    setTimerState(next);
    if (publicToken) return;
    await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/timer`, {
      method: 'PUT',
      body: JSON.stringify(next),
    });
  };

  const handleToggleVoting = async (active: boolean, maxVotesPerUser = 3, reset = false) => {
    if (publicToken) return;
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/voting`, {
      method: 'PUT',
      body: JSON.stringify({ active, maxVotesPerUser, reset }),
    });
    if (res) {
      setVotingSession(res.votingSession || null);
      toast(active ? 'Sesión de Dot Voting iniciada (selecciona cualquier objeto para votar)' : 'Votación finalizada', 'info');
    }
  };

  const handleCastVote = async (delta: 1 | -1) => {
    if (!selectedObject || publicToken) return;
    const objectId = ensureObjectId(selectedObject);
    const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/voting/vote`, {
      method: 'POST',
      body: JSON.stringify({ objectId, delta }),
    });
    if (res?.votingSession) setVotingSession(res.votingSession);
  };

  const handleAiGenerate = async (
    prompt: string,
    mode: 'mindmap' | 'flowchart' | 'brainstorm' | 'journey'
  ): Promise<AiBoardBlueprint | null> => {
    const canvas = fabricCanvasRef.current;
    const fabric = (window as any).fabric;
    if (!canvas || !fabric || publicToken) return null;
    try {
      const res = await apiFetch(`/api/workspace/whiteboards/${whiteboardId}/ai-generate`, {
        method: 'POST',
        body: JSON.stringify({ prompt, mode }),
      });
      if (res?.blueprint) {
        renderAiBlueprintOnCanvas(canvas, fabric, res.blueprint, getCanvasCenter());
        fitToContent();
        toast(`Tablero "${res.blueprint.title}" generado con ROMITA IA`, 'success');
        return res.blueprint;
      }
    } catch (err: any) {
      toast(err.message || 'No se pudo generar el tablero', 'error');
    }
    return null;
  };

  // Exportar
  const handleExport = async (type: 'png' | 'jpeg' | 'pdf' | 'json') => {
    const canvas = fabricCanvasRef.current;
    if (!canvas) return;
    setShowExportDropdown(false);
    if (type === 'png' || type === 'jpeg') {
      const dataUrl = canvas.toDataURL({ format: type, multiplier: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${boardTitle.replace(/\s+/g, '_')}.${type}`;
      a.click();
      toast(`Exportado como ${type.toUpperCase()}`, 'success');
    } else if (type === 'pdf') {
      let jsPDF = (window as any).jspdf?.jsPDF || (window as any).jsPDF;
      if (!jsPDF) {
        try {
          jsPDF = await ensureJsPdfLoaded();
        } catch {
          toast('No se pudo cargar jsPDF', 'error');
          return;
        }
      }
      const dataUrl = canvas.toDataURL({ format: 'jpeg', quality: 0.9, multiplier: 1.5 });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [canvas.getWidth(), canvas.getHeight()] });
      pdf.addImage(dataUrl, 'JPEG', 0, 0, canvas.getWidth(), canvas.getHeight());
      pdf.save(`${boardTitle.replace(/\s+/g, '_')}.pdf`);
      toast('Exportado como PDF', 'success');
    } else {
      const json = serializeCanvas(canvas);
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${boardTitle.replace(/\s+/g, '_')}.roma.json`;
      a.click();
      toast('JSON exportado', 'success');
    }
  };

  const handleClearCanvas = () => {
    const canvas = fabricCanvasRef.current;
    if (!canvas || readOnly) return;
    if (window.confirm('¿Seguro que deseas limpiar todo el lienzo?')) {
      canvas.clear();
      setSelectedObject(null);
      setInlineEditor(null);
      realtime.sendCanvasOp({ kind: 'clear' });
      triggerAutoSave();
      pushHistoryState();
      updateMinimap();
      toast('Lienzo reiniciado', 'info');
    }
  };

  const handleSaveTitle = async () => {
    setIsEditingTitle(false);
    if (!boardTitle.trim() || publicToken) return;
    try {
      await apiFetch(`/api/workspace/whiteboards/${whiteboardId}`, {
        method: 'PUT',
        body: JSON.stringify({ title: boardTitle.trim() }),
      });
      toast('Título guardado', 'success');
    } catch {
      toast('Error al guardar título', 'error');
    }
  };

  // Votos del objeto seleccionado
  const selectedObjVotes = (() => {
    if (!selectedObject?.wbId || !votingSession?.votes) return 0;
    const objMap = votingSession.votes[selectedObject.wbId] || {};
    return Object.values(objMap).reduce((sum, n) => sum + n, 0);
  })();

  const openCommentsCount = comments.filter((c) => !c.resolved).length;

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-100 dark:bg-slate-950 flex flex-col overflow-hidden select-none"
      onDragOver={(e) => {
        if (!readOnly) e.preventDefault();
      }}
      onDrop={(e) => {
        if (readOnly) return;
        e.preventDefault();
        const file = e.dataTransfer?.files?.[0];
        if (file && file.type.startsWith('image/')) uploadAndInsertFile(file);
      }}
    >
      {/* 1. BARRA SUPERIOR MIRO-STYLE */}
      {!presentationFrames && (
        <div className="h-14 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl px-3 sm:px-4 flex items-center justify-between gap-2 z-30 shrink-0 shadow-xs">
          {/* Izquierda: Volver, Título, Undo/Redo */}
          <div className="flex items-center gap-2 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span className="hidden sm:inline">Pizarras</span>
              </button>
            )}

            {folder && (
              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/50 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: folder.color }} />
                <span>{folder.name}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 min-w-0">
              {isEditingTitle && !readOnly && !publicToken ? (
                <input
                  type="text"
                  autoFocus
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  onBlur={handleSaveTitle}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveTitle()}
                  className="px-2 py-1 rounded-lg border-2 border-purple-500 bg-white dark:bg-slate-800 text-xs font-black text-slate-900 dark:text-white outline-none"
                />
              ) : (
                <h2
                  onClick={() => !readOnly && !publicToken && setIsEditingTitle(true)}
                  className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white cursor-pointer hover:text-purple-600 truncate max-w-[140px] sm:max-w-[200px]"
                  title={boardTitle}
                >
                  {boardTitle}
                </h2>
              )}
              {readOnly && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500 flex items-center gap-1 shrink-0">
                  <Eye className="w-3 h-3" /> Solo lectura
                </span>
              )}
            </div>

            {!readOnly && (
              <div className="hidden md:flex items-center gap-0.5 border-l border-slate-200 dark:border-slate-800 pl-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyIndex <= 0}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Deshacer (Ctrl+Z)"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyIndex >= historyStack.length - 1}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                  title="Rehacer (Ctrl+Y)"
                >
                  <Redo2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Centro / Derecha: Presencia en vivo, Facilitación, Presentación, Versiones, Compartir, Exportar */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Presencia en vivo + Follow + Bring All */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
              <span
                className={`w-2 h-2 rounded-full ${
                  realtime.transport === 'ws'
                    ? 'bg-emerald-500'
                    : realtime.transport === 'sse'
                    ? 'bg-sky-500'
                    : 'bg-slate-400'
                }`}
                title={
                  realtime.transport === 'ws'
                    ? 'Tiempo real activo (WebSocket)'
                    : realtime.transport === 'sse'
                    ? 'Tiempo real activo (SSE fallback)'
                    : 'Sin conexión en tiempo real'
                }
              />
              <Wifi className="w-3 h-3 text-slate-400" />
              <div className="flex -space-x-1.5">
                {realtime.participants.slice(0, 5).map((p) => {
                  const isFollowing = realtime.followingClientId === p.clientId;
                  return (
                    <button
                      key={p.clientId}
                      type="button"
                      onClick={() =>
                        realtime.setFollowingClientId(isFollowing ? null : p.clientId)
                      }
                      className={`w-6 h-6 rounded-full text-[10px] font-black text-white flex items-center justify-center border-2 transition cursor-pointer ${
                        isFollowing
                          ? 'border-amber-400 scale-110 ring-2 ring-amber-400/50'
                          : 'border-white dark:border-slate-900'
                      }`}
                      style={{ backgroundColor: p.color }}
                      title={isFollowing ? `Siguiendo a ${p.name} (clic para dejar de seguir)` : `Seguir vista de ${p.name}`}
                    >
                      {(p.name || 'U').charAt(0).toUpperCase()}
                    </button>
                  );
                })}
              </div>
              {realtime.participants.length > 0 && !readOnly && (
                <button
                  type="button"
                  onClick={() => {
                    const canvas = fabricCanvasRef.current;
                    if (canvas) {
                      realtime.sendBringAll([...canvas.viewportTransform]);
                      toast('Invitando a todos a tu vista', 'success');
                    }
                  }}
                  className="p-1 rounded-full hover:bg-purple-100 dark:hover:bg-purple-950 text-purple-600 dark:text-purple-400 cursor-pointer"
                  title="Traer a todos a mi vista"
                >
                  <Radio className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Facilitación: Timer, Dot Voting, Reacciones */}
            <FacilitationToolsBar
              timerState={timerState}
              votingSession={votingSession}
              currentUserId={effectiveUserId}
              readOnly={readOnly}
              onUpdateTimer={handleUpdateTimer}
              onToggleVoting={handleToggleVoting}
              onSendReaction={realtime.sendReaction}
            />

            {/* Presentar Frames */}
            <button
              type="button"
              onClick={startPresentation}
              className="hidden lg:flex px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 text-xs font-bold items-center gap-1.5 cursor-pointer"
              title="Modo Presentación (diapositivas por Marcos/Frames)"
            >
              <Presentation className="w-3.5 h-3.5" />
              <span>Presentar</span>
            </button>

            {/* Historial de Versiones */}
            {!publicToken && !readOnly && (
              <button
                type="button"
                onClick={() => setShowVersionsDrawer((v) => !v)}
                className={`p-2 rounded-xl transition cursor-pointer ${
                  showVersionsDrawer
                    ? 'bg-purple-100 dark:bg-purple-950 text-purple-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Historial de versiones (Snapshots)"
              >
                <History className="w-4 h-4" />
              </button>
            )}

            {/* Toggle Comentarios */}
            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              className={`relative p-2 rounded-xl transition cursor-pointer ${
                showComments
                  ? 'text-purple-600 bg-purple-50 dark:bg-purple-950/50'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Mostrar/ocultar comentarios en el lienzo"
            >
              <MessageSquare className="w-4 h-4" />
              {openCommentsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] font-black flex items-center justify-center">
                  {openCommentsCount}
                </span>
              )}
            </button>

            {/* Autosave */}
            {!readOnly && (
              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                {saveStatus === 'saved' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500 stroke-[3]" />
                ) : saveStatus === 'saving' ? (
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                ) : (
                  <button
                    type="button"
                    onClick={saveCanvasData}
                    className="text-amber-600 dark:text-amber-400 cursor-pointer"
                  >
                    Guardar
                  </button>
                )}
              </div>
            )}

            {/* Fondo */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowBgDropdown(!showBgDropdown)}
                className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Fondo del lienzo"
              >
                <Grid className="w-4 h-4" />
              </button>
              {showBgDropdown && (
                <div
                  onMouseLeave={() => setShowBgDropdown(false)}
                  className="absolute right-0 top-full mt-1.5 w-44 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl z-50 p-2 space-y-1"
                >
                  {(['dots', 'grid', 'lines', 'solid'] as BgType[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setCanvasBg(type);
                        setShowBgDropdown(false);
                      }}
                      className={`w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                        canvasBg === type
                          ? 'bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>
                        {type === 'dots' ? 'Puntos' : type === 'grid' ? 'Cuadrícula' : type === 'lines' ? 'Líneas' : 'Sólido'}
                      </span>
                      {canvasBg === type && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowShortcutsModal(true)}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Atajos de teclado (?)"
            >
              <HelpCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            </button>

            {!publicToken && (
              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Compartir</span>
              </button>
            )}

            {/* Exportar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowExportDropdown(!showExportDropdown)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {showExportDropdown && (
                <div
                  onMouseLeave={() => setShowExportDropdown(false)}
                  className="absolute right-0 top-full mt-1.5 w-48 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl z-50 p-2 space-y-1"
                >
                  <button type="button" onClick={() => handleExport('png')} className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 cursor-pointer">
                    <FileDown className="w-4 h-4 text-emerald-500" /> Imagen PNG (2x)
                  </button>
                  <button type="button" onClick={() => handleExport('jpeg')} className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 cursor-pointer">
                    <FileDown className="w-4 h-4 text-blue-500" /> Imagen JPEG
                  </button>
                  <button type="button" onClick={() => handleExport('pdf')} className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 cursor-pointer">
                    <FileDown className="w-4 h-4 text-red-500" /> Documento PDF
                  </button>
                  <button type="button" onClick={() => handleExport('json')} className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-2 cursor-pointer">
                    <FileCode className="w-4 h-4 text-purple-500" /> JSON (ROMA)
                  </button>
                </div>
              )}
            </div>

            {!readOnly && (
              <button
                type="button"
                onClick={handleClearCanvas}
                className="p-2 rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                title="Limpiar todo el lienzo"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* 2. ÁREA DEL LIENZO */}
      <div className="flex-1 relative overflow-hidden" ref={containerRef}>
        {/* Banner guía para Conector Inteligente */}
        {connectorSourceLabel && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-purple-600 text-white text-xs font-bold shadow-xl flex items-center gap-2 animate-fadeIn">
            <Waypoints className="w-4 h-4" />
            <span>{connectorSourceLabel}</span>
            <button
              type="button"
              onClick={() => {
                connectorSourceRef.current = null;
                setConnectorSourceLabel(null);
                setActiveTool('select');
              }}
              className="ml-1 opacity-80 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inspector Contextual Universal */}
        {!readOnly && !inlineEditor && !presentationFrames && selectedObject && (
          <ContextualInspectorBar
            key={selectionTick}
            selectedObject={selectedObject}
            isMultiSelection={selectedObject.type === 'activeSelection'}
            isSticky={isStickyObject(selectedObject)}
            isConnector={selectedObject.wbType === 'connector'}
            isMindMap={isMindMapObject(selectedObject)}
            isLocked={Boolean(selectedObject.wbLocked)}
            votingActive={Boolean(votingSession?.active)}
            objectVotesCount={selectedObjVotes}
            onEditText={() => openInlineEditor(selectedObject)}
            onChangeStickyColor={(c) => {
              updateStickyVisuals(selectedObject, c);
              triggerAutoSave();
            }}
            onChangeFill={(hex) => {
              const canvas = fabricCanvasRef.current;
              if (!canvas) return;
              if (selectedObject.wbType === 'mindmap') {
                const rect = selectedObject.getObjects?.().find((o: any) => o.type === 'rect');
                if (rect) rect.set({ stroke: hex, ...(selectedObject.wbMindMapRoot ? { fill: hex } : {}) });
              } else {
                selectedObject.set('fill', hex);
              }
              canvas.requestRenderAll();
              realtime.sendCanvasOp({ kind: 'upsert', wbId: ensureObjectId(selectedObject), payload: serializeObject(selectedObject) });
              triggerAutoSave();
            }}
            onChangeStroke={(hex) => {
              selectedObject.set('stroke', hex);
              fabricCanvasRef.current?.requestRenderAll();
              triggerAutoSave();
            }}
            onChangeOpacity={(op) => {
              selectedObject.set('opacity', op);
              fabricCanvasRef.current?.requestRenderAll();
              setSelectionTick((t) => t + 1);
              triggerAutoSave();
            }}
            onChangeConnectorStyle={(style: ConnectorStyle) => {
              const canvas = fabricCanvasRef.current;
              const fabric = (window as any).fabric;
              if (!canvas || !fabric || !selectedObject.wbConnector) return;
              const meta = { ...selectedObject.wbConnector, style };
              const fromObj = findObjectByWbId(canvas, meta.fromId);
              const toObj = findObjectByWbId(canvas, meta.toId);
              const wbId = selectedObject.wbId;
              canvas.remove(selectedObject);
              if (fromObj && toObj) {
                const next = createSmartConnector(canvas, fabric, fromObj, toObj, meta, wbId);
                if (next) canvas.setActiveObject(next);
              }
              canvas.requestRenderAll();
            }}
            onToggleConnectorDashed={() => {
              const canvas = fabricCanvasRef.current;
              const fabric = (window as any).fabric;
              if (!canvas || !fabric || !selectedObject.wbConnector) return;
              const meta = { ...selectedObject.wbConnector, dashed: !selectedObject.wbConnector.dashed };
              const fromObj = findObjectByWbId(canvas, meta.fromId);
              const toObj = findObjectByWbId(canvas, meta.toId);
              const wbId = selectedObject.wbId;
              canvas.remove(selectedObject);
              if (fromObj && toObj) {
                const next = createSmartConnector(canvas, fabric, fromObj, toObj, meta, wbId);
                if (next) canvas.setActiveObject(next);
              }
              canvas.requestRenderAll();
            }}
            onAddMindMapBranch={() => {
              const canvas = fabricCanvasRef.current;
              const fabric = (window as any).fabric;
              if (canvas && fabric) {
                const child = addMindMapChildBranch(canvas, fabric, selectedObject);
                setTimeout(() => openInlineEditor(child), 50);
              }
            }}
            onDuplicate={duplicateActiveObject}
            onToggleLock={() => {
              toggleLockObject(fabricCanvasRef.current, selectedObject);
              setSelectionTick((t) => t + 1);
              triggerAutoSave();
            }}
            onBringToFront={() => {
              fabricCanvasRef.current?.bringToFront(selectedObject);
              fabricCanvasRef.current?.requestRenderAll();
              triggerAutoSave();
            }}
            onSendToBack={() => {
              fabricCanvasRef.current?.sendToBack(selectedObject);
              fabricCanvasRef.current?.requestRenderAll();
              triggerAutoSave();
            }}
            onGroup={() => {
              if (selectedObject.type === 'activeSelection') {
                const grp = selectedObject.toGroup();
                grp.wbId = generateWbId('grp');
                fabricCanvasRef.current?.requestRenderAll();
                setSelectedObject(grp);
              }
            }}
            onUngroup={() => {
              if (selectedObject.type === 'group') {
                selectedObject.toActiveSelection();
                fabricCanvasRef.current?.requestRenderAll();
                setSelectedObject(fabricCanvasRef.current?.getActiveObject() || null);
              }
            }}
            onAlign={(dir) => {
              alignSelectedObjects(fabricCanvasRef.current, dir);
              triggerAutoSave();
            }}
            onTidyUp={() => {
              tidyUpSelectionGrid(fabricCanvasRef.current);
              triggerAutoSave();
            }}
            onCastVote={handleCastVote}
            onDelete={() => {
              const canvas = fabricCanvasRef.current;
              if (!canvas) return;
              if (selectedObject.type === 'activeSelection') {
                selectedObject.getObjects().forEach((o: any) => canvas.remove(o));
              } else {
                canvas.remove(selectedObject);
              }
              canvas.discardActiveObject();
              canvas.renderAll();
              setSelectedObject(null);
            }}
          />
        )}

        {/* Editor Inline de Sticky Note / Nodo de Mapa Mental */}
        {inlineEditor && (
          <div
            className="absolute z-50 animate-scaleUp"
            style={{
              left: Math.max(16, Math.min((containerRef.current?.clientWidth || 800) - 260, inlineEditor.screenX)),
              top: Math.max(16, Math.min((containerRef.current?.clientHeight || 600) - 240, inlineEditor.screenY)),
              width: Math.max(220, inlineEditor.width),
            }}
          >
            <div className="flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 mb-1.5 shadow-xl">
              {inlineEditor.kind === 'sticky' ? (
                <div className="flex items-center gap-1.5">
                  {STICKY_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setInlineEditor((prev) => (prev ? { ...prev, color: c } : null));
                        updateStickyVisuals(inlineEditor.group, c);
                      }}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        inlineEditor.color.id === c.id ? 'ring-2 ring-purple-600 scale-110' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: c.bg }}
                    />
                  ))}
                </div>
              ) : (
                <span className="text-[11px] font-extrabold text-purple-600">Nodo de Mapa Mental</span>
              )}
              <button
                type="button"
                onClick={() => handleSaveInlineEditor(tempEditorText, inlineEditor.color)}
                className="px-2.5 py-0.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3 h-3 stroke-[3]" /> Listo
              </button>
            </div>
            <div
              className="p-3 rounded-2xl shadow-2xl border"
              style={{
                backgroundColor: inlineEditor.kind === 'sticky' ? inlineEditor.color.bg : '#ffffff',
                borderColor: inlineEditor.kind === 'sticky' ? inlineEditor.color.border : '#c084fc',
              }}
            >
              <textarea
                autoFocus
                value={tempEditorText}
                onChange={(e) => setTempEditorText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
                    handleSaveInlineEditor(tempEditorText, inlineEditor.color);
                  }
                }}
                placeholder="Escribe aquí..."
                rows={3}
                className="w-full bg-transparent resize-none outline-none text-sm font-medium leading-relaxed"
                style={{ color: inlineEditor.kind === 'sticky' ? inlineEditor.color.text : '#0f172a' }}
              />
            </div>
          </div>
        )}

        {/* Overlays: Cursores en vivo + Reacciones + Comentarios con pines */}
        <LiveCursorsOverlay
          participants={realtime.participants}
          viewportTransform={viewportTransform}
          reactions={realtime.reactions}
        />

        {showComments && !presentationFrames && (
          <CommentsOverlay
            comments={comments}
            viewportTransform={viewportTransform}
            showResolved={false}
            activeCommentId={activeCommentId}
            pendingPin={pendingCommentPin}
            onSelectComment={setActiveCommentId}
            onCreateComment={handleCreateComment}
            onCancelPending={() => setPendingCommentPin(null)}
            onReplyComment={handleReplyComment}
            onToggleResolve={handleToggleResolveComment}
            onDeleteComment={handleDeleteComment}
          />
        )}

        {/* 3. TOOLBAR FLOTANTE PRINCIPAL */}
        {!presentationFrames && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-1.5 shadow-2xl flex items-center gap-1 max-w-[calc(100vw-1.5rem)] overflow-x-auto no-scrollbar">
            {!readOnly && (
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className={`p-2.5 rounded-xl transition cursor-pointer ${
                  activeTool === 'select'
                    ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Seleccionar [V]"
              >
                <MousePointer className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTool('pan')}
              className={`p-2.5 rounded-xl transition cursor-pointer ${
                activeTool === 'pan'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Mover lienzo [H / Espacio]"
            >
              <Hand className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTool('comment')}
              className={`p-2.5 rounded-xl transition cursor-pointer ${
                activeTool === 'comment'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Añadir comentario en el lienzo [L]"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            {!readOnly && (
              <>
                <div className="w-px h-6 bg-slate-200 dark:bg-slate-800 mx-0.5" />

                <button type="button" onClick={() => setActiveTool('draw')} className={`p-2.5 rounded-xl transition cursor-pointer ${activeTool === 'draw' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`} title="Lápiz [P]">
                  <Pencil className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setActiveTool('highlighter')} className={`p-2.5 rounded-xl transition cursor-pointer ${activeTool === 'highlighter' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`} title="Resaltador [B]">
                  <Highlighter className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setActiveTool('eraser')} className={`p-2.5 rounded-xl transition cursor-pointer ${activeTool === 'eraser' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`} title="Borrador [E]">
                  <Eraser className="w-4 h-4" />
                </button>
                <input
                  type="color"
                  value={currentColor}
                  onChange={(e) => setCurrentColor(e.target.value)}
                  className="w-7 h-7 rounded-lg cursor-pointer border-0 bg-transparent p-0"
                  title="Color activo"
                />

                <div className="w-px h-6 bg-slate-200 dark:bg-slate-800 mx-0.5" />

                <button type="button" onClick={addText} className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Texto [T]">
                  <Type className="w-4 h-4" />
                </button>

                {/* Post-its */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setShowShapesDropdown(false);
                      setShowFramesDropdown(false);
                      addStickyNote(selectedStickyColor);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setShowShapesDropdown(false);
                      setShowFramesDropdown(false);
                      setShowStickersModal(false);
                      setShowStickyPalette(!showStickyPalette);
                    }}
                    className="p-2.5 rounded-xl text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer flex items-center gap-1"
                    title="Post-It [N / S] (clic derecho para color)"
                  >
                    <StickyNote className="w-4 h-4" />
                    <span className={`w-2 h-2 rounded-full ${selectedStickyColor.dotColor}`} />
                  </button>
                </div>

                {/* Conector Inteligente [A] */}
                <button
                  type="button"
                  onClick={() => setActiveTool(activeTool === 'connector' ? 'select' : 'connector')}
                  className={`p-2.5 rounded-xl transition cursor-pointer ${
                    activeTool === 'connector'
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                      : 'text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/40'
                  }`}
                  title="Conector Inteligente [A] — Haz clic en dos objetos para unirlos dinámicamente"
                >
                  <Waypoints className="w-4 h-4" />
                </button>

                {/* Mapa Mental [M] */}
                <button
                  type="button"
                  onClick={addMindMapRoot}
                  className="p-2.5 rounded-xl text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 cursor-pointer"
                  title="Mapa Mental [M] — Usa Tab sobre un nodo para crear ramas"
                >
                  <GitBranch className="w-4 h-4" />
                </button>

                {/* Formas */}
                <button
                  type="button"
                  onClick={() => {
                    setShowFramesDropdown(false);
                    setShowStickyPalette(false);
                    setShowStickersModal(false);
                    setShowShapesDropdown(!showShapesDropdown);
                  }}
                  className={`p-2.5 rounded-xl transition cursor-pointer flex items-center gap-0.5 ${
                    showShapesDropdown
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Formas [R, Q, C]"
                >
                  <Square className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>

                {/* Marcos Contenedores */}
                <button
                  type="button"
                  onClick={() => {
                    setShowShapesDropdown(false);
                    setShowStickyPalette(false);
                    setShowStickersModal(false);
                    setShowFramesDropdown(!showFramesDropdown);
                  }}
                  className={`p-2.5 rounded-xl transition cursor-pointer ${
                    showFramesDropdown
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Marcos Contenedores (Frames)"
                >
                  <Columns className="w-4 h-4" />
                </button>

                <button type="button" onClick={() => setShowStickersModal(!showStickersModal)} className="p-2.5 rounded-xl text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer" title="Stickers y Badges [K]">
                  <SmilePlus className="w-4 h-4" />
                </button>

                <button type="button" onClick={() => fileInputRef.current?.click()} className="p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Subir imagen (también puedes pegar con Ctrl+V o arrastrar)">
                  <ImageIcon className="w-4 h-4" />
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadAndInsertFile(f);
                    e.target.value = '';
                  }}
                  accept="image/*"
                  className="hidden"
                />

                <div className="w-px h-6 bg-slate-200 dark:bg-slate-800 mx-0.5" />

                <button type="button" onClick={() => setShowTemplatesSidebar(!showTemplatesSidebar)} className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 hover:bg-purple-100 cursor-pointer" title="Plantillas Miro">
                  <LayoutTemplate className="w-4 h-4" />
                </button>

                {!publicToken && (
                  <button
                    type="button"
                    onClick={() => setShowAiModal(true)}
                    className="px-2.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-md shadow-purple-500/25"
                    title="Generar diagramas y mapas mentales con ROMITA IA"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">IA</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Popovers de Post-It, Formas y Marcos (fuera del contenedor overflow-x-auto para que nunca se recorten) */}
        {!presentationFrames && !readOnly && showStickyPalette && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 w-48 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl p-2 space-y-1 animate-scaleUp">
            <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 dark:border-slate-800 mb-1">
              <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">Color de Post-It</span>
              <button type="button" onClick={() => setShowStickyPalette(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            {STICKY_COLORS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setSelectedStickyColor(opt);
                  addStickyNote(opt);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <span className="w-3.5 h-3.5 rounded-md border" style={{ backgroundColor: opt.bg, borderColor: opt.border }} />
                <span>{opt.name}</span>
              </button>
            ))}
          </div>
        )}

        {!presentationFrames && !readOnly && showShapesDropdown && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 w-56 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl p-2 space-y-1 animate-scaleUp">
            <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 dark:border-slate-800 mb-1">
              <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">Insertar Forma</span>
              <button type="button" onClick={() => setShowShapesDropdown(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            <button type="button" onClick={() => addShape('rect')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"><span className="flex items-center gap-2"><Square className="w-4 h-4 text-purple-600" /> Rectángulo</span><span className="text-[10px] font-mono text-slate-400">R</span></button>
            <button type="button" onClick={() => addShape('square')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"><span className="flex items-center gap-2"><Square className="w-4 h-4 text-indigo-600" /> Cuadrado</span><span className="text-[10px] font-mono text-slate-400">Q</span></button>
            <button type="button" onClick={() => addShape('circle')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"><span className="flex items-center gap-2"><Circle className="w-4 h-4 text-emerald-600" /> Círculo</span><span className="text-[10px] font-mono text-slate-400">C</span></button>
            <button type="button" onClick={() => addShape('triangle')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"><Triangle className="w-4 h-4 text-amber-600" /> Triángulo</button>
            <button type="button" onClick={() => addShape('diamond')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"><Diamond className="w-4 h-4 text-pink-600" /> Rombo</button>
            <button type="button" onClick={() => addShape('arrow')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"><MoveRight className="w-4 h-4 text-cyan-600" /> Flecha Libre</button>
            <button type="button" onClick={() => addShape('line')} className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"><Minus className="w-4 h-4 text-slate-500" /> Línea</button>
            <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1">
              {(['soft', 'solid-white', 'outline', 'solid-color'] as ShapeFillMode[]).map((m) => (
                <button key={m} type="button" onClick={() => setShapeFillMode(m)} className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${shapeFillMode === m ? 'bg-purple-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                  {m === 'soft' ? 'Suave' : m === 'solid-white' ? 'Blanco' : m === 'outline' ? 'Borde' : 'Sólido'}
                </button>
              ))}
            </div>
          </div>
        )}

        {!presentationFrames && !readOnly && showFramesDropdown && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 w-52 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl p-2 space-y-1 animate-scaleUp">
            <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 dark:border-slate-800 mb-1">
              <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">Marco Contenedor</span>
              <button type="button" onClick={() => setShowFramesDropdown(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
            <button type="button" onClick={() => addFrame('16:9')} className="w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">Presentación (16:9)</button>
            <button type="button" onClick={() => addFrame('1:1')} className="w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">Post Cuadrado (1:1)</button>
            <button type="button" onClick={() => addFrame('9:16')} className="w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">Story / Reel (9:16)</button>
            <button type="button" onClick={() => addFrame('a4')} className="w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">Documento A4</button>
          </div>
        )}

        {/* Modal Stickers */}
        {showStickersModal && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 w-80 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800 mb-3">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button type="button" onClick={() => setStickersCategory('reactions')} className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${stickersCategory === 'reactions' ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-white' : 'text-slate-500'}`}>Reacciones</button>
                <button type="button" onClick={() => setStickersCategory('badges')} className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${stickersCategory === 'badges' ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-white' : 'text-slate-500'}`}>Badges</button>
              </div>
              <button type="button" onClick={() => setShowStickersModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {stickersCategory === 'reactions' ? (
              <div className="grid grid-cols-5 gap-2 max-h-56 overflow-y-auto p-1">
                {STICKERS_CATALOG.filter((s) => s.category === 'reactions').map((st) => (
                  <button key={st.id} type="button" onClick={() => addSticker(st)} className="h-11 flex items-center justify-center text-2xl rounded-2xl bg-slate-50 dark:bg-slate-800 hover:bg-purple-50 hover:scale-110 transition cursor-pointer">
                    {st.emoji}
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto p-1">
                {STICKERS_CATALOG.filter((s) => s.category === 'badges').map((st) => (
                  <button key={st.id} type="button" onClick={() => addSticker(st)} className="w-full p-2.5 rounded-2xl text-left font-bold text-xs flex items-center justify-between border cursor-pointer" style={{ backgroundColor: st.badge?.bg, color: st.badge?.textColor, borderColor: st.badge?.border }}>
                    <span>{st.badge?.text}</span>
                    <span className="text-[10px] opacity-75">Insertar</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Controles de Zoom + Minimapa Interactivo Real */}
        {!presentationFrames && (
          <>
            <div className="absolute bottom-6 right-6 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-1.5 shadow-2xl flex items-center gap-1">
              <button type="button" onClick={() => applyZoom(-0.2)} className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Alejar [-]"><ZoomOut className="w-4 h-4" /></button>
              <div className="relative">
                <button type="button" onClick={() => setShowZoomDropdown(!showZoomDropdown)} className="px-2 py-1 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer flex items-center gap-1">
                  <span>{zoomLevel}%</span>
                  <ChevronDown className="w-3 h-3 opacity-60" />
                </button>
                {showZoomDropdown && (
                  <div onMouseLeave={() => setShowZoomDropdown(false)} className="absolute bottom-full right-0 mb-2 w-40 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl z-50 p-2 space-y-1">
                    <button type="button" onClick={fitToContent} className="w-full px-3 py-1.5 rounded-lg text-left text-xs font-bold text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950 flex items-center justify-between cursor-pointer"><span>Ajustar todo</span><span className="font-mono text-[10px]">F</span></button>
                    {[25, 50, 75, 100, 150, 200].map((v) => (
                      <button key={v} type="button" onClick={() => setExactZoom(v)} className="w-full px-3 py-1 rounded-lg text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer">{v}%</button>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" onClick={() => applyZoom(0.2)} className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Acercar [+]"><ZoomIn className="w-4 h-4" /></button>
              <button type="button" onClick={fitToContent} className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer" title="Ajustar al contenido [F]"><Maximize className="w-4 h-4" /></button>
            </div>

            {showMinimap && (
              <div className="absolute bottom-20 right-6 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-2xl p-1.5 shadow-xl hidden md:block">
                <canvas
                  ref={minimapCanvasRef}
                  onClick={handleMinimapClick}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 cursor-crosshair block"
                  title="Haz clic para navegar rápidamente por el lienzo"
                />
              </div>
            )}
          </>
        )}

        {/* Sidebar Plantillas */}
        {showTemplatesSidebar && (
          <div className="absolute top-4 left-4 bottom-24 w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-2xl z-30 flex flex-col overflow-y-auto animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-600" /> Plantillas Miro
              </h3>
              <button type="button" onClick={() => setShowTemplatesSidebar(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-2.5">
              {[
                { id: 'kanban' as const, title: 'Tablero Kanban (3 Col)', desc: 'Por hacer, En proceso, Terminado', icon: Kanban, bg: 'bg-purple-50 text-purple-600' },
                { id: 'swot' as const, title: 'Matriz FODA / SWOT', desc: 'Análisis estratégico en 4 cuadrantes', icon: LayoutTemplate, bg: 'bg-emerald-50 text-emerald-600' },
                { id: 'retro' as const, title: 'Sprint Retrospectiva', desc: 'Qué salió bien, Qué mejorar, Acciones', icon: Columns, bg: 'bg-amber-50 text-amber-600' },
                { id: 'journey' as const, title: 'User Journey Conectado', desc: '5 etapas con conectores inteligentes', icon: Waypoints, bg: 'bg-sky-50 text-sky-600' },
                { id: 'rotulo' as const, title: 'Rótulo de Proyecto', desc: 'Ficha técnica y nombre de campaña', icon: Layers, bg: 'bg-slate-900 text-white' },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => insertTemplate(t.id)}
                    className="w-full p-3 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 text-left transition flex items-center gap-3 cursor-pointer"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${t.bg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">{t.title}</h4>
                      <p className="text-[10px] text-slate-400">{t.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Drawer de Historial de Versiones */}
        <VersionHistoryDrawer
          isOpen={showVersionsDrawer}
          versions={versions}
          onClose={() => setShowVersionsDrawer(false)}
          onSaveSnapshot={handleSaveSnapshot}
          onRestoreVersion={handleRestoreVersion}
        />

        {/* Barra de Modo Presentación */}
        {presentationFrames && (
          <PresentationModeBar
            frames={presentationFrames}
            currentIndex={presentationIndex}
            onNavigate={navigatePresentation}
            onExportCurrentFrame={exportCurrentPresentationFrame}
            onExit={() => setPresentationFrames(null)}
          />
        )}

        {/* Modal Atajos */}
        {showShortcutsModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-purple-600" />
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Atajos y Gestos Miro</h3>
                </div>
                <button type="button" onClick={() => setShowShortcutsModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs max-h-[65vh] overflow-y-auto">
                {[
                  ['Seleccionar / Mano', 'V / H o Espacio'],
                  ['Conector Inteligente', 'A'],
                  ['Mapa Mental / + Rama', 'M / Tab'],
                  ['Comentario en lienzo', 'L'],
                  ['Post-It / Texto', 'N / T'],
                  ['Rectángulo / Círculo', 'R / C'],
                  ['Copiar / Pegar / Duplicar', 'Ctrl+C / V / D'],
                  ['Pegar imagen', 'Ctrl+V o Arrastrar'],
                  ['Agrupar selección', 'Ctrl+G'],
                  ['Ajustar todo / Zoom 100%', 'F / 0'],
                  ['Deshacer / Rehacer', 'Ctrl+Z / Ctrl+Y'],
                  ['Guardar', 'Ctrl+S'],
                ].map(([label, kbd]) => (
                  <div key={label} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{label}</span>
                    <kbd className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 font-mono text-[10px] font-bold">{kbd}</kbd>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1.5"><Laptop className="w-4 h-4 text-purple-500" /> Trackpad: 2 dedos para mover, pellizcar para zoom</span>
                <button type="button" onClick={() => setShowShortcutsModal(false)} className="px-4 py-1.5 rounded-xl bg-purple-600 text-white font-bold cursor-pointer">Listo</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modales externos */}
      {showShareModal && !publicToken && (
        <WhiteboardShareModal
          isOpen={showShareModal}
          whiteboardId={whiteboardId}
          onClose={() => setShowShareModal(false)}
        />
      )}

      <AiBoardGeneratorModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        onGenerate={handleAiGenerate}
      />
    </div>
  );
};

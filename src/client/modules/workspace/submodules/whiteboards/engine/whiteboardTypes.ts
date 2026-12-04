export type ActiveTool =
  | 'select'
  | 'pan'
  | 'draw'
  | 'highlighter'
  | 'eraser'
  | 'text'
  | 'sticky'
  | 'shape'
  | 'connector'
  | 'mindmap'
  | 'comment'
  | 'frame';

export type BgType = 'dots' | 'grid' | 'lines' | 'solid';
export type ShapeFillMode = 'soft' | 'solid-white' | 'solid-color' | 'outline';
export type ConnectorStyle = 'straight' | 'curved' | 'elbow';

export interface StickyColorOption {
  id: string;
  name: string;
  bg: string;
  border: string;
  text: string;
  tape: string;
  dotColor: string;
}

export const STICKY_COLORS: StickyColorOption[] = [
  { id: 'yellow', name: 'Canario', bg: '#fef08a', border: '#fde047', text: '#713f12', tape: '#fef9c3', dotColor: 'bg-yellow-300' },
  { id: 'orange', name: 'Melocotón', bg: '#fed7aa', border: '#fdba74', text: '#7c2d12', tape: '#ffedd5', dotColor: 'bg-orange-300' },
  { id: 'pink', name: 'Rosa Coral', bg: '#fbcfe8', border: '#f472b6', text: '#831843', tape: '#fdf2f8', dotColor: 'bg-pink-300' },
  { id: 'purple', name: 'Lavanda', bg: '#e9d5ff', border: '#c084fc', text: '#581c87', tape: '#f3e8ff', dotColor: 'bg-purple-300' },
  { id: 'blue', name: 'Azul Cielo', bg: '#bae6fd', border: '#38bdf8', text: '#0c4a6e', tape: '#e0f2fe', dotColor: 'bg-sky-300' },
  { id: 'green', name: 'Menta', bg: '#bbf7d0', border: '#4ade80', text: '#064e3b', tape: '#dcfce7', dotColor: 'bg-emerald-300' },
  { id: 'slate', name: 'Grafito', bg: '#1e293b', border: '#334155', text: '#f8fafc', tape: '#475569', dotColor: 'bg-slate-800' },
];

export interface ConnectorMeta {
  fromId: string;
  toId: string;
  style: ConnectorStyle;
  color: string;
  strokeWidth: number;
  dashed?: boolean;
  label?: string;
}

export interface LiveParticipant {
  clientId: string;
  userId: string;
  name: string;
  avatar?: string;
  color: string;
  role: 'editor' | 'viewer';
  cursor?: { x: number; y: number } | null;
  viewport?: number[] | null;
  selectedIds?: string[];
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  name: string;
  x: number; // 0..1 relative screen x
  createdAt: number;
}

export interface FrameInfo {
  wbId: string;
  title: string;
  left: number;
  top: number;
  width: number;
  height: number;
  obj: any;
}

export interface AiBoardBlueprint {
  title: string;
  mode: 'mindmap' | 'flowchart' | 'brainstorm' | 'journey';
  nodes: Array<{
    id: string;
    label: string;
    group?: string;
    color?: string;
  }>;
  edges: Array<{
    from: string;
    to: string;
    label?: string;
  }>;
}

export const CUSTOM_FABRIC_PROPS = [
  'wbId',
  'wbType',
  'wbLocked',
  'wbFrameId',
  'wbFrameTitle',
  'wbConnector',
  'wbMindMapRoot',
  'wbMindMapParentId',
  'wbMindMapDepth',
  'isSticky',
  'isFrame',
];

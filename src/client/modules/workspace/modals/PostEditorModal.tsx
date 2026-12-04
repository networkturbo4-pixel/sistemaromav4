import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../../context/AppContext';
import { UniversalMediaEmbed } from '../../../components/UniversalMediaEmbed';
import {
  LayoutGrid,
  Lightbulb,
  PenTool,
  CheckCircle2,
  Send,
  Archive,
  Check,
  X,
  Sparkles,
  MessageSquare,
  ChevronDown,
  RotateCcw,
  RotateCw,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Smile,
  Hash,
  RefreshCw,
  ImageIcon,
  Eye,
  UploadCloud,
  Trash2,
  Link as LinkIcon,
  ClipboardPaste,
  ArrowRight,
  ArrowLeft,
  Download,
  ShieldCheck,
  Layers,
  Plus,
  Zap,
  Target,
  Palette,
  Wand2,
  Loader2,
  Maximize2,
  Tv,
  Smartphone,
  AlertCircle,
  Eraser,
  Calendar,
  ChevronRight,
} from 'lucide-react';
import {
  WorkspacePost,
  SocialPostPlatform,
  SocialPostStatus,
} from '../../../../shared/types';
import { applyUnicodeFormatToTextarea, stripHtmlToCleanText } from '../../../utils/textFormat';
import { SocialFeedMockup } from './components/SocialFeedMockup';
import {
  ModernDatePickerCard,
  ModernSelect,
} from './components/ModernDateAndSelectControls';

interface PostEditorModalProps {
  isOpen: boolean;
  editingPost: Partial<WorkspacePost> | null;
  setEditingPost: React.Dispatch<React.SetStateAction<Partial<WorkspacePost> | null>>;
  onClose: () => void;
  onSavePost: () => void;
  postModalTab: 'grid_idea' | 'design' | 'approval' | 'comments';
  setPostModalTab: (tab: 'grid_idea' | 'design' | 'approval' | 'comments') => void;
  tenant: { name: string; logoUrl?: string };
  toast: (msg: string, type?: 'info' | 'success' | 'error') => void;
  isUploadingRef: boolean;
  isUploadingFinalArt: boolean;
  handleUploadMediaFile: (file: File, target: 'reference' | 'finalArt') => Promise<void>;
  onOpenLightbox: (url: string) => void;
  onOpenPaintModal: () => void;
}

export const PostEditorModal: React.FC<PostEditorModalProps> = ({
  isOpen,
  editingPost,
  setEditingPost,
  onClose,
  onSavePost,
  postModalTab,
  setPostModalTab,
  tenant,
  toast,
  isUploadingRef,
  isUploadingFinalArt,
  handleUploadMediaFile,
  onOpenLightbox,
  onOpenPaintModal,
}) => {
  const [isDraggingRef, setIsDraggingRef] = useState(false);
  const [isDraggingFinal, setIsDraggingFinal] = useState(false);
  const [romitaDropdownOpen, setRomitaDropdownOpen] = useState(false);
  const [activeMilestoneId, setActiveMilestoneId] = useState<string | null>(null);
  const [activeFinalArtCardId, setActiveFinalArtCardId] = useState<string | null>(null);
  const [expandedCompletedMilestones, setExpandedCompletedMilestones] = useState<Record<string, boolean>>({});
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
  const [rightColumnView, setRightColumnView] = useState<'reference' | 'final_art'>('reference');
  const [mobileMetaOpen, setMobileMetaOpen] = useState(false);
  const [refImageError, setRefImageError] = useState(false);
  const [finalArtImageError, setFinalArtImageError] = useState(false);
  const [copyViewMode, setCopyViewMode] = useState<'edit' | 'preview'>('edit');
  const [isGeneratingWithAI, setIsGeneratingWithAI] = useState(false);
  const [aiGenerationLabel, setAiGenerationLabel] = useState('');

  const { apiFetch } = useApp();

  useEffect(() => {
    if (isOpen && editingPost) {
      setRefImageError(false);
      setFinalArtImageError(false);
      setMobileMetaOpen(false);
      const hasPendingRef = (editingPost.milestones || []).some(
        (m) => m.section === 'reference' && !m.completed
      );
      if (hasPendingRef) {
        setRightColumnView('reference');
      } else if (editingPost.activeMediaStage) {
        setRightColumnView(editingPost.activeMediaStage);
      } else {
        setRightColumnView(editingPost.finalArtMediaUrl ? 'final_art' : 'reference');
      }
      let needsUpdate = false;
      let cleanCopy = editingPost.copy;
      let cleanBrief = editingPost.designerBrief;

      if (
        editingPost.copy &&
        (/<[a-z!][\s\S]*>/i.test(editingPost.copy) ||
          editingPost.copy.includes('data-path-to-node') ||
          editingPost.copy.includes('rn<'))
      ) {
        cleanCopy = stripHtmlToCleanText(editingPost.copy);
        needsUpdate = true;
      }
      if (
        editingPost.designerBrief &&
        (/<[a-z!][\s\S]*>/i.test(editingPost.designerBrief) ||
          editingPost.designerBrief.includes('data-path-to-node') ||
          editingPost.designerBrief.includes('rn<'))
      ) {
        cleanBrief = stripHtmlToCleanText(editingPost.designerBrief);
        needsUpdate = true;
      }

      // Hidratar comentarios públicos previos que aún no tengan hito vinculado
      const existingMilestones = editingPost.milestones || [];
      const linkedCommentIds = new Set(
        existingMilestones.map((m) => m.commentId).filter(Boolean)
      );
      const unlinkedComments = (editingPost.comments || []).filter(
        (c) => !linkedCommentIds.has(c.id)
      );
      let hydratedMilestones = existingMilestones;
      if (unlinkedComments.length > 0) {
        const added = unlinkedComments.map((c, idx) => {
          const imgMatch = c.text?.match(/\n?\[Imagen Adjunta\]:\s*(\S+)/);
          const cleanText = imgMatch
            ? c.text.replace(/\n?\[Imagen Adjunta\]:\s*\S+/, '').trim()
            : c.text;
          const attachedImg = imgMatch ? imgMatch[1] : null;
          const targetSection: 'reference' | 'final_art' =
            c.tab === 'idea'
              ? 'reference'
              : editingPost.finalArtMediaUrl
              ? 'final_art'
              : 'reference';
          return {
            id: `m-comm-${c.id}`,
            stepNumber: existingMilestones.length + idx + 1,
            title: `Comentario de ${c.author || 'Cliente'}`,
            completed: false,
            description: cleanText || '',
            section: targetSection,
            source: 'client_comment' as const,
            commentId: c.id,
            author: c.author || 'Cliente',
            createdAt: c.createdAt,
            attachments: attachedImg
              ? [{ name: 'Captura del cliente', url: attachedImg }]
              : [],
          };
        });
        hydratedMilestones = [...existingMilestones, ...added];
        needsUpdate = true;
      }

      if (needsUpdate) {
        setEditingPost((prev) =>
          prev
            ? {
                ...prev,
                copy: cleanCopy,
                designerBrief: cleanBrief,
                milestones: hydratedMilestones,
              }
            : null
        );
      }
    }
  }, [isOpen, editingPost?.id]);

  // Sincronización en tiempo real de comentarios en la modal del editor
  const knownEditorCommentIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen || !editingPost?.id) return;

    // Inicializar IDs conocidos
    const idSet = new Set<string>();
    editingPost.comments?.forEach((c) => idSet.add(c.id));
    knownEditorCommentIdsRef.current = idSet;

    const interval = setInterval(async () => {
      try {
        const json = await apiFetch<{ post: any }>(`/api/workspace/posts/${editingPost.id}`).catch(() => null);
        if (!json || !json.post) return;
        const freshPost = json.post;
        if (!Array.isArray(freshPost.comments)) return;

        let hasNewComments = false;
        let latestComment: any = null;

        freshPost.comments.forEach((c: any) => {
          if (!knownEditorCommentIdsRef.current.has(c.id)) {
            knownEditorCommentIdsRef.current.add(c.id);
            hasNewComments = true;
            latestComment = c;
          }
        });

        if (hasNewComments) {
          setEditingPost((prev) => {
            if (!prev) return null;
            const currentMilestones = prev.milestones || [];
            const existingIds = new Set(currentMilestones.map((m) => m.id));
            const existingCommentIds = new Set(
              currentMilestones.map((m) => m.commentId).filter(Boolean)
            );
            const incomingClientMilestones = Array.isArray(freshPost.milestones)
              ? freshPost.milestones.filter(
                  (fm: any) =>
                    (fm.source === 'client_comment' || fm.commentId) &&
                    !existingIds.has(fm.id) &&
                    (!fm.commentId || !existingCommentIds.has(fm.commentId))
                )
              : [];
            return {
              ...prev,
              comments: freshPost.comments,
              milestones: [...currentMilestones, ...incomingClientMilestones],
            };
          });

          // Chime de audio
          try {
            const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.15);
            gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.28);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.28);
          } catch {}

          if (latestComment) {
            toast(`💬 Nuevo comentario de ${latestComment.author}`, 'info');

            if ('Notification' in window && Notification.permission === 'granted') {
              try {
                new Notification(`💬 Nuevo comentario de ${latestComment.author}`, {
                  body: latestComment.text.replace(/\n?\[Imagen Adjunta\]:\s*\S+/, '').slice(0, 80),
                  icon: '/favicon.ico',
                });
              } catch {}
            }
          }
        }
      } catch {
        // Polling silencioso
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [isOpen, editingPost?.id]);

  const STATUS_LIST: {
    id: SocialPostStatus;
    label: string;
    icon: React.ElementType;
    color: string;
    badge: string;
    desc: string;
  }[] = [
    {
      id: 'idea',
      label: '1. Idea / Borrador',
      icon: Lightbulb,
      color: 'text-amber-500',
      badge: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      desc: 'Concepto y copy en desarrollo',
    },
    {
      id: 'design',
      label: '2. En Diseño',
      icon: PenTool,
      color: 'text-indigo-500',
      badge: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      desc: 'Producción gráfica en proceso',
    },
    {
      id: 'approved',
      label: '3. Aprobado Cliente',
      icon: CheckCircle2,
      color: 'text-emerald-500',
      badge: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      desc: 'Validado por el cliente',
    },
    {
      id: 'published',
      label: '4. Publicado',
      icon: Send,
      color: 'text-sky-500',
      badge: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
      desc: 'En vivo en redes sociales',
    },
    {
      id: 'archived',
      label: 'Archivado',
      icon: Archive,
      color: 'text-slate-500',
      badge: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
      desc: 'Guardado en histórico',
    },
  ];

  const currentStatusObj =
    STATUS_LIST.find((s) => s.id === (editingPost?.status || 'idea')) || STATUS_LIST[0];
  const CurrentStatusIcon = currentStatusObj.icon;

  const hasHtmlInCopy = /<[a-z][\s\S]*>/i.test(editingPost?.copy || '');

  const handleCleanCopyHtml = () => {
    if (!editingPost?.copy) return;
    const cleaned = stripHtmlToCleanText(editingPost.copy);
    setEditingPost((prev) => (prev ? { ...prev, copy: cleaned } : null));
    toast('Texto limpio de etiquetas HTML', 'success');
  };

  const getPlatformCharLimit = () => {
    const plats = editingPost?.platforms || [];
    if (plats.includes('x' as any)) return { name: 'X (Twitter)', limit: 280, strict: true };
    if (plats.includes('instagram' as any)) return { name: 'Instagram', limit: 2200, strict: false };
    if (plats.includes('tiktok' as any)) return { name: 'TikTok', limit: 2200, strict: false };
    if (plats.includes('linkedin' as any)) return { name: 'LinkedIn', limit: 3000, strict: false };
    return { name: 'Estándar', limit: 5000, strict: false };
  };

  const referenceFileInputRef = useRef<HTMLInputElement | null>(null);
  const finalArtFileInputRef = useRef<HTMLInputElement | null>(null);
  const milestoneFileInputRef = useRef<HTMLInputElement | null>(null);
  const finalArtCardInputRef = useRef<HTMLInputElement | null>(null);
  const copyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const briefTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  if (!isOpen || !editingPost) return null;

  const handleDownloadImage = async (url?: string, filename?: string) => {
    if (!url) {
      toast('No hay archivo para descargar', 'info');
      return;
    }
    const safeName = (filename || 'imagen-post.png').replace(/[^\w.\-\s]/g, '_');
    try {
      if (url.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = url;
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    } catch {
      window.open(url, '_blank');
    }
  };

  const handleFinalArtCardFileUpload = (file?: File, targetCardId?: string) => {
    const cardId = targetCardId || activeFinalArtCardId;
    if (!file || !cardId) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      const updated = (editingPost?.finalArtCards || []).map((c) =>
        c.id === cardId ? { ...c, mediaUrl: dataUrl, mediaName: file.name } : c
      );
      setEditingPost((prev) => (prev ? { ...prev, finalArtCards: updated } : null));
      toast('Imagen cargada en la tarjeta', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleClipboardPaste = (e: React.ClipboardEvent) => {
    if (!e.clipboardData || !e.clipboardData.files || e.clipboardData.files.length === 0) return;
    const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
    if (file) {
      e.preventDefault();
      const target = rightColumnView === 'reference' ? 'reference' : 'finalArt';
      handleUploadMediaFile(file, target);
    }
  };

  const handleMilestoneFileUpload = (file?: File) => {
    if (!file || !activeMilestoneId) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      const updated = (editingPost?.milestones || []).map((m) => {
        if (m.id === activeMilestoneId) {
          const currentAtts = m.attachments || [];
          return {
            ...m,
            attachments: [...currentAtts, { name: file.name, url: dataUrl }],
          };
        }
        return m;
      });
      setEditingPost((prev) => (prev ? { ...prev, milestones: updated } : null));
      toast('Imagen adjuntada al avance', 'success');
    };
    reader.readAsDataURL(file);
  };

  const handleMilestonePaste = (e: React.ClipboardEvent, milestoneId: string) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          e.stopPropagation();
          const reader = new FileReader();
          reader.onload = (ev) => {
            const dataUrl = ev.target?.result as string;
            const updated = (editingPost?.milestones || []).map((m) => {
              if (m.id === milestoneId) {
                const currentAtts = m.attachments || [];
                return {
                  ...m,
                  attachments: [...currentAtts, { name: file.name || 'captura.png', url: dataUrl }],
                };
              }
              return m;
            });
            setEditingPost((prev) => (prev ? { ...prev, milestones: updated } : null));
            toast('Captura pegada en el avance', 'success');
          };
          reader.readAsDataURL(file);
          break;
        }
      }
    }
  };

  const removeMilestoneAttachment = (milestoneId: string, attIndex: number) => {
    const updated = (editingPost?.milestones || []).map((m) => {
      if (m.id === milestoneId) {
        const currentAtts = [...(m.attachments || [])];
        currentAtts.splice(attIndex, 1);
        return { ...m, attachments: currentAtts };
      }
      return m;
    });
    setEditingPost((prev) => (prev ? { ...prev, milestones: updated } : null));
  };

  const handleRomitaAIGenerate = async (mode: 'full' | 'hook' | 'cta' | 'aida' | 'brief' | 'improve') => {
    if (isGeneratingWithAI) return;
    setRomitaDropdownOpen(false);
    setIsGeneratingWithAI(true);

    const labels: Record<string, string> = {
      full: 'Copy Completo',
      hook: 'Ganchos Virales',
      cta: 'Llamados a la Acción',
      aida: 'Estructura AIDA',
      brief: 'Brief Creativo',
      improve: 'Mejora de Copy',
    };
    setAiGenerationLabel(labels[mode] || 'Copy Inteligente');

    // Timer de seguridad: garantiza que el skeleton nunca se quede trabado
    const safetyTimer = setTimeout(() => {
      setIsGeneratingWithAI(false);
      setAiGenerationLabel('');
    }, 7000);

    try {
      const res = await apiFetch<{
        success: boolean;
        text: string;
        modelUsed?: string;
      }>('/api/romita/generate-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editingPost?.title || '',
          brandName: editingPost?.brandName || editingPost?.clientName || '',
          contentPillar: editingPost?.contentPillar || 'General',
          platforms: editingPost?.platforms || ['instagram'],
          existingCopy: editingPost?.copy || '',
          mode,
        }),
      });

      clearTimeout(safetyTimer);

      if (res?.text) {
        if (mode === 'brief') {
          // Si el usuario pidió brief creativo, lo volcamos en el campo de brief para diseñador
          setEditingPost((prev) => (prev ? { ...prev, designerBrief: res.text } : null));
          toast('Brief para diseñador generado por Romita IA', 'success');
        } else if (mode === 'hook' || mode === 'cta') {
          // Si es hook o cta, lo anexamos de forma limpia
          setEditingPost((prev) => {
            if (!prev) return null;
            const current = prev.copy || '';
            return {
              ...prev,
              copy: current ? `${res.text}\n\n${current}` : res.text,
            };
          });
          toast(`Opciones generadas con éxito por Romita IA`, 'success');
        } else {
          // Modo full o aida o improve: actualiza el copy
          setEditingPost((prev) => (prev ? { ...prev, copy: res.text } : null));
          toast('Copy inteligente redactado con Romita IA', 'success');
        }
      }
    } catch (err: any) {
      clearTimeout(safetyTimer);
      toast(err.message || 'Error al generar texto con IA', 'error');
    } finally {
      clearTimeout(safetyTimer);
      setIsGeneratingWithAI(false);
      setAiGenerationLabel('');
    }
  };

  const applyTextFormat = (
    ref: React.RefObject<HTMLTextAreaElement | null>,
    fieldName: 'copy' | 'designerBrief',
    format: 'bold' | 'italic' | 'underline' | 'strikethrough' | 'bullet' | 'number'
  ) => {
    const el = ref.current;
    if (!el) return;
    const currentVal = (editingPost?.[fieldName] as string) || '';
    applyUnicodeFormatToTextarea(el, format, currentVal, (newVal) => {
      setEditingPost((prev) => (prev ? { ...prev, [fieldName]: newVal } : null));
    });
  };

  const applyFormatToTextarea = (
    ref: React.RefObject<HTMLTextAreaElement | null>,
    fieldName: 'copy' | 'designerBrief',
    prefix: string,
    suffix: string = prefix,
    defaultPlaceholder: string = 'texto'
  ) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const currentVal = (editingPost?.[fieldName] as string) || '';
    const selected = currentVal.substring(start, end);
    const middle = selected || defaultPlaceholder;
    const replacement = `${prefix}${middle}${suffix}`;
    const nextVal = currentVal.substring(0, start) + replacement + currentVal.substring(end);

    setEditingPost((prev) => (prev ? { ...prev, [fieldName]: nextVal } : null));

    setTimeout(() => {
      el.focus();
      if (selected) {
        el.setSelectionRange(start + prefix.length, start + replacement.length - suffix.length);
      } else {
        el.setSelectionRange(
          start + prefix.length,
          start + prefix.length + defaultPlaceholder.length
        );
      }
    }, 40);
  };

  const renderMetaFields = () => (
    <div className="space-y-5">
      {/* Concepto / Título */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <span>Concepto o título</span>
          <span className="text-rose-500">*</span>
        </label>
        <input
          type="text"
          required
          placeholder="Promoción especial de fin de semana"
          value={editingPost.title || ''}
          onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
          className="w-full px-3 py-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors duration-150"
        />
      </div>

      {/* Pilar de Contenido */}
      <div className="space-y-2">
        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <span>Pilar de contenido</span>
          <span className="text-rose-500">*</span>
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[
            'Educación',
            'Ventas',
            'Branding',
            'Entretenimiento',
            'Comunidad',
            'Testimonial',
          ].map((pillar) => {
            const isSelected = (editingPost.contentPillar || 'Educación') === pillar;
            return (
              <button
                key={pillar}
                type="button"
                onClick={() => setEditingPost({ ...editingPost, contentPillar: pillar })}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] flex items-center gap-1.5 cursor-pointer border ${
                  isSelected
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-500/70 text-indigo-700 dark:text-indigo-300'
                    : 'bg-white dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isSelected ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
                <span>{pillar}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Plataformas */}
      <div className="space-y-2">
        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
          <span>Plataformas</span>
          <span className="text-rose-500">*</span>
        </label>
        <div className="grid grid-cols-5 gap-1.5">
          {[
            {
              key: 'facebook',
              label: 'FB',
              name: 'Facebook',
              activeStyle: 'bg-[#1877F2] border-[#1877F2] text-white',
            },
            {
              key: 'instagram',
              label: 'IG',
              name: 'Instagram',
              activeStyle: 'bg-rose-600 border-rose-600 text-white',
            },
            {
              key: 'tiktok',
              label: 'TT',
              name: 'TikTok',
              activeStyle: 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-950',
            },
            {
              key: 'linkedin',
              label: 'IN',
              name: 'LinkedIn',
              activeStyle: 'bg-[#0A66C2] border-[#0A66C2] text-white',
            },
            {
              key: 'x',
              label: '𝕏',
              name: 'X / Twitter',
              activeStyle: 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-950',
            },
          ].map((plat) => {
            const isSelected = editingPost.platforms?.includes(plat.key as any);
            return (
              <button
                key={plat.key}
                type="button"
                title={plat.name}
                onClick={() => {
                  const cur = editingPost.platforms || [];
                  const next = isSelected
                    ? cur.filter((p) => p !== plat.key)
                    : [...cur, plat.key as SocialPostPlatform];
                  setEditingPost({ ...editingPost, platforms: next });
                }}
                className={`py-2 rounded-lg text-[11px] font-semibold transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.95] cursor-pointer border ${
                  isSelected
                    ? plat.activeStyle
                    : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/80 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {plat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fechas y Programación */}
      <div className="space-y-3 pt-4 border-t border-slate-200/70 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Programación y fechas
          </label>
          {editingPost.initialDate && (
            <span className="text-[11px] text-slate-400 font-mono tabular-nums flex items-center gap-1 shrink-0">
              <Calendar className="w-3 h-3 shrink-0" />
              <span>{editingPost.initialDate}</span>
            </span>
          )}
        </div>

        <ModernDatePickerCard
          label="Fecha límite de entrega"
          value={editingPost.deliveryDate || editingPost.scheduledDate || ''}
          onChange={(nextIso) =>
            setEditingPost({
              ...editingPost,
              deliveryDate: nextIso,
              scheduledDate: nextIso,
            })
          }
        />

        <div className="grid grid-cols-2 gap-2">
          <ModernSelect
            label="Periodicidad"
            value={editingPost.periodicity || 'Única vez'}
            options={['Única vez', 'Semanal', 'Quincenal', 'Mensual']}
            onChange={(nextVal) =>
              setEditingPost({ ...editingPost, periodicity: nextVal })
            }
            align="left"
          />

          <ModernSelect
            label="Recordatorio"
            value={editingPost.reminder || 'Ninguno'}
            options={['Ninguno', '1 hora antes', '1 día antes', '2 días antes']}
            onChange={(nextVal) =>
              setEditingPost({ ...editingPost, reminder: nextVal })
            }
            align="right"
          />
        </div>
      </div>
    </div>
  );

  return (
    <div
      onPaste={handleClipboardPaste}
      className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-slate-950/55 backdrop-blur-md animate-fadeIn"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/90 ring-1 ring-black/5 dark:ring-white/10 rounded-2xl w-full max-w-[98vw] 2xl:max-w-[1560px] h-[95vh] sm:h-[94vh] shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] flex flex-col overflow-hidden text-xs">
        {/* 1. CABECERA SUPERIOR TRANSLÚCIDA (OPTIMIZADA PARA MÓVIL Y DESKTOP) */}
        <div className="relative z-30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 py-3 sm:py-3.5 border-b border-slate-200/70 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl shrink-0">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 shrink-0">
                <LayoutGrid className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm sm:text-[15px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white truncate">
                    {editingPost.id ? 'Editar publicación' : 'Nueva publicación'}
                  </h3>
                  {editingPost.id && (
                    <span className="text-[10px] sm:text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md font-medium shrink-0">
                      #{editingPost.id.toString().slice(-4)}
                    </span>
                  )}
                </div>
                <p
                  className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                  title={`${editingPost.brandName || tenant.name} · ${editingPost.contentPillar || 'Contenido general'}`}
                >
                  {editingPost.brandName || tenant.name} · {editingPost.contentPillar || 'Contenido general'}
                </p>
              </div>
            </div>

            {/* Botón Cerrar visible arriba a la derecha en móvil */}
            <button
              type="button"
              onClick={onClose}
              className="sm:hidden p-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-[transform,background-color] duration-150 active:scale-[0.95] cursor-pointer shrink-0"
              title="Cerrar ventana"
              aria-label="Cerrar ventana"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Acciones y Selector de Estado */}
          <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
            {/* Dropdown de Estado Unificado */}
            <div className="relative flex-1 sm:flex-initial">
              <button
                type="button"
                onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                className={`w-full sm:w-auto justify-between sm:justify-start px-3 py-2 rounded-xl border font-medium text-xs transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] flex items-center gap-2 cursor-pointer whitespace-nowrap ${currentStatusObj.badge}`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <CurrentStatusIcon className={`w-3.5 h-3.5 shrink-0 ${currentStatusObj.color}`} />
                  <span className="truncate">{currentStatusObj.label}</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
              </button>

              {statusDropdownOpen && (
                <div className="origin-top-left sm:origin-top-right absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-64 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 ring-1 ring-black/5 dark:ring-white/10 rounded-xl shadow-xl p-1.5 z-40 space-y-0.5 animate-fadeIn">
                  <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                    Estado de la publicación
                  </div>
                  {STATUS_LIST.map((step) => {
                    const StepIcon = step.icon;
                    const isSelected = (editingPost.status || 'idea') === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => {
                          setEditingPost({
                            ...editingPost,
                            status: step.id,
                            clientApprovalStatus: step.id as any,
                          });
                          setStatusDropdownOpen(false);
                          toast(`Estado cambiado a: ${step.label}`, 'info');
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium transition-colors duration-150 flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${step.badge}`}>
                            <StepIcon className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-xs leading-tight truncate">{step.label}</p>
                            <p className="text-[11px] text-slate-400 font-normal leading-tight truncate mt-0.5">{step.desc}</p>
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 ml-2" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Botón Guardar */}
            <button
              type="button"
              onClick={onSavePost}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] shadow-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Guardar cambios</span>
            </button>

            {/* Botón Cerrar (Desktop) */}
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:flex p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-[transform,background-color,color] duration-150 active:scale-[0.95] cursor-pointer shrink-0"
              title="Cerrar ventana"
              aria-label="Cerrar ventana"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2. CONTENIDO PRINCIPAL: SIDEBAR IZQUIERDO PERSISTENTE (DESKTOP) + PANEL DE CONTENIDO */}
        <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto lg:overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70 dark:divide-slate-800/80">
          {/* SIDEBAR IZQUIERDO PERSISTENTE SOLO EN DESKTOP */}
          <div className="hidden lg:block w-72 2xl:w-80 p-5 overflow-y-auto bg-white dark:bg-slate-900 shrink-0">
            {renderMetaFields()}
          </div>

          {/* PANEL CENTRAL PRINCIPAL */}
          <div className="flex-1 overflow-y-visible lg:overflow-y-auto xl:overflow-hidden bg-[#F7F8FA] dark:bg-slate-950/50">
            <div className="grid grid-cols-1 xl:grid-cols-12 xl:h-full">
              {/* Acordeón Desplegable de Detalles y Programación SOLO EN MÓVIL/TABLET (Debajo de la imagen, contraído por defecto) */}
              <div className="lg:hidden order-2 px-4 pt-1 pb-2">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                  <button
                    type="button"
                    onClick={() => setMobileMetaOpen((o) => !o)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors duration-150"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                        Detalles y programación
                      </span>
                      <span className="text-[11px] text-slate-400 truncate block mt-0.5 tabular-nums">
                        {editingPost.title || 'Sin título'}
                        {editingPost.deliveryDate || editingPost.scheduledDate
                          ? ` · ${editingPost.deliveryDate || editingPost.scheduledDate}`
                          : ''}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        mobileMetaOpen ? 'rotate-180 text-indigo-600' : ''
                      }`}
                    />
                  </button>
                  {mobileMetaOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 animate-fadeIn">
                      {renderMetaFields()}
                    </div>
                  )}
                </div>
              </div>

              {/* Columna Centro: Copy + Brief / Hitos / QA (3ro en móvil, 1ro en desktop con scroll independiente) */}
              <div className="order-3 xl:order-1 xl:col-span-8 min-w-0 p-4 sm:p-5 lg:p-6 xl:h-full xl:overflow-y-auto space-y-5">
                {/* Copy del Post */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800/80 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                      <label className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                        <span>Copy de la publicación</span>
                        <span className="text-rose-500">*</span>
                      </label>

                      {/* Switcher: Editor / Vista previa */}
                      <div className="flex items-center p-0.5 bg-slate-100/90 dark:bg-slate-800/80 rounded-lg border border-slate-200/70 dark:border-slate-700/70 text-[11px] font-medium">
                        <button
                          type="button"
                          onClick={() => setCopyViewMode('edit')}
                          className={`px-2.5 py-1 rounded-md transition-[background-color,color,box-shadow] duration-150 flex items-center gap-1.5 cursor-pointer ${
                            copyViewMode === 'edit'
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <PenTool className="w-3 h-3 shrink-0" />
                          <span>Editor</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCopyViewMode('preview')}
                          className={`px-2.5 py-1 rounded-md transition-[background-color,color,box-shadow] duration-150 flex items-center gap-1.5 cursor-pointer ${
                            copyViewMode === 'preview'
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <Eye className="w-3 h-3 shrink-0" />
                          <span>Vista previa</span>
                        </button>
                      </div>
                    </div>

                        {/* Botón y Menú Romita IA */}
                        <div className="relative">
                          <button
                            type="button"
                            disabled={isGeneratingWithAI}
                            onClick={() => setRomitaDropdownOpen(!romitaDropdownOpen)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 disabled:opacity-70 disabled:cursor-wait text-white dark:text-slate-900 font-medium text-xs transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                          >
                            {isGeneratingWithAI ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                <span>Redactando...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                <span>Hacer con Romita</span>
                                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
                              </>
                            )}
                          </button>

                          {romitaDropdownOpen && !isGeneratingWithAI && (
                            <div className="origin-top-right absolute right-0 top-full mt-1.5 w-72 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/80 dark:border-slate-700/80 ring-1 ring-black/5 dark:ring-white/10 rounded-xl shadow-xl p-1.5 z-30 space-y-0.5 animate-fadeIn">
                              <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                                Redacción asistida con Romita
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRomitaAIGenerate('full')}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600 dark:hover:text-indigo-400 transition flex items-start gap-2.5 cursor-pointer"
                              >
                                <Sparkles className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold">Redactar Copy Completo</div>
                                  <div className="text-[10px] text-slate-400 font-normal">Gancho + Valor + CTA + 5 Hashtags</div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRomitaAIGenerate('hook')}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-pink-50 dark:hover:bg-pink-950/50 hover:text-pink-600 dark:hover:text-pink-400 transition flex items-start gap-2.5 cursor-pointer"
                              >
                                <Zap className="w-4 h-4 text-pink-500 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold">3 Ganchos Virales (Hooks)</div>
                                  <div className="text-[10px] text-slate-400 font-normal">Detener el scroll en los primeros 2 seg.</div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRomitaAIGenerate('aida')}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-purple-50 dark:hover:bg-purple-950/50 hover:text-purple-600 dark:hover:text-purple-400 transition flex items-start gap-2.5 cursor-pointer"
                              >
                                <Target className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold">Estructura AIDA para Ventas</div>
                                  <div className="text-[10px] text-slate-400 font-normal">Atención, Interés, Deseo y Acción</div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRomitaAIGenerate('cta')}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-600 dark:hover:text-sky-400 transition flex items-start gap-2.5 cursor-pointer"
                              >
                                <Send className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold">Llamados a la Acción (CTAs)</div>
                                  <div className="text-[10px] text-slate-400 font-normal">Para DMs, enlace en bio o compras</div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRomitaAIGenerate('brief')}
                                className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:text-amber-600 dark:hover:text-amber-400 transition flex items-start gap-2.5 cursor-pointer"
                              >
                                <Palette className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                <div>
                                  <div className="font-bold">Generar Brief para Diseñador</div>
                                  <div className="text-[10px] text-slate-400 font-normal">Rellena las indicaciones del arte visual</div>
                                </div>
                              </button>

                              {editingPost?.copy && (
                                <button
                                  type="button"
                                  onClick={() => handleRomitaAIGenerate('improve')}
                                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-600 dark:hover:text-emerald-400 transition flex items-start gap-2.5 cursor-pointer"
                                >
                                  <Wand2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                                  <div>
                                    <div className="font-bold">Mejorar Copy Actual</div>
                                    <div className="text-[10px] text-slate-400 font-normal">Optimizar persuasión y fluidez</div>
                                  </div>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Alerta de detección de HTML */}
                      {hasHtmlInCopy && (
                        <div className="flex items-center justify-between p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-xs">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span className="font-medium text-[11px]">
                              Detectamos etiquetas HTML en el texto. Puedes limpiarlo con un clic manteniendo emojis y saltos de línea.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={handleCleanCopyHtml}
                            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] transition shrink-0 flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <Eraser className="w-3.5 h-3.5" />
                            <span>Limpiar HTML</span>
                          </button>
                        </div>
                      )}

                      {/* Mini Toolbar */}
                      <div className="flex items-center gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400">
                        <button
                          type="button"
                          onClick={() => {}}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Deshacer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {}}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Rehacer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />
                        <button
                          type="button"
                          onClick={() => applyTextFormat(copyTextareaRef, 'copy', 'bold')}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Negrita normal (Sin asteriscos)"
                        >
                          <Bold className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyTextFormat(copyTextareaRef, 'copy', 'italic')}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Cursiva normal (Sin guiones)"
                        >
                          <Italic className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyTextFormat(copyTextareaRef, 'copy', 'underline')}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Subrayado"
                        >
                          <Underline className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />
                        <button
                          type="button"
                          onClick={() => applyTextFormat(copyTextareaRef, 'copy', 'bullet')}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Lista con viñetas"
                        >
                          <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => applyTextFormat(copyTextareaRef, 'copy', 'number')}
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Lista numerada"
                        >
                          <ListOrdered className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyFormatToTextarea(
                              copyTextareaRef,
                              'copy',
                              '✨ ',
                              '',
                              ''
                            )
                          }
                          className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition"
                          title="Emoji"
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />
                        <button
                          type="button"
                          onClick={handleCleanCopyHtml}
                          className="p-1.5 hover:text-amber-600 rounded-lg transition"
                          title="Limpiar etiquetas HTML del copy"
                        >
                          <Eraser className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {isGeneratingWithAI ? (
                        <div className="w-full min-h-[175px] p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col justify-between animate-pulse">
                          <div className="space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                              <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
                                Romita IA redactando ({aiGenerationLabel})...
                              </span>
                            </div>
                            <div className="h-3.5 bg-slate-200 dark:bg-slate-700 rounded-md w-3/4" />
                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-md w-full" />
                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-md w-5/6" />
                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-md w-4/5" />
                            <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-md w-2/3" />
                          </div>
                          <div className="pt-3 border-t border-slate-200 dark:border-slate-700/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            <span>Estructurando ganchos, llamada a la acción y contenido persuasivo...</span>
                            <span className="font-mono text-xs">● ● ●</span>
                          </div>
                        </div>
                      ) : copyViewMode === 'edit' ? (
                        <textarea
                          ref={copyTextareaRef}
                          rows={7}
                          placeholder="Escribe el texto de la publicación..."
                          value={editingPost.copy || ''}
                          onPaste={(e) => {
                            const html = e.clipboardData?.getData('text/html');
                            if (html && (html.includes('<p') || html.includes('<strong') || html.includes('<div') || html.includes('<span') || html.includes('data-path-to-node'))) {
                              e.preventDefault();
                              const cleaned = stripHtmlToCleanText(html);
                              const el = copyTextareaRef.current;
                              if (!el) return;
                              const start = el.selectionStart;
                              const end = el.selectionEnd;
                              const cur = editingPost.copy || '';
                              const next = cur.substring(0, start) + cleaned + cur.substring(end);
                              setEditingPost({ ...editingPost, copy: next });
                              toast('Texto pegado y limpiado automáticamente', 'success');
                            }
                          }}
                          onChange={(e) =>
                            setEditingPost({ ...editingPost, copy: e.target.value })
                          }
                          className="w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
                        />
                      ) : (
                        <div className="w-full min-h-[170px] max-h-[320px] overflow-y-auto p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap font-sans">
                          {editingPost.copy ? (
                            stripHtmlToCleanText(editingPost.copy)
                          ) : (
                            <span className="text-slate-400 italic">Sin texto de copy redactado aún.</span>
                          )}
                        </div>
                      )}

                      {/* Contador de caracteres inteligente con límite por red */}
                      {(() => {
                        const limitInfo = getPlatformCharLimit();
                        const currentLen = (editingPost.copy || '').length;
                        const isOverLimit = limitInfo.limit && currentLen > limitInfo.limit;
                        const percentage = Math.min(100, Math.round((currentLen / limitInfo.limit) * 100));

                        return (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] pt-1">
                            <span className="flex items-center gap-1.5 text-slate-400 font-normal">
                              <Sparkles className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>Usa Romita para estructurar ganchos y CTAs</span>
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="w-20 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-[width,background-color] duration-200 ${
                                    isOverLimit
                                      ? 'bg-rose-500'
                                      : percentage > 85
                                      ? 'bg-amber-500'
                                      : 'bg-indigo-600'
                                  }`}
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                              <span
                                className={`font-mono tabular-nums text-[11px] font-medium ${
                                  isOverLimit ? 'text-rose-500' : 'text-slate-400'
                                }`}
                              >
                                {currentLen.toLocaleString()} / {limitInfo.limit.toLocaleString()} ({limitInfo.name})
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Indicaciones / Brief Creativo para el Diseñador (Pestaña Referencia) */}
                    {rightColumnView === 'reference' && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800/80 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <label className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            Indicaciones y brief para el diseñador
                          </label>
                          <span className="text-[11px] text-slate-400">
                            Composición, colores y lineamientos
                          </span>
                        </div>

                        {/* Mini Toolbar */}
                        <div className="flex items-center gap-1 p-1 bg-slate-50/90 dark:bg-slate-800/70 rounded-xl border border-slate-200/60 dark:border-slate-800 text-slate-400">
                          <button
                            type="button"
                            onClick={() => {}}
                            className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors duration-150"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {}}
                            className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors duration-150"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-1" />
                          <button
                            type="button"
                            onClick={() => applyTextFormat(briefTextareaRef, 'designerBrief', 'bold')}
                            className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors duration-150"
                            title="Negrita"
                          >
                            <Bold className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => applyTextFormat(briefTextareaRef, 'designerBrief', 'bullet')}
                            className="p-1.5 hover:text-slate-700 dark:hover:text-white rounded-lg transition-colors duration-150"
                            title="Lista con viñetas"
                          >
                            <List className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <textarea
                          ref={briefTextareaRef}
                          rows={4}
                          placeholder="Describe qué quieres transmitir, ideas de composición, colores, textos o enfoque..."
                          value={editingPost.designerBrief || ''}
                          onChange={(e) =>
                            setEditingPost({ ...editingPost, designerBrief: e.target.value })
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-800 dark:text-slate-100 leading-relaxed placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors duration-150"
                        />
                      </div>
                    )}

                    {/* Hitos independientes por pestaña (Referencia vs Post Terminados) */}
                    {(() => {
                      const activeSection: 'reference' | 'final_art' = rightColumnView;
                      const sectionMilestones = (editingPost.milestones || []).filter((m) =>
                        activeSection === 'reference'
                          ? m.section === 'reference'
                          : m.section === 'final_art' || !m.section
                      );
                      const handleAddSectionMilestone = () => {
                        const cur = editingPost.milestones || [];
                        const nextNum = sectionMilestones.length + 1;
                        const newM = {
                          id: `m-${Date.now()}`,
                          stepNumber: nextNum,
                          title:
                            activeSection === 'reference'
                              ? `Hito de referencia #${nextNum}`
                              : `Hito de diseño #${nextNum}`,
                          completed: false,
                          description: '',
                          section: activeSection,
                        };
                        setEditingPost({ ...editingPost, milestones: [...cur, newM] });
                      };

                      return (
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                          <Layers className="w-4 h-4 text-slate-400 shrink-0" />
                          <span>
                            {activeSection === 'reference'
                              ? 'Hitos de referencia'
                              : 'Hitos y avances de diseño'}
                          </span>
                          {sectionMilestones.length > 0 && (
                            <span className="text-[10px] font-mono tabular-nums font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md">
                              {sectionMilestones.filter((m) => m.completed).length}/{sectionMilestones.length}
                            </span>
                          )}
                        </label>

                        <button
                          type="button"
                          onClick={handleAddSectionMilestone}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-[11px] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span>Añadir hito</span>
                        </button>
                      </div>

                      <div className="space-y-3.5">
                        {sectionMilestones.map((m, idx) => {
                          const isCollapsed = Boolean(m.completed) && !expandedCompletedMilestones[m.id];
                          const isClientComment = m.source === 'client_comment' || Boolean(m.commentId);
                          const attCount = m.attachments?.length || 0;
                          return (
                          <div
                            key={m.id}
                            className={`border rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[padding,border-color,background-color] duration-200 ${
                              isCollapsed
                                ? 'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/20 dark:bg-emerald-950/15 px-4 py-3'
                                : isClientComment
                                ? 'border-indigo-300/85 dark:border-indigo-700/80 bg-indigo-50/35 dark:bg-indigo-950/25 ring-1 ring-indigo-500/15 p-5 space-y-3'
                                : 'bg-white dark:bg-slate-900 border-slate-200/75 dark:border-slate-800/80 p-5 space-y-3'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <div
                                  className={`w-6 h-6 rounded-full font-semibold tabular-nums text-[11px] flex items-center justify-center shrink-0 transition-colors duration-150 ${
                                    m.completed
                                      ? 'bg-emerald-600 text-white'
                                      : isClientComment
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-900 dark:bg-slate-700 text-white'
                                  }`}
                                >
                                  {m.completed ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : isClientComment ? (
                                    <MessageSquare className="w-3 h-3" />
                                  ) : (
                                    idx + 1
                                  )}
                                </div>
                                {isCollapsed ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedCompletedMilestones((prev) => ({
                                        ...prev,
                                        [m.id]: true,
                                      }))
                                    }
                                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                                    title="Clic para expandir detalles del hito"
                                  >
                                    <span className="font-medium text-xs text-slate-500 dark:text-slate-400 line-through truncate group-hover:text-slate-800 dark:group-hover:text-slate-200 transition-colors duration-150">
                                      {m.title}
                                    </span>
                                    {isClientComment && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100/90 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-700/70 shrink-0">
                                        <MessageSquare className="w-2.5 h-2.5 shrink-0" />
                                        <span>Comentario</span>
                                      </span>
                                    )}
                                    {attCount > 0 && (
                                      <span className="text-[10px] font-medium tabular-nums text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md shrink-0">
                                        {attCount} {attCount === 1 ? 'adjunto' : 'adjuntos'}
                                      </span>
                                    )}
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <input
                                      type="text"
                                      value={m.title}
                                      onChange={(e) => {
                                        const updated = (editingPost.milestones || []).map((item) =>
                                          item.id === m.id ? { ...item, title: e.target.value } : item
                                        );
                                        setEditingPost({ ...editingPost, milestones: updated });
                                      }}
                                      className="w-full min-w-0 font-semibold text-xs text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5 transition-colors duration-150"
                                    />
                                    {isClientComment && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100/90 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-700/70 shrink-0">
                                        <MessageSquare className="w-2.5 h-2.5 shrink-0" />
                                        <span>Comentario</span>
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.completed && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedCompletedMilestones((prev) => ({
                                        ...prev,
                                        [m.id]: !prev[m.id],
                                      }))
                                    }
                                    title={isCollapsed ? 'Expandir hito' : 'Contraer hito'}
                                    aria-label={isCollapsed ? 'Expandir hito' : 'Contraer hito'}
                                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
                                  >
                                    <ChevronDown
                                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                        isCollapsed ? '-rotate-90' : ''
                                      }`}
                                    />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextCompleted = !m.completed;
                                    const updated = (editingPost.milestones || []).map((item) =>
                                      item.id === m.id
                                        ? { ...item, completed: nextCompleted }
                                        : item
                                    );
                                    setEditingPost({ ...editingPost, milestones: updated });
                                    if (nextCompleted) {
                                      setExpandedCompletedMilestones((prev) => {
                                        const copy = { ...prev };
                                        delete copy[m.id];
                                        return copy;
                                      });
                                    }
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96] flex items-center gap-1 cursor-pointer border ${
                                    m.completed
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  <Check className="w-3 h-3 shrink-0" />
                                  <span>{m.completed ? 'Completado' : 'Completar'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = (editingPost.milestones || []).filter(
                                      (item) => item.id !== m.id
                                    );
                                    setEditingPost({ ...editingPost, milestones: updated });
                                  }}
                                  className="p-1 rounded-lg text-slate-400 hover:text-rose-500 transition-colors duration-150 cursor-pointer"
                                  title="Eliminar hito"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {!isCollapsed && (
                              <>
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold">
                                <span>Descripción & Criterios del Avance</span>
                                <span>Soporta tablas, listas y formato</span>
                              </div>

                              {/* Mini toolbar */}
                              <div className="flex items-center gap-1 p-1 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-400">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = (editingPost.milestones || []).map((item) =>
                                      item.id === m.id
                                        ? {
                                            ...item,
                                            description: `${item.description || ''} **criterio**`,
                                          }
                                        : item
                                    );
                                    setEditingPost({ ...editingPost, milestones: updated });
                                  }}
                                  className="p-1 hover:text-slate-700 dark:hover:text-white rounded"
                                >
                                  <Bold className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = (editingPost.milestones || []).map((item) =>
                                      item.id === m.id
                                        ? {
                                            ...item,
                                            description: `${item.description || ''} _nota_`,
                                          }
                                        : item
                                    );
                                    setEditingPost({ ...editingPost, milestones: updated });
                                  }}
                                  className="p-1 hover:text-slate-700 dark:hover:text-white rounded"
                                >
                                  <Italic className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = (editingPost.milestones || []).map((item) =>
                                      item.id === m.id
                                        ? {
                                            ...item,
                                            description: `${item.description || ''}\n• `,
                                          }
                                        : item
                                    );
                                    setEditingPost({ ...editingPost, milestones: updated });
                                  }}
                                  className="p-1 hover:text-slate-700 dark:hover:text-white rounded"
                                >
                                  <List className="w-3 h-3" />
                                </button>
                              </div>

                              <textarea
                                rows={3}
                                placeholder="Añade notas, especificaciones o criterios para esta etapa de diseño (puedes pegar capturas aquí)..."
                                value={m.description || ''}
                                onPaste={(e) => handleMilestonePaste(e, m.id)}
                                onChange={(e) => {
                                  const updated = (editingPost.milestones || []).map((item) =>
                                    item.id === m.id
                                      ? { ...item, description: e.target.value }
                                      : item
                                  );
                                  setEditingPost({ ...editingPost, milestones: updated });
                                }}
                                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </div>

                            {/* Zona de Adjuntos y Capturas del Hito */}
                            <div
                              onPaste={(e) => handleMilestonePaste(e, m.id)}
                              className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-dashed border-slate-200/90 dark:border-slate-700/80 text-center text-slate-400 text-[11px] space-y-2"
                            >
                              <p className="flex items-center justify-center gap-1 flex-wrap">
                                <span>Pega capturas con</span>
                                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-2xs text-slate-600 dark:text-slate-300">
                                  Ctrl
                                </kbd>
                                <span>+</span>
                                <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-2xs text-slate-600 dark:text-slate-300">
                                  V
                                </kbd>
                                <span>o adjunta archivos aquí</span>
                              </p>
                              <div className="flex items-center justify-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const url = prompt('Ingresa la URL del avance o prototipo:');
                                    if (url) {
                                      const updated = (editingPost.milestones || []).map((item) =>
                                        item.id === m.id
                                          ? {
                                              ...item,
                                              attachments: [
                                                ...(item.attachments || []),
                                                { name: 'Enlace Web', url },
                                              ],
                                            }
                                          : item
                                      );
                                      setEditingPost({ ...editingPost, milestones: updated });
                                      toast('Enlace añadido al avance', 'success');
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition flex items-center gap-1 cursor-pointer"
                                >
                                  <LinkIcon className="w-3 h-3" />
                                  <span>+ URL</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveMilestoneId(m.id);
                                    milestoneFileInputRef.current?.click();
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition flex items-center gap-1 cursor-pointer"
                                >
                                  <UploadCloud className="w-3 h-3" />
                                  <span>+ Adjuntar</span>
                                </button>
                              </div>

                              {/* Miniaturas de Adjuntos del Hito */}
                              {m.attachments && m.attachments.length > 0 && (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-2 text-left">
                                  {m.attachments.map((att, attIdx) => (
                                    <div
                                      key={attIdx}
                                      className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-xs"
                                    >
                                      <UniversalMediaEmbed
                                        url={att.url}
                                        fileName={att.name}
                                        alt={att.name}
                                        thumbnail
                                        onClick={() => onOpenLightbox(att.url)}
                                        className="w-full h-full rounded-xl cursor-zoom-in"
                                        mediaClassName="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => removeMilestoneAttachment(m.id, attIdx)}
                                        className="absolute top-1 right-1 p-1 bg-rose-600/90 hover:bg-rose-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition shadow"
                                        title="Eliminar miniatura"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                      <div className="absolute bottom-0 inset-x-0 bg-black/60 backdrop-blur-xs text-white text-[9px] truncate px-1 py-0.5">
                                        {att.name}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                              </>
                            )}
                          </div>
                          );
                        })}

                        <button
                          type="button"
                          onClick={handleAddSectionMilestone}
                          className="w-full py-3 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium text-xs transition-[transform,border-color,color] duration-150 active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>
                            {activeSection === 'reference'
                              ? 'Añadir nuevo hito de referencia'
                              : 'Añadir nuevo avance / hito de diseño'}
                          </span>
                        </button>
                      </div>
                    </div>
                      );
                    })()}

                    {/* Control de Calidad Visual (QA Pre-Presentación) — visible en Post Terminados */}
                    {rightColumnView === 'final_art' && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800/80 rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3.5 animate-fadeIn">
                        {(() => {
                          const qa = editingPost.qaChecklist || {
                            spelling: false,
                            logoIdentity: false,
                            formatResolution: false,
                            ctaLinks: false,
                          };
                          const count = [
                            qa.spelling,
                            qa.logoIdentity,
                            qa.formatResolution,
                            qa.ctaLinks,
                          ].filter(Boolean).length;

                          return (
                            <>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <label className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span>Control de calidad visual (QA)</span>
                                </label>
                                <span
                                  className={`text-[11px] font-mono tabular-nums font-medium px-2 py-0.5 rounded-md shrink-0 ${
                                    count === 4
                                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                                  }`}
                                >
                                  {count}/4 {count === 4 ? 'Completado' : 'Pendiente'}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingPost({
                                      ...editingPost,
                                      qaChecklist: { ...qa, spelling: !qa.spelling },
                                    })
                                  }
                                  className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                                    qa.spelling
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                                      qa.spelling
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                    }`}
                                  >
                                    {qa.spelling && <Check className="w-3 h-3" />}
                                  </span>
                                  <div>
                                    <p className="font-extrabold text-[11px] text-slate-800 dark:text-white">
                                      Ortografía & Hashtags
                                    </p>
                                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
                                      Texto revisado en gráfica y copy, sin faltas ortográficas.
                                    </p>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingPost({
                                      ...editingPost,
                                      qaChecklist: { ...qa, logoIdentity: !qa.logoIdentity },
                                    })
                                  }
                                  className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                                    qa.logoIdentity
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                                      qa.logoIdentity
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                    }`}
                                  >
                                    {qa.logoIdentity && <Check className="w-3 h-3" />}
                                  </span>
                                  <div>
                                    <p className="font-extrabold text-[11px] text-slate-800 dark:text-white">
                                      Logo & Identidad
                                    </p>
                                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
                                      Paleta corporativa y logotipo oficial bien integrado.
                                    </p>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingPost({
                                      ...editingPost,
                                      qaChecklist: {
                                        ...qa,
                                        formatResolution: !qa.formatResolution,
                                      },
                                    })
                                  }
                                  className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                                    qa.formatResolution
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                                      qa.formatResolution
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                    }`}
                                  >
                                    {qa.formatResolution && <Check className="w-3 h-3" />}
                                  </span>
                                  <div>
                                    <p className="font-extrabold text-[11px] text-slate-800 dark:text-white">
                                      Formato & Resolución
                                    </p>
                                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
                                      Dimensiones adecuadas (1:1, 4:5, 9:16) y visuales nítidos.
                                    </p>
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingPost({
                                      ...editingPost,
                                      qaChecklist: { ...qa, ctaLinks: !qa.ctaLinks },
                                    })
                                  }
                                  className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 cursor-pointer ${
                                    qa.ctaLinks
                                      ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-slate-50/50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                                      qa.ctaLinks
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                    }`}
                                  >
                                    {qa.ctaLinks && <Check className="w-3 h-3" />}
                                  </span>
                                  <div>
                                    <p className="font-extrabold text-[11px] text-slate-800 dark:text-white">
                                      Call to Action & Links
                                    </p>
                                    <p className="text-[10px] text-slate-400 leading-tight mt-0.5">
                                      Llamado a la acción claro y enlaces verificados.
                                    </p>
                                  </div>
                                </button>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  {/* Columna Derecha: Referencia o Post Terminados (1ro en móvil, fijo a la derecha en desktop) */}
                  <div className="order-1 xl:order-2 xl:col-span-4 min-w-0 p-4 sm:p-5 lg:p-6 xl:pl-0 xl:h-full xl:overflow-y-auto space-y-4">
                    {/* Segmented Control estilo Apple: Referencia | Post Terminados (con bloqueo si hay hitos pendientes) */}
                    {(() => {
                      const pendingRefCount = (editingPost.milestones || []).filter(
                        (m) => m.section === 'reference' && !m.completed
                      ).length;
                      const pendingFinalCount = (editingPost.milestones || []).filter(
                        (m) => (m.section === 'final_art' || !m.section) && !m.completed
                      ).length;

                      const handleSwitchRightTab = (target: 'reference' | 'final_art') => {
                        if (target === rightColumnView) return;
                        if (rightColumnView === 'reference' && target === 'final_art' && pendingRefCount > 0) {
                          toast(
                            `Completa ${pendingRefCount === 1 ? 'el hito pendiente' : `los ${pendingRefCount} hitos pendientes`} en Referencia antes de pasar a Post Terminados`,
                            'info'
                          );
                          return;
                        }
                        if (rightColumnView === 'final_art' && target === 'reference' && pendingFinalCount > 0) {
                          toast(
                            `Completa ${pendingFinalCount === 1 ? 'el hito pendiente' : `los ${pendingFinalCount} hitos pendientes`} en Post Terminados antes de cambiar de pestaña`,
                            'info'
                          );
                          return;
                        }
                        setRightColumnView(target);
                        setEditingPost((prev) => (prev ? { ...prev, activeMediaStage: target } : null));
                      };

                      return (
                        <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-800/90 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                          <button
                            type="button"
                            onClick={() => handleSwitchRightTab('reference')}
                            className={`flex-1 py-1.5 px-3 rounded-lg font-medium text-xs transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              rightColumnView === 'reference'
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs ring-1 ring-black/5 dark:ring-white/10'
                                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>Referencia</span>
                            {pendingRefCount > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300">
                                {pendingRefCount}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSwitchRightTab('final_art')}
                            className={`flex-1 py-1.5 px-3 rounded-lg font-medium text-xs transition-[transform,background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              rightColumnView === 'final_art'
                                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs ring-1 ring-black/5 dark:ring-white/10'
                                : pendingRefCount > 0 && rightColumnView === 'reference'
                                ? 'text-slate-400 dark:text-slate-500 opacity-75'
                                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Post Terminados</span>
                            {pendingFinalCount > 0 && (
                              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono tabular-nums bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300">
                                {pendingFinalCount}
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    {/* VISTA 1: REFERENCIA VISUAL */}
                    {rightColumnView === 'reference' && (
                      <div className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800/80 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3 animate-fadeIn">
                        {/* Card Dropzone de Referencia con Soporte Drag & Drop */}
                        <div
                          onClick={() => referenceFileInputRef.current?.click()}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingRef(true);
                          }}
                          onDragLeave={(e) => {
                            e.preventDefault();
                            setIsDraggingRef(false);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingRef(false);
                            const file = e.dataTransfer.files?.[0];
                            if (file) handleUploadMediaFile(file, 'reference');
                          }}
                          className={`border border-dashed rounded-xl text-center transition-colors duration-150 cursor-pointer relative group flex flex-col items-center justify-center ${
                            editingPost.referenceMediaUrl ? 'p-2' : 'p-6 min-h-[200px]'
                          } ${
                            isDraggingRef
                              ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-900/30 ring-2 ring-amber-400/20'
                              : 'border-slate-200/90 dark:border-slate-700/80 hover:border-amber-400 dark:hover:border-amber-600 bg-slate-50/50 dark:bg-slate-800/30'
                          }`}
                        >
                          <input
                            type="file"
                            ref={referenceFileInputRef}
                            accept="image/*,video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                setRefImageError(false);
                                handleUploadMediaFile(file, 'reference');
                              }
                            }}
                          />

                          {isUploadingRef ? (
                            <div className="space-y-2 py-6">
                              <RefreshCw className="w-7 h-7 text-amber-500 animate-spin mx-auto" />
                              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                                Subiendo referencia...
                              </p>
                            </div>
                          ) : editingPost.referenceMediaUrl ? (
                            <div className="w-full">
                              {!refImageError ? (
                                <div className="relative mx-auto w-full overflow-hidden rounded-lg bg-white dark:bg-slate-900">
                                  <UniversalMediaEmbed
                                    url={editingPost.referenceMediaUrl}
                                    fileName={editingPost.referenceMediaName}
                                    alt="Referencia"
                                    thumbnail
                                    maxHeightPx={2000}
                                    className="w-full rounded-lg"
                                    mediaClassName="w-full h-auto block rounded-lg"
                                  />
                                </div>
                              ) : (
                                <div className="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 text-center space-y-1">
                                  <ImageIcon className="w-6 h-6 text-amber-600 mx-auto" />
                                  <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                                    No se pudo mostrar la miniatura
                                  </p>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2 py-4">
                              <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                                <ImageIcon className="w-5 h-5" />
                              </div>
                              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                                Arrastra tu referencia o haz clic para subir
                              </p>
                              <p className="text-[11px] text-slate-400">
                                JPG, PNG, WEBP, MP4 o pega con <kbd className="px-1 py-0.5 text-[10px] font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">Ctrl + V</kbd>
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Barra de acciones moderna y ligera (Referencia) */}
                        <div className="flex items-center justify-between gap-1 p-1 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                          <button
                            type="button"
                            onClick={() => {
                              if (editingPost.referenceMediaUrl) {
                                onOpenLightbox(editingPost.referenceMediaUrl);
                              } else {
                                toast('No hay referencia subida para ver', 'info');
                              }
                            }}
                            title="Ver en grande"
                            className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Ver</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => referenceFileInputRef.current?.click()}
                            title="Subir archivo de referencia"
                            className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                            <span>Subir</span>
                          </button>
                          <button
                            type="button"
                            onClick={onOpenPaintModal}
                            title="Dibujar o anotar boceto"
                            className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <PenTool className="w-3.5 h-3.5 shrink-0" />
                            <span>Dibujar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingPost({
                                ...editingPost,
                                referenceMediaUrl: '',
                                referenceMediaName: '',
                                referenceMediaDriveId: '',
                              })
                            }
                            title="Eliminar referencia"
                            aria-label="Eliminar referencia"
                            className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 transition-[transform,background-color,color] duration-150 active:scale-[0.95] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Enlace Externo de Referencia */}
                        <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                          <label className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                            <LinkIcon className="w-3 h-3 shrink-0" />
                            <span>Enlace externo de referencia</span>
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              placeholder="Pinterest, TikTok, Instagram, Drive o URL"
                              value={editingPost.referenceExternalLink || ''}
                              onChange={(e) =>
                                setEditingPost({
                                  ...editingPost,
                                  referenceExternalLink: e.target.value,
                                })
                              }
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors duration-150"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const text = await navigator.clipboard.readText();
                                  if (text) {
                                    setEditingPost({
                                      ...editingPost,
                                      referenceExternalLink: text,
                                    });
                                    toast('Enlace pegado del portapapeles', 'success');
                                  }
                                } catch {
                                  toast('No se pudo acceder al portapapeles', 'info');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-[11px] transition-[transform,background-color] duration-150 active:scale-[0.96] flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                              <span>Pegar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingPost({ ...editingPost, referenceExternalLink: '' })
                              }
                              className="p-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 transition-colors duration-150 cursor-pointer shrink-0"
                              title="Limpiar enlace"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* VISTA 2: POST TERMINADOS (ARTE FINAL + TARJETAS DESCARGABLES) */}
                    {rightColumnView === 'final_art' && (
                      <div className="space-y-4 animate-fadeIn">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800/80 rounded-2xl p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3">
                          {/* Dropzone de Arte Final con Soporte Drag & Drop */}
                          <div
                            onClick={() => finalArtFileInputRef.current?.click()}
                            onDragOver={(e) => {
                              e.preventDefault();
                              setIsDraggingFinal(true);
                            }}
                            onDragLeave={(e) => {
                              e.preventDefault();
                              setIsDraggingFinal(false);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              setIsDraggingFinal(false);
                              const file = e.dataTransfer.files?.[0];
                              if (file) handleUploadMediaFile(file, 'finalArt');
                            }}
                            className={`border border-dashed rounded-xl text-center transition-colors duration-150 cursor-pointer relative flex flex-col items-center justify-center ${
                              editingPost.finalArtMediaUrl ? 'p-2' : 'p-6 min-h-[210px]'
                            } ${
                              isDraggingFinal
                                ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-900/30 ring-2 ring-indigo-400/20'
                                : 'border-slate-200/90 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/50 dark:bg-slate-800/30'
                            }`}
                          >
                            <input
                              type="file"
                              ref={finalArtFileInputRef}
                              accept="image/*,video/mp4,video/webm,video/quicktime"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadMediaFile(file, 'finalArt');
                              }}
                            />

                            {isUploadingFinalArt ? (
                              <div className="space-y-2 py-6">
                                <RefreshCw className="w-7 h-7 text-indigo-600 animate-spin mx-auto" />
                                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                                  Subiendo pieza final...
                                </p>
                              </div>
                            ) : editingPost.finalArtMediaUrl ? (
                              <div className="w-full">
                                {!finalArtImageError ? (
                                  <div className="relative mx-auto w-full overflow-hidden rounded-lg bg-white dark:bg-slate-900">
                                    <UniversalMediaEmbed
                                      url={editingPost.finalArtMediaUrl}
                                      fileName={editingPost.finalArtMediaName}
                                      alt="Arte Final"
                                      thumbnail
                                      maxHeightPx={2000}
                                      className="w-full rounded-lg"
                                      mediaClassName="w-full h-auto block rounded-lg"
                                    />
                                  </div>
                                ) : (
                                  <div className="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 text-center space-y-1">
                                    <ImageIcon className="w-6 h-6 text-indigo-500 mx-auto" />
                                    <p className="text-[11px] font-medium text-indigo-900 dark:text-indigo-200">
                                      Miniatura no disponible en servidor
                                    </p>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-2 py-4">
                                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                                  <UploadCloud className="w-5 h-5" />
                                </div>
                                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                                  Sube o arrastra la pieza final aquí
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  Imagen o video MP4 (1:1, 4:5, 9:16)
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Barra de acciones moderna y ligera (Post Terminados) */}
                          <div className="flex items-center justify-between gap-1 p-1 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70">
                            <button
                              type="button"
                              onClick={() => {
                                if (editingPost.finalArtMediaUrl) {
                                  onOpenLightbox(editingPost.finalArtMediaUrl);
                                } else {
                                  toast('No hay arte final para visualizar', 'info');
                                }
                              }}
                              title="Ver en grande"
                              className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" />
                              <span>Ver</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => finalArtFileInputRef.current?.click()}
                              title="Subir o reemplazar arte"
                              className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <UploadCloud className="w-3.5 h-3.5 shrink-0" />
                              <span>Subir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleDownloadImage(
                                  editingPost.finalArtMediaUrl,
                                  editingPost.finalArtMediaName || `${editingPost.title || 'arte-final'}.png`
                                )
                              }
                              title="Descargar archivo"
                              className="flex-1 py-1.5 px-2 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-indigo-600 dark:hover:text-indigo-400 hover:shadow-2xs transition-[transform,background-color,color] duration-150 active:scale-[0.96] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 shrink-0" />
                              <span>Bajar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingPost({
                                  ...editingPost,
                                  finalArtMediaUrl: '',
                                  finalArtMediaName: '',
                                  finalArtDriveId: '',
                                  mediaUrl: '',
                                })
                              }
                              title="Eliminar arte"
                              aria-label="Eliminar arte"
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 transition-[transform,background-color,color] duration-150 active:scale-[0.95] cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Enlace Externo Canva/Figma */}
                          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                            <label className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                              <LinkIcon className="w-3 h-3 shrink-0" />
                              <span>Enlace externo (Drive, Canva, Figma o video)</span>
                            </label>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="url"
                                placeholder="https://drive.google.com/..., Canva, Figma..."
                                value={editingPost.finalArtExternalLink || ''}
                                onChange={(e) =>
                                  setEditingPost({
                                    ...editingPost,
                                    finalArtExternalLink: e.target.value,
                                  })
                                }
                                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 text-xs focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-colors duration-150"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const text = await navigator.clipboard.readText();
                                    if (text) {
                                      setEditingPost({
                                        ...editingPost,
                                        finalArtExternalLink: text,
                                      });
                                      toast('Enlace pegado del portapapeles', 'success');
                                    }
                                  } catch {
                                    toast('No se pudo acceder al portapapeles', 'info');
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium text-[11px] transition-[transform,background-color] duration-150 active:scale-[0.96] flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                                <span>Pegar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingPost({ ...editingPost, finalArtExternalLink: '' })
                                }
                                className="p-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 transition-colors duration-150 cursor-pointer shrink-0"
                                title="Limpiar enlace"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Tarjetas adicionales de imágenes descargables (carrusel / entregables) */}
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              Piezas adicionales
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const cur = editingPost.finalArtCards || [];
                                const newCard = {
                                  id: `card-${Date.now()}`,
                                  title: `Pieza ${cur.length + 1}`,
                                  description: '',
                                  mediaUrl: '',
                                  mediaName: '',
                                };
                                setEditingPost({ ...editingPost, finalArtCards: [...cur, newCard] });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-700 dark:text-slate-200 font-medium text-[11px] transition-[transform,border-color,color] duration-150 active:scale-[0.96] flex items-center gap-1 cursor-pointer shadow-2xs"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>Añadir card</span>
                            </button>
                          </div>

                          {(editingPost.finalArtCards || []).map((card) => (
                            <div
                              key={card.id}
                              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                            >
                              {/* Imagen del card */}
                              {card.mediaUrl ? (
                                <div className="relative bg-slate-100/80 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
                                  <img
                                    src={card.mediaUrl}
                                    alt={card.title || 'Pieza'}
                                    onClick={() => onOpenLightbox(card.mediaUrl)}
                                    className="w-full h-auto block cursor-zoom-in"
                                  />
                                  <div className="absolute top-2 right-2 flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDownloadImage(
                                          card.mediaUrl,
                                          card.mediaName || `${card.title || 'pieza'}.png`
                                        )
                                      }
                                      title="Descargar imagen"
                                      className="px-2 py-1 rounded-lg bg-slate-900/75 hover:bg-slate-900 backdrop-blur-md text-white text-[10px] font-medium flex items-center gap-1 transition-[transform,background-color] duration-150 active:scale-[0.95] cursor-pointer shadow-sm"
                                    >
                                      <Download className="w-3 h-3 shrink-0" />
                                      <span>Descargar</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveFinalArtCardId(card.id);
                                        finalArtCardInputRef.current?.click();
                                      }}
                                      title="Cambiar imagen"
                                      className="p-1 rounded-lg bg-slate-900/75 hover:bg-slate-900 backdrop-blur-md text-white transition-[transform,background-color] duration-150 active:scale-[0.95] cursor-pointer shadow-sm"
                                    >
                                      <UploadCloud className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveFinalArtCardId(card.id);
                                    finalArtCardInputRef.current?.click();
                                  }}
                                  className="w-full py-7 px-4 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 border-b border-dashed border-slate-200 dark:border-slate-700 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors duration-150 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <UploadCloud className="w-5 h-5" />
                                  <span className="text-[11px] font-medium">Subir imagen</span>
                                </button>
                              )}

                              {/* Título, Descripción y acciones */}
                              <div className="p-3.5 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <input
                                    type="text"
                                    value={card.title}
                                    placeholder="Título de la pieza..."
                                    onChange={(e) => {
                                      const updated = (editingPost.finalArtCards || []).map((c) =>
                                        c.id === card.id ? { ...c, title: e.target.value } : c
                                      );
                                      setEditingPost({ ...editingPost, finalArtCards: updated });
                                    }}
                                    className="flex-1 min-w-0 text-xs font-semibold text-slate-900 dark:text-white bg-transparent border-b border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-indigo-500 focus:outline-none py-0.5 transition-colors duration-150"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = (editingPost.finalArtCards || []).filter(
                                        (c) => c.id !== card.id
                                      );
                                      setEditingPost({ ...editingPost, finalArtCards: updated });
                                    }}
                                    title="Eliminar tarjeta"
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors duration-150 cursor-pointer shrink-0"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <textarea
                                  rows={2}
                                  value={card.description}
                                  placeholder="Descripción o detalle de esta imagen..."
                                  onChange={(e) => {
                                    const updated = (editingPost.finalArtCards || []).map((c) =>
                                      c.id === card.id ? { ...c, description: e.target.value } : c
                                    );
                                    setEditingPost({ ...editingPost, finalArtCards: updated });
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-indigo-500 transition-colors duration-150 resize-none"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
          </div>
        </div>
      </div>

      <input
        type="file"
        ref={milestoneFileInputRef}
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleMilestoneFileUpload(e.target.files?.[0]);
          if (e.target) e.target.value = '';
        }}
      />
      <input
        type="file"
        ref={finalArtCardInputRef}
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleFinalArtCardFileUpload(e.target.files?.[0]);
          if (e.target) e.target.value = '';
        }}
      />
    </div>
  );
};

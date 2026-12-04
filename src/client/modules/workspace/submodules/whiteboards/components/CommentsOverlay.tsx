import React, { useState } from 'react';
import { MessageSquare, CheckCircle2, Send, Trash2, X } from 'lucide-react';
import { WhiteboardComment } from '../../../../../../shared/types';

interface CommentsOverlayProps {
  comments: WhiteboardComment[];
  viewportTransform: number[];
  showResolved: boolean;
  activeCommentId: string | null;
  pendingPin: { x: number; y: number } | null;
  onSelectComment: (id: string | null) => void;
  onCreateComment: (x: number, y: number, text: string) => Promise<void>;
  onCancelPending: () => void;
  onReplyComment: (commentId: string, text: string) => Promise<void>;
  onToggleResolve: (commentId: string, resolved: boolean) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export const CommentsOverlay: React.FC<CommentsOverlayProps> = ({
  comments,
  viewportTransform,
  showResolved,
  activeCommentId,
  pendingPin,
  onSelectComment,
  onCreateComment,
  onCancelPending,
  onReplyComment,
  onToggleResolve,
  onDeleteComment,
}) => {
  const [newText, setNewText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const zoom = viewportTransform[0] || 1;
  const offsetX = viewportTransform[4] || 0;
  const offsetY = viewportTransform[5] || 0;

  const worldToScreen = (wx: number, wy: number) => ({
    x: wx * zoom + offsetX,
    y: wy * zoom + offsetY,
  });

  const visibleComments = comments.filter((c) => showResolved || !c.resolved);

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPin || !newText.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateComment(pendingPin.x, pendingPin.y, newText.trim());
      setNewText('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReply = async (e: React.FormEvent, commentId: string) => {
    e.preventDefault();
    if (!replyText.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onReplyComment(commentId, replyText.trim());
      setReplyText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* Pines existentes */}
      {visibleComments.map((c) => {
        const pos = worldToScreen(c.x, c.y);
        const isOpen = activeCommentId === c.id;
        return (
          <div
            key={c.id}
            className="pointer-events-auto absolute"
            style={{ left: pos.x, top: pos.y }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectComment(isOpen ? null : c.id);
              }}
              className={`-translate-x-1/2 -translate-y-full w-8 h-8 rounded-full rounded-bl-xs shadow-lg border-2 border-white dark:border-slate-900 flex items-center justify-center text-white text-xs font-black transition transform hover:scale-110 cursor-pointer ${
                c.resolved ? 'bg-emerald-500 opacity-75' : 'bg-purple-600'
              }`}
              style={!c.resolved && c.authorColor ? { backgroundColor: c.authorColor } : undefined}
              title={`${c.authorName}: ${c.text}`}
            >
              {c.resolved ? <CheckCircle2 className="w-4 h-4" /> : (c.authorName || 'C').charAt(0).toUpperCase()}
            </button>

            {isOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-1.5 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-3 animate-fadeIn"
              >
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MessageSquare className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {c.authorName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleResolve(c.id, !c.resolved)}
                      className={`p-1 rounded-lg transition cursor-pointer ${
                        c.resolved
                          ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50'
                          : 'text-slate-400 hover:text-emerald-600'
                      }`}
                      title={c.resolved ? 'Reabrir hilo' : 'Marcar como resuelto'}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                      title="Eliminar comentario"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectComment(null)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed mb-2.5 whitespace-pre-wrap">
                  {c.text}
                </p>

                {c.replies.length > 0 && (
                  <div className="space-y-1.5 mb-2.5 max-h-36 overflow-y-auto pr-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                    {c.replies.map((r) => (
                      <div
                        key={r.id}
                        className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-[11px]"
                      >
                        <div className="font-bold text-slate-800 dark:text-slate-200">{r.authorName}</div>
                        <div className="text-slate-600 dark:text-slate-300 mt-0.5">{r.text}</div>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={(e) => handleSubmitReply(e, c.id)} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Responder..."
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !replyText.trim()}
                    className="p-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        );
      })}

      {/* Nuevo pin pendiente */}
      {pendingPin && (() => {
        const pos = worldToScreen(pendingPin.x, pendingPin.y);
        return (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute"
            style={{ left: pos.x, top: pos.y }}
          >
            <div className="-translate-x-1/2 -translate-y-full w-7 h-7 rounded-full rounded-bl-xs bg-purple-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold">
              +
            </div>
            <form
              onSubmit={handleSubmitNew}
              className="mt-1.5 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-800 shadow-2xl p-3 space-y-2 animate-fadeIn"
            >
              <textarea
                autoFocus
                rows={2}
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onCancelPending();
                }}
                placeholder="Escribe un comentario o @mención..."
                className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500 resize-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={onCancelPending}
                  className="px-2.5 py-1 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || !newText.trim()}
                  className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  Publicar
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
};

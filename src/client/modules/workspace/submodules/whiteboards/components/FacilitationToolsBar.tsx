import React, { useEffect, useState } from 'react';
import { Timer, Play, Pause, RotateCcw, ThumbsUp, Sparkles, X } from 'lucide-react';
import { WhiteboardTimerState, WhiteboardVotingSession } from '../../../../../../shared/types';
import { FloatingReaction, LiveParticipant } from '../engine/whiteboardTypes';

interface LiveCursorsOverlayProps {
  participants: LiveParticipant[];
  viewportTransform: number[];
  reactions: FloatingReaction[];
}

export const LiveCursorsOverlay: React.FC<LiveCursorsOverlayProps> = ({
  participants,
  viewportTransform,
  reactions,
}) => {
  const zoom = viewportTransform[0] || 1;
  const offsetX = viewportTransform[4] || 0;
  const offsetY = viewportTransform[5] || 0;

  return (
    <div className="pointer-events-none absolute inset-0 z-25 overflow-hidden">
      {/* Live collaborator cursors */}
      {participants.map((p) => {
        if (!p.cursor) return null;
        const sx = p.cursor.x * zoom + offsetX;
        const sy = p.cursor.y * zoom + offsetY;
        return (
          <div
            key={p.clientId}
            className="absolute transition-transform duration-75 ease-out"
            style={{ transform: `translate3d(${sx}px, ${sy}px, 0)` }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" className="drop-shadow-md">
              <path
                d="M4 3L19 11L12 13L9 20L4 3Z"
                fill={p.color}
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
            <div
              className="ml-3 -mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow-md whitespace-nowrap"
              style={{ backgroundColor: p.color }}
            >
              {p.name}
            </div>
          </div>
        );
      })}

      {/* Floating emoji reactions */}
      {reactions.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-24 flex flex-col items-center animate-bounce"
          style={{ left: `${Math.round(r.x * 100)}%` }}
        >
          <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-slate-900/75 text-white text-[9px] font-bold mt-0.5">
            {r.name}
          </span>
        </div>
      ))}
    </div>
  );
};

interface FacilitationToolsBarProps {
  timerState: WhiteboardTimerState | null;
  votingSession: WhiteboardVotingSession | null;
  currentUserId: string;
  readOnly?: boolean;
  onUpdateTimer: (state: WhiteboardTimerState) => void;
  onToggleVoting: (active: boolean, maxVotes?: number, reset?: boolean) => void;
  onSendReaction: (emoji: string) => void;
}

const REACTION_EMOJIS = ['🔥', '👏', '💡', '❤️', '🚀', '🎉'];

export const FacilitationToolsBar: React.FC<FacilitationToolsBarProps> = ({
  timerState,
  votingSession,
  currentUserId,
  readOnly,
  onUpdateTimer,
  onToggleVoting,
  onSendReaction,
}) => {
  const [showTimerPanel, setShowTimerPanel] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [displaySec, setDisplaySec] = useState(timerState?.remainingSec ?? 300);

  useEffect(() => {
    if (!timerState) {
      setDisplaySec(300);
      return;
    }
    const computeRemaining = () => {
      if (!timerState.running || !timerState.startedAt) {
        return timerState.remainingSec;
      }
      const elapsed = Math.floor((Date.now() - new Date(timerState.startedAt).getTime()) / 1000);
      return Math.max(0, timerState.remainingSec - elapsed);
    };

    setDisplaySec(computeRemaining());
    if (!timerState.running) return;
    const iv = setInterval(() => {
      setDisplaySec(computeRemaining());
    }, 500);
    return () => clearInterval(iv);
  }, [timerState]);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  let usedVotes = 0;
  if (votingSession?.votes) {
    for (const objVotes of Object.values(votingSession.votes)) {
      usedVotes += objVotes[currentUserId] || 0;
    }
  }
  const remainingVotes = votingSession
    ? Math.max(0, votingSession.maxVotesPerUser - usedVotes)
    : 0;

  return (
    <div className="flex items-center gap-1.5 relative">
      {/* Temporizador */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowTimerPanel((v) => !v)}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border ${
            timerState?.running
              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 animate-pulse'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
          title="Temporizador de sesión sincronizado"
        >
          <Timer className="w-3.5 h-3.5" />
          <span className="font-mono">{formatTime(displaySec)}</span>
        </button>

        {showTimerPanel && (
          <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-3 z-50 animate-fadeIn">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Temporizador de Equipo
              </span>
              <button
                type="button"
                onClick={() => setShowTimerPanel(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-center font-mono text-2xl font-black text-slate-900 dark:text-white my-2">
              {formatTime(displaySec)}
            </div>
            {!readOnly && (
              <>
                <div className="grid grid-cols-4 gap-1 mb-2.5">
                  {[60, 180, 300, 600].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        onUpdateTimer({
                          durationSec: sec,
                          remainingSec: sec,
                          running: false,
                          startedAt: null,
                        })
                      }
                      className="py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-purple-100 dark:hover:bg-purple-950 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {sec / 60}m
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTimer({
                        durationSec: timerState?.durationSec || 300,
                        remainingSec: displaySec > 0 ? displaySec : 300,
                        running: !timerState?.running,
                        startedAt: !timerState?.running ? new Date().toISOString() : null,
                      })
                    }
                    className="flex-1 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {timerState?.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{timerState?.running ? 'Pausar' : 'Iniciar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTimer({
                        durationSec: timerState?.durationSec || 300,
                        remainingSec: timerState?.durationSec || 300,
                        running: false,
                        startedAt: null,
                      })
                    }
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 cursor-pointer"
                    title="Reiniciar"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Dot Voting */}
      {!readOnly && (
        <button
          type="button"
          onClick={() => onToggleVoting(!votingSession?.active, 3, !votingSession?.active)}
          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer border ${
            votingSession?.active
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
          }`}
          title={
            votingSession?.active
              ? `Votación activa — te quedan ${remainingVotes} votos (clic para finalizar)`
              : 'Iniciar sesión de Dot Voting (3 votos por persona)'
          }
        >
          <ThumbsUp className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {votingSession?.active ? `Votos: ${remainingVotes}` : 'Votar'}
          </span>
        </button>
      )}

      {/* Reacciones en vivo */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowReactions((v) => !v)}
          className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
          title="Enviar reacción en vivo"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
        </button>
        {showReactions && (
          <div
            onMouseLeave={() => setShowReactions(false)}
            className="absolute right-0 top-full mt-2 px-2 py-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex items-center gap-1 z-50 animate-fadeIn"
          >
            {REACTION_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  onSendReaction(em);
                  setShowReactions(false);
                }}
                className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-lg flex items-center justify-center transition transform hover:scale-125 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

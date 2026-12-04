import React from 'react';
import {
  Play,
  Pause,
  SkipForward,
  Music,
  Maximize2,
} from 'lucide-react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import { EqualizerBars } from './OpenTunePrimitives';

interface AppleMusicWidgetProps {
  variant?: 'sidebar' | 'mobile-drawer';
  activeModule?: string;
}

export const AppleMusicWidget: React.FC<AppleMusicWidgetProps> = ({
  variant = 'sidebar',
}) => {
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    togglePlayPause,
    playNext,
    isMusicDrawerOpen,
    openMusicDrawer,
  } = useMusicPlayer();

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  // =========================================================================
  // VARIANTE 1: RESPONSIVE (MÓVIL) — BOTÓN DEBAJO DE LA "X" DEL MENÚ MÓVIL
  // =========================================================================
  if (variant === 'mobile-drawer') {
    return (
      <button
        type="button"
        onClick={() => openMusicDrawer(currentSong ? 'player' : 'explore')}
        className={`relative w-11 h-11 rounded-2xl bg-zinc-950/90 hover:bg-zinc-900 text-white border backdrop-blur-md shadow-xl flex items-center justify-center cursor-pointer transition-all duration-200 active:scale-95 ${
          isMusicDrawerOpen
            ? 'border-rose-500/70 ring-2 ring-rose-500/30'
            : isPlaying
            ? 'border-rose-500/60 ring-2 ring-rose-500/25'
            : 'border-white/20'
        }`}
        aria-label="Abrir estudio de música"
        title={currentSong ? `${currentSong.title} — ${currentSong.artist}` : 'Abrir estudio de música'}
      >
        {currentSong?.thumbnailUrl && isPlaying ? (
          <div className="w-full h-full rounded-2xl overflow-hidden relative flex items-center justify-center">
            <img
              src={currentSong.thumbnailUrl}
              alt={currentSong.title}
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
              <EqualizerBars isPlaying={true} className="h-3.5 gap-[2.5px]" barClassName="bg-white" />
            </div>
          </div>
        ) : (
          <Music className="w-5 h-5 text-rose-400" />
        )}

        {isPlaying && (
          <span className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 ring-2 ring-slate-950" />
          </span>
        )}
      </button>
    );
  }

  // =========================================================================
  // VARIANTE 2: PC (ESCRITORIO) — DOCK COMPACTO QUE ABRE EL OFF-CANVAS OPENTUNE
  // =========================================================================
  return (
    <div className="w-full select-none">
      <div
        className={`relative w-full rounded-[20px] bg-zinc-950 dark:bg-zinc-900/95 text-white border transition-all shadow-sm overflow-hidden ${
          isMusicDrawerOpen
            ? 'border-rose-500/60 ring-2 ring-rose-500/20'
            : 'border-slate-800/80 dark:border-white/10 hover:border-white/25'
        }`}
      >
        {/* Brillo ambiental sutil de la carátula en el dock lateral */}
        {currentSong?.thumbnailUrl && (
          <img
            src={currentSong.thumbnailUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-150 blur-2xl opacity-20 saturate-150"
          />
        )}

        <div className="relative z-10 flex items-center gap-2.5 p-2.5">
          {/* Carátula */}
          <div
            onClick={() => openMusicDrawer(currentSong ? 'player' : 'explore')}
            className="relative w-9 h-9 rounded-xl overflow-hidden shadow-sm flex-shrink-0 cursor-pointer bg-zinc-800 ring-1 ring-white/15 group"
            title="Abrir estudio de música y playlists"
          >
            {currentSong?.thumbnailUrl ? (
              <img
                src={currentSong.thumbnailUrl}
                alt={currentSong.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-rose-500/25 to-purple-600/25">
                <Music className="w-4 h-4 text-rose-400" />
              </div>
            )}
            {isPlaying && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <EqualizerBars isPlaying={true} className="h-3 gap-[2px]" barClassName="bg-white" />
              </div>
            )}
          </div>

          {/* Información de la canción */}
          <div
            onClick={() => openMusicDrawer(currentSong ? 'player' : 'explore')}
            className="flex-1 min-w-0 cursor-pointer"
            title={currentSong ? `${currentSong.title} — ${currentSong.artist}` : 'Abrir estudio de música'}
          >
            <p className="text-xs font-bold text-zinc-100 truncate leading-tight">
              {currentSong ? currentSong.title : 'Estudio de Música'}
            </p>
            <p className="text-[10px] text-zinc-400 truncate leading-tight mt-0.5">
              {currentSong ? currentSong.artist : 'Explorar y playlists'}
            </p>
          </div>

          {/* Controles compactos integrados */}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={togglePlayPause}
              className={`opentune-play-morph w-7 h-7 flex items-center justify-center bg-white text-zinc-950 hover:bg-zinc-200 active:scale-90 shadow-xs cursor-pointer ${
                isPlaying ? 'rounded-[9px]' : 'rounded-full'
              }`}
              title={isPlaying ? 'Pausar' : 'Reproducir'}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={playNext}
              className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Siguiente pista"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => openMusicDrawer(currentSong ? 'player' : 'explore')}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isMusicDrawerOpen
                  ? 'bg-rose-500/20 text-rose-400'
                  : 'text-zinc-400 hover:text-white hover:bg-white/10'
              }`}
              title="Abrir estudio de música (off-canvas)"
              aria-label="Abrir estudio de música"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Barra de progreso sutil integrada */}
        {currentSong && duration > 0 && (
          <div className="relative z-10 h-0.5 w-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-pink-400 transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

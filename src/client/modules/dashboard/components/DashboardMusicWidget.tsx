import React, { useState } from 'react';
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  Heart,
  ChevronDown,
  ChevronUp,
  Music,
  Search,
  ExternalLink,
  Headphones,
} from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { searchMusic } from '../../../services/musicService';
import { EqualizerBars, OpenTuneScrubber } from '../../../components/music/OpenTunePrimitives';

interface DashboardMusicWidgetProps {
  onOpenWorkspaceMusic?: () => void;
}

export const DashboardMusicWidget: React.FC<DashboardMusicWidgetProps> = ({ onOpenWorkspaceMusic }) => {
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    repeatMode,
    isShuffle,
    playSong,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleMute,
    toggleRepeat,
    toggleShuffle,
    toggleFavorite,
    isFavorite,
  } = useMusicPlayer();

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('roma_dashboard_music_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [quickResults, setQuickResults] = useState<any[]>([]);

  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('roma_dashboard_music_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const handleQuickSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await searchMusic(searchQuery);
      setQuickResults(res.slice(0, 4));
    } finally {
      setIsSearching(false);
    }
  };

  const formatSeconds = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="relative overflow-hidden w-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[28px] p-5 shadow-xs transition-all flex flex-col justify-between">
      {/* Fondo ambiental dinámico OpenTune basado en la carátula actual */}
      {currentSong?.thumbnailUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={currentSong.thumbnailUrl}
            alt=""
            className="w-full h-full object-cover scale-125 blur-3xl opacity-[0.11] dark:opacity-[0.22] saturate-150 transition-opacity duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-white/80 to-white/95 dark:from-slate-900/45 dark:via-slate-900/80 dark:to-slate-900/95" />
        </div>
      )}

      {/* Header del Widget */}
      <div className="relative z-10 flex items-center justify-between pb-3 border-b border-slate-200/70 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            {isPlaying ? (
              <EqualizerBars isPlaying={true} className="h-3.5 gap-[2px]" barClassName="bg-rose-500 dark:bg-rose-400" />
            ) : (
              <Headphones className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              Música & Focus
            </h3>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              {isPlaying ? 'Reproduciendo en segundo plano' : 'Carga ligera bajo demanda'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {onOpenWorkspaceMusic && (
            <button
              type="button"
              onClick={onOpenWorkspaceMusic}
              className="p-1.5 rounded-full border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              title="Abrir módulo de Música en Workspace"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleCollapsed}
            className="p-1.5 rounded-full border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            title={isCollapsed ? 'Desplegar widget' : 'Plegar widget'}
          >
            {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Si está plegado: vista compacta */}
      {isCollapsed ? (
        <div className="relative z-10 pt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {currentSong?.thumbnailUrl ? (
              <img
                src={currentSong.thumbnailUrl}
                alt={currentSong.title}
                className="w-10 h-10 rounded-2xl object-cover shadow-xs ring-1 ring-black/5 dark:ring-white/10"
              />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-400">
                <Music className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {currentSong ? currentSong.title : 'Sin reproducción'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {currentSong ? currentSong.artist : 'Despliega para elegir'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={togglePlayPause}
            className={`opentune-play-morph w-9 h-9 bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center active:scale-90 shadow-xs flex-shrink-0 ${
              isPlaying ? 'rounded-[12px]' : 'rounded-full'
            }`}
            aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
          </button>
        </div>
      ) : (
        /* Vista Desplegada Estilo OpenTune Material 3 Expressive */
        <div className="relative z-10 pt-4 space-y-4">
          {/* Carátula y Metadatos */}
          <div className="flex items-center gap-3.5">
            <div
              className={`opentune-artwork relative w-16 h-16 rounded-[18px] overflow-hidden ring-1 ring-black/5 dark:ring-white/15 bg-slate-100 dark:bg-slate-800 flex-shrink-0 ${
                isPlaying ? 'scale-100 shadow-lg' : 'scale-[0.95] shadow-sm'
              }`}
            >
              {currentSong?.thumbnailUrl ? (
                <img
                  src={currentSong.thumbnailUrl}
                  alt={currentSong.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <Music className="w-6 h-6" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-rose-500/10 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300">
                  {isPlaying ? 'Reproduciendo' : 'En Pausa'}
                </span>
                {currentSong && (
                  <button
                    type="button"
                    onClick={() => toggleFavorite(currentSong)}
                    className={`p-1.5 rounded-full transition-all active:scale-90 ${
                      isFavorite(currentSong.id)
                        ? 'text-rose-500 bg-rose-500/10'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                    title={isFavorite(currentSong.id) ? 'Quitar de favoritos' : 'Añadir a favoritos'}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isFavorite(currentSong.id) ? 'fill-current' : ''}`} />
                  </button>
                )}
              </div>
              <h4 className="text-xs font-extrabold text-slate-900 dark:text-white truncate mt-1">
                {currentSong ? currentSong.title : 'Selecciona una pista'}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {currentSong ? currentSong.artist : 'Soundify Music'}
              </p>
            </div>
          </div>

          {/* Barra de Tiempo Expresiva OpenTune */}
          <div>
            <OpenTuneScrubber
              value={currentTime}
              max={duration || 100}
              onChange={seekTo}
              isPlaying={isPlaying}
              ariaLabel="Progreso de reproducción"
              tone="adaptive"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono tabular-nums mt-0.5">
              <span>{formatSeconds(currentTime)}</span>
              <span>{duration > 0 ? `-${formatSeconds(Math.max(0, duration - currentTime))}` : '--:--'}</span>
            </div>
          </div>

          {/* Controles Principales Material 3 Expressive */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={toggleShuffle}
              className={`p-2 rounded-full transition-all active:scale-90 ${
                isShuffle
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-500/12'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Aleatorio"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={playPrevious}
              className="p-2 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-transform active:scale-90"
              title="Anterior"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              className={`opentune-play-morph w-11 h-11 bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center active:scale-92 shadow-md ${
                isPlaying ? 'rounded-[15px]' : 'rounded-full'
              }`}
              title={isPlaying ? 'Pausar' : 'Reproducir'}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={playNext}
              className="p-2 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-transform active:scale-90"
              title="Siguiente"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={toggleRepeat}
              className={`p-2 rounded-full transition-all active:scale-90 ${
                repeatMode !== 'off'
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-500/12'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
              title="Repetir"
            >
              {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Control de Volumen y Búsqueda Rápida */}
          <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label={isMuted || volume === 0 ? 'Activar sonido' : 'Silenciar'}
              >
                {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <div className="flex-1">
                <OpenTuneScrubber
                  value={isMuted ? 0 : volume}
                  max={100}
                  onChange={setVolume}
                  isPlaying={false}
                  ariaLabel="Volumen"
                  tone="adaptive"
                />
              </div>
              <span className="text-[10px] text-slate-400 font-mono tabular-nums w-7 text-right">
                {isMuted ? 0 : volume}%
              </span>
            </div>

            <form onSubmit={handleQuickSearch} className="relative">
              <input
                type="text"
                placeholder="Buscar canción o artista..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs rounded-full bg-slate-100/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-rose-500 transition-colors"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </form>

            {quickResults.length > 0 && (
              <div className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-md border border-slate-200 dark:border-white/10 rounded-2xl p-1.5 space-y-1">
                {quickResults.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => {
                      playSong(s);
                      setQuickResults([]);
                      setSearchQuery('');
                    }}
                    className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer text-[11px] transition-colors"
                  >
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100 max-w-[200px]">
                      {s.title}
                    </span>
                    <Play className="w-3 h-3 text-rose-500 fill-current flex-shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

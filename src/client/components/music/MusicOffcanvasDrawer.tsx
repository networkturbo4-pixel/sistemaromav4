import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Search,
  Play,
  Pause,
  Plus,
  Trash2,
  Heart,
  ListMusic,
  Radio,
  Sparkles,
  ChevronLeft,
  Volume2,
  VolumeX,
  SkipForward,
  SkipBack,
  Repeat,
  Repeat1,
  Shuffle,
  ListPlus,
  Check,
  X,
  Pencil,
  ListOrdered,
  Disc3,
  Library,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useMusicPlayer, MusicDrawerTab } from '../../context/MusicPlayerContext';
import { useApp } from '../../context/AppContext';
import { Song, Playlist, YouTubeAlbum } from '../../types/music';
import {
  searchMusic,
  getSearchSuggestions,
  searchYouTubeAlbums,
  fetchYouTubeAlbumTracks,
  extractYouTubePlaylistId,
} from '../../services/musicService';
import { EqualizerBars, OpenTuneScrubber } from './OpenTunePrimitives';

const MOOD_CHIPS: { id: string; label: string; query?: string }[] = [
  { id: 'for-you', label: 'Para ti' },
  { id: 'reggaeton', label: 'Reggaetón', query: 'reggaeton full album hits' },
  { id: 'pop', label: 'Pop', query: 'pop full album hits' },
  { id: 'rock', label: 'Rock', query: 'rock clasico full album' },
  { id: 'lofi', label: 'Lo-fi', query: 'lofi beats focus album playlist' },
  { id: 'electronic', label: 'Electrónica', query: 'electronic house full album' },
  { id: 'salsa', label: 'Salsa', query: 'salsa clasica full album' },
  { id: 'indie', label: 'Indie', query: 'indie alternative full album' },
];

const CURATED_LISTS = [
  {
    title: 'Lofi Beats para Trabajar',
    artist: 'Lofi Girl / ChilledCow',
    videoId: 'jfKfPfyJRdk',
    tag: 'Concentración',
    thumb: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
  },
  {
    title: 'Deep Focus & Ambient Coding',
    artist: 'Synthwave / Retrowave',
    videoId: '4xDzrJKXOOY',
    tag: 'Programación',
    thumb: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg',
  },
  {
    title: 'Piano Acústico & Relax Studio',
    artist: 'Instrumental',
    videoId: 'kgx4WGK0oNU',
    tag: 'Diseño Creativo',
    thumb: 'https://i.ytimg.com/vi/kgx4WGK0oNU/hqdefault.jpg',
  },
];

export const MusicOffcanvasDrawer: React.FC = () => {
  const { user } = useApp();
  const {
    currentSong,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    repeatMode,
    isShuffle,
    queue,
    queueIndex,
    playlists,
    favorites,
    topArtists,
    isMusicDrawerOpen,
    musicDrawerTab,
    playbackNotice,
    playbackError,
    closeMusicDrawer,
    setMusicDrawerTab,
    setPlaybackError,
    playSong,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleMute,
    toggleRepeat,
    toggleShuffle,
    addToQueue,
    removeFromQueue,
    clearQueue,
    createPlaylist,
    importAlbumAsPlaylist,
    updatePlaylist,
    deletePlaylist,
    addSongToPlaylist,
    removeSongFromPlaylist,
    toggleFavorite,
    isFavorite,
  } = useMusicPlayer();

  const dialogRef = useRef<HTMLDialogElement | null>(null);

  // Estado de búsqueda y sugerencias
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'songs' | 'albums'>('songs');
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [searchAlbumResults, setSearchAlbumResults] = useState<YouTubeAlbum[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Estado de Álbumes personalizados en Explorar + Detalle de Álbum
  const [selectedMood, setSelectedMood] = useState<string>('for-you');
  const [recommendedAlbums, setRecommendedAlbums] = useState<YouTubeAlbum[]>([]);
  const [isLoadingAlbums, setIsLoadingAlbums] = useState(false);
  const [openedAlbum, setOpenedAlbum] = useState<YouTubeAlbum | null>(null);
  const [openedAlbumTracks, setOpenedAlbumTracks] = useState<Song[]>([]);
  const [isLoadingAlbumTracks, setIsLoadingAlbumTracks] = useState(false);

  // Sub-pestaña dentro de Biblioteca (playlists | favorites)
  const [librarySubTab, setLibrarySubTab] = useState<'playlists' | 'favorites'>('playlists');

  // CRUD de playlists inline
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [isCreatingPl, setIsCreatingPl] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');

  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [editPlName, setEditPlName] = useState('');
  const [editPlDesc, setEditPlDesc] = useState('');

  const [confirmDeletePlId, setConfirmDeletePlId] = useState<string | null>(null);

  const [songToAddToPlaylist, setSongToAddToPlaylist] = useState<Song | null>(null);
  const [quickNewPlName, setQuickNewPlName] = useState('');
  const [toastFeedback, setToastFeedback] = useState<string | null>(null);

  const selectedPlaylist = selectedPlaylistId
    ? playlists.find((p) => p.id === selectedPlaylistId) || null
    : null;

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  // Normalizar si se abre directo en 'favorites'
  const activeNavTab: 'player' | 'explore' | 'search' | 'playlists' | 'queue' =
    musicDrawerTab === 'favorites' ? 'playlists' : musicDrawerTab;

  useEffect(() => {
    if (musicDrawerTab === 'favorites') {
      setLibrarySubTab('favorites');
    }
  }, [musicDrawerTab]);

  // Sincronizar apertura/cierre del <dialog> nativo top-layer
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isMusicDrawerOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {}
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isMusicDrawerOpen]);

  // Fallback de light-dismiss por posición de puntero para navegadores sin closedby="any" (Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      closeMusicDrawer();
    };

    dialog.addEventListener('close', handleClose);

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      return () => {
        dialog.removeEventListener('close', handleClose);
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [closeMusicDrawer]);

  // Autocompletado de búsqueda
  useEffect(() => {
    if (!isMusicDrawerOpen || !searchQuery.trim() || searchQuery.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      const list = await getSearchSuggestions(searchQuery);
      setSuggestions(list);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery, isMusicDrawerOpen]);

  const showNotice = (msg: string) => {
    setToastFeedback(msg);
    setTimeout(() => {
      setToastFeedback((prev) => (prev === msg ? null : prev));
    }, 1800);
  };

  // Cargar álbumes recomendados bajo demanda SOLO cuando Explorar está visible
  const topArtistsKey = topArtists.join('|');
  useEffect(() => {
    if (!isMusicDrawerOpen || activeNavTab !== 'explore') return;

    let cancelled = false;
    const loadAlbums = async () => {
      setIsLoadingAlbums(true);
      try {
        if (selectedMood === 'for-you') {
          const queries =
            topArtists.length > 0
              ? topArtists.slice(0, 2).map((a) => `${a} full album`)
              : ['top music full album 2025'];
          const batches = await Promise.all(queries.map((q) => searchYouTubeAlbums(q)));
          if (cancelled) return;
          const merged: YouTubeAlbum[] = [];
          const seen = new Set<string>();
          for (const list of batches) {
            for (const alb of list) {
              if (!seen.has(alb.playlistId)) {
                seen.add(alb.playlistId);
                merged.push(alb);
              }
            }
          }
          setRecommendedAlbums(merged.slice(0, 12));
        } else {
          const moodObj = MOOD_CHIPS.find((m) => m.id === selectedMood);
          const list = await searchYouTubeAlbums(moodObj?.query || `${selectedMood} full album`);
          if (!cancelled) setRecommendedAlbums(list.slice(0, 12));
        }
      } finally {
        if (!cancelled) setIsLoadingAlbums(false);
      }
    };

    loadAlbums();
    return () => {
      cancelled = true;
    };
  }, [isMusicDrawerOpen, activeNavTab, selectedMood, topArtistsKey]);

  const handleOpenAlbum = async (album: YouTubeAlbum) => {
    setOpenedAlbum(album);
    setOpenedAlbumTracks([]);
    setIsLoadingAlbumTracks(true);
    try {
      const detail = await fetchYouTubeAlbumTracks(album.playlistId);
      if (detail) {
        setOpenedAlbum((prev) => (prev ? { ...prev, ...detail.album, thumbnailUrl: prev.thumbnailUrl || detail.album.thumbnailUrl } : detail.album));
        setOpenedAlbumTracks(detail.tracks);
      }
    } finally {
      setIsLoadingAlbumTracks(false);
    }
  };

  const handlePlayOpenedAlbum = (startSong?: Song) => {
    if (!openedAlbum || openedAlbumTracks.length === 0) return;
    const tempPlaylist: Playlist = {
      id: `yt-album-${openedAlbum.playlistId}`,
      name: openedAlbum.title,
      songs: openedAlbumTracks,
      createdAt: Date.now(),
    };
    playSong(startSong || openedAlbumTracks[0], tempPlaylist);
    setMusicDrawerTab('player');
  };

  const handleSaveAlbumAsPlaylist = () => {
    if (!openedAlbum || openedAlbumTracks.length === 0) return;
    const saved = importAlbumAsPlaylist(
      openedAlbum.title,
      openedAlbumTracks,
      `Álbum de ${openedAlbum.artist} (YouTube)`,
      openedAlbum.thumbnailUrl
    );
    showNotice(`"${saved.name}" guardado en tus playlists`);
  };

  const handleSearch = async (e?: React.FormEvent, overrideQuery?: string, overrideMode?: 'songs' | 'albums') => {
    if (e) e.preventDefault();
    const q = overrideQuery !== undefined ? overrideQuery : searchQuery;
    const mode = overrideMode !== undefined ? overrideMode : searchMode;
    if (!q.trim()) return;

    // Si el usuario pegó un enlace de álbum o playlist de YouTube, abrirlo directamente
    const pastedPlaylistId = extractYouTubePlaylistId(q);
    if (pastedPlaylistId) {
      setShowSuggestions(false);
      setMusicDrawerTab('explore');
      await handleOpenAlbum({
        id: pastedPlaylistId,
        playlistId: pastedPlaylistId,
        title: 'Cargando álbum de YouTube...',
        artist: 'YouTube Music',
        thumbnailUrl: '',
        trackCount: 0,
      });
      return;
    }

    setIsSearching(true);
    setShowSuggestions(false);
    try {
      if (mode === 'albums') {
        const albums = await searchYouTubeAlbums(q.toLowerCase().includes('album') ? q : `${q} album`);
        setSearchAlbumResults(albums);
      } else {
        const results = await searchMusic(q);
        setSearchResults(results);
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const created = createPlaylist(newPlName, newPlDesc);
    setNewPlName('');
    setNewPlDesc('');
    setIsCreatingPl(false);
    setSelectedPlaylistId(created.id);
    showNotice(`Playlist "${created.name}" creada`);
  };

  const startEditPlaylist = (pl: Playlist, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingPlaylistId(pl.id);
    setEditPlName(pl.name);
    setEditPlDesc(pl.description || '');
    setConfirmDeletePlId(null);
  };

  const handleSaveEditPlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlaylistId || !editPlName.trim()) return;
    updatePlaylist(editingPlaylistId, {
      name: editPlName.trim(),
      description: editPlDesc.trim(),
    });
    setEditingPlaylistId(null);
    showNotice('Playlist actualizada');
  };

  const handleConfirmDeletePlaylist = (pl: Playlist) => {
    deletePlaylist(pl.id);
    if (selectedPlaylistId === pl.id) {
      setSelectedPlaylistId(null);
    }
    setConfirmDeletePlId(null);
    showNotice(`Playlist "${pl.name}" eliminada`);
  };

  const handleAddSongToExistingPl = (pl: Playlist) => {
    if (!songToAddToPlaylist) return;
    addSongToPlaylist(pl.id, songToAddToPlaylist);
    setSongToAddToPlaylist(null);
    showNotice(`Añadida a "${pl.name}"`);
  };

  const handleQuickCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNewPlName.trim() || !songToAddToPlaylist) return;
    const created = createPlaylist(quickNewPlName);
    addSongToPlaylist(created.id, songToAddToPlaylist);
    setQuickNewPlName('');
    setSongToAddToPlaylist(null);
    showNotice(`Lista "${created.name}" creada y canción añadida`);
  };

  const formatSeconds = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const headerTitle =
    activeNavTab === 'player'
      ? 'Reproduciendo'
      : activeNavTab === 'explore'
      ? 'Explorar'
      : activeNavTab === 'search'
      ? 'Buscar'
      : activeNavTab === 'playlists'
      ? 'Biblioteca'
      : 'A continuación';

  const BOTTOM_NAV: { id: MusicDrawerTab; label: string; icon: React.ReactNode }[] = [
    { id: 'player', label: 'Player', icon: <Disc3 className="w-4 h-4" /> },
    { id: 'explore', label: 'Explorar', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'search', label: 'Buscar', icon: <Search className="w-4 h-4" /> },
    { id: 'playlists', label: 'Biblioteca', icon: <Library className="w-4 h-4" /> },
    { id: 'queue', label: 'Cola', icon: <ListOrdered className="w-4 h-4" /> },
  ];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as any)}
      aria-labelledby="opentune-drawer-title"
      className="offcanvas-floating w-[430px] md:w-[460px] p-0 bg-transparent text-white border-0"
    >
      {/* Contenedor inmersivo OpenTune totalmente redondeado */}
      <div className="relative flex flex-col h-full w-full bg-[#0c0d12] text-white rounded-[32px] overflow-hidden select-none">
        {/* Fondo ambiental dinámico OpenTune que tiñe todo el sheet con la carátula */}
        {currentSong?.thumbnailUrl ? (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <img
              src={currentSong.thumbnailUrl}
              alt=""
              className="w-full h-full object-cover scale-150 blur-3xl opacity-35 saturate-150 transition-opacity duration-700"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0c0d12]/45 via-[#0c0d12]/80 to-[#0c0d12]/96" />
          </div>
        ) : (
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(244,63,94,0.18),_transparent_55%)]"
            aria-hidden="true"
          />
        )}

        {/* 1. BARRA SUPERIOR MINIMALISTA OPENTUNE */}
        <header className="relative z-10 flex items-center justify-between px-5 pt-4 pb-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white/10 border border-white/12 flex items-center justify-center shrink-0">
              {isPlaying ? (
                <EqualizerBars isPlaying={true} className="h-3.5 gap-[2px]" barClassName="bg-rose-400" />
              ) : (
                <Music className="w-4 h-4 text-rose-400" />
              )}
            </div>
            <div className="min-w-0">
              <h1 id="opentune-drawer-title" className="text-sm font-extrabold tracking-tight text-white truncate">
                {headerTitle}
              </h1>
              <p className="text-[11px] text-white/55 truncate">
                {user ? user.name : 'OpenTune Studio'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeMusicDrawer}
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white/80 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
            aria-label="Cerrar panel de música"
            title="Cerrar (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Feedback flotante sutil */}
        {toastFeedback && (
          <div className="relative z-30 mx-5 mb-2 px-3.5 py-2 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-semibold flex items-center gap-2 backdrop-blur-md animate-fadeIn">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{toastFeedback}</span>
          </div>
        )}

        {/* PANEL INLINE: AÑADIR CANCIÓN A PLAYLIST */}
        {songToAddToPlaylist && (
          <div className="relative z-30 mx-5 mb-3 p-3.5 rounded-[24px] bg-zinc-900/95 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-rose-400">
                  Guardar en playlist
                </p>
                <p className="text-xs font-bold text-white truncate">
                  {songToAddToPlaylist.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSongToAddToPlaylist(null)}
                className="p-1.5 rounded-full hover:bg-white/10 text-white/60 hover:text-white cursor-pointer"
                aria-label="Cancelar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
              {playlists.map((pl) => {
                const alreadyIn = pl.songs.some((s) => s.videoId === songToAddToPlaylist.videoId);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    disabled={alreadyIn}
                    onClick={() => handleAddSongToExistingPl(pl)}
                    className={`w-full px-3 py-2 rounded-2xl text-left text-xs flex items-center justify-between transition-colors ${
                      alreadyIn
                        ? 'bg-emerald-500/15 text-emerald-300 cursor-default'
                        : 'bg-white/[0.06] hover:bg-white/[0.14] text-white border border-white/10 cursor-pointer'
                    }`}
                  >
                    <span className="font-semibold truncate">{pl.name}</span>
                    <span className="text-[10px] text-white/60 shrink-0 ml-2">
                      {alreadyIn ? 'Ya añadida' : `${pl.songs.length} pistas`}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleQuickCreateAndAdd} className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={quickNewPlName}
                onChange={(e) => setQuickNewPlName(e.target.value)}
                placeholder="O crea una nueva playlist..."
                className="flex-1 px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder-white/45 focus:outline-none focus:border-rose-400"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-bold hover:bg-zinc-200 cursor-pointer"
              >
                Crear
              </button>
            </form>
          </div>
        )}

        {/* 2. ESCENARIO PRINCIPAL POR PESTAÑA */}
        <div className="relative z-10 flex-1 overflow-y-auto px-5 pb-4 custom-scrollbar">
          {/* =============================================================== */}
          {/* VISTA 1: REPRODUCTOR FULL OPENTUNE (NOW PLAYING)                */}
          {/* =============================================================== */}
          {activeNavTab === 'player' && (
            <div className="flex flex-col items-center justify-between min-h-full py-2 gap-5">
              {/* Carátula protagonista Material 3 Expressive */}
              <div className="flex-1 flex items-center justify-center w-full py-1">
                <div
                  className={`opentune-artwork relative w-60 h-60 sm:w-[272px] sm:h-[272px] rounded-[28px] overflow-hidden bg-zinc-900 ring-1 ring-white/15 ${
                    isPlaying
                      ? 'scale-100 shadow-[0_28px_65px_rgba(0,0,0,0.75)]'
                      : 'scale-[0.92] shadow-[0_14px_32px_rgba(0,0,0,0.5)]'
                  }`}
                >
                  {currentSong?.thumbnailUrl ? (
                    <img
                      src={currentSong.thumbnailUrl}
                      alt={currentSong.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800/80 to-zinc-950 p-6 text-center gap-3">
                      <div className="w-16 h-16 rounded-full bg-white/[0.07] flex items-center justify-center">
                        <Music className="w-8 h-8 text-rose-400" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">Sin reproducción activa</p>
                        <p className="text-xs text-white/50 mt-1">Explora o busca una canción</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMusicDrawerTab('search')}
                        className="mt-1 px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-bold active:scale-95 transition-transform cursor-pointer"
                      >
                        Buscar música
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Bloque inferior de metadatos + scrubber + controles + volumen */}
              <div className="w-full space-y-4">
                {/* Título, Artista y Acciones Rápidas */}
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-black text-white truncate tracking-tight leading-snug">
                      {currentSong?.title || 'Selecciona una pista'}
                    </h2>
                    <p className="text-xs font-medium text-white/60 truncate mt-0.5">
                      {currentSong?.artist || 'Explora tus listas o busca en YouTube'}
                    </p>
                  </div>

                  {currentSong && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSongToAddToPlaylist(currentSong)}
                        className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/80 hover:text-white flex items-center justify-center transition-all active:scale-90 cursor-pointer"
                        title="Añadir a playlist"
                      >
                        <ListPlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(currentSong)}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                          isFavorite(currentSong.id)
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-white/[0.08] hover:bg-white/[0.16] text-white/80 hover:text-white'
                        }`}
                        title={isFavorite(currentSong.id) ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                      >
                        <Heart className={`w-4 h-4 ${isFavorite(currentSong.id) ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Aviso de búsqueda automática de alternativa o bloqueo Error 150 */}
                {playbackNotice && (
                  <div className="px-3.5 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/25 text-amber-200 text-[11px] font-semibold flex items-center gap-2 animate-fadeIn">
                    <div className="w-3.5 h-3.5 border-2 border-amber-300 border-t-transparent rounded-full animate-spin shrink-0" />
                    <span className="truncate">{playbackNotice}</span>
                  </div>
                )}

                {playbackError && currentSong && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-100 space-y-2 animate-fadeIn">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                      <p className="text-[11px] leading-snug text-rose-100/90">{playbackError}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const q = `${currentSong.title.split('|')[0].trim()} ${currentSong.artist}`.trim();
                          setPlaybackError(null);
                          setSearchQuery(q);
                          setSearchMode('songs');
                          setMusicDrawerTab('search');
                          handleSearch(undefined, q, 'songs');
                        }}
                        className="flex-1 py-1.5 px-3 rounded-full bg-white text-zinc-950 text-[11px] font-bold hover:bg-zinc-200 cursor-pointer"
                      >
                        Buscar otra versión
                      </button>
                      <a
                        href={`https://www.youtube.com/watch?v=${currentSong.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-1.5 px-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        YouTube <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Barra de progreso expresiva OpenTune */}
                <div className="px-1">
                  <OpenTuneScrubber
                    value={currentTime}
                    max={duration || 100}
                    onChange={seekTo}
                    isPlaying={isPlaying}
                    ariaLabel="Progreso de reproducción"
                    tone="dark"
                  />
                  <div className="flex justify-between text-[11px] text-white/55 font-mono tabular-nums mt-0.5">
                    <span>{formatSeconds(currentTime)}</span>
                    <span>{duration > 0 ? `-${formatSeconds(Math.max(0, duration - currentTime))}` : '--:--'}</span>
                  </div>
                </div>

                {/* Controles de transporte grandes Material 3 Expressive */}
                <div className="flex items-center justify-between px-2">
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                      isShuffle ? 'bg-rose-500/25 text-rose-300' : 'text-white/55 hover:text-white hover:bg-white/10'
                    }`}
                    title="Aleatorio"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={playPrevious}
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-transform active:scale-90 cursor-pointer"
                    title="Anterior"
                  >
                    <SkipBack className="w-6 h-6 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className={`opentune-play-morph w-16 h-16 bg-white text-zinc-950 hover:bg-zinc-100 active:scale-92 flex items-center justify-center shadow-[0_12px_34px_rgba(255,255,255,0.25)] cursor-pointer ${
                      isPlaying ? 'rounded-[22px]' : 'rounded-full'
                    }`}
                    title={isPlaying ? 'Pausar' : 'Reproducir'}
                    aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7 fill-current" />
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={playNext}
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-transform active:scale-90 cursor-pointer"
                    title="Siguiente"
                  >
                    <SkipForward className="w-6 h-6 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleRepeat}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                      repeatMode !== 'off'
                        ? 'bg-rose-500/25 text-rose-300'
                        : 'text-white/55 hover:text-white hover:bg-white/10'
                    }`}
                    title="Repetir"
                  >
                    {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                  </button>
                </div>

                {/* Pill de volumen */}
                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white/[0.06] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="text-white/70 hover:text-white cursor-pointer"
                    aria-label={isMuted || volume === 0 ? 'Activar sonido' : 'Silenciar'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4 text-rose-400" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <div className="flex-1">
                    <OpenTuneScrubber
                      value={isMuted ? 0 : volume}
                      max={100}
                      onChange={setVolume}
                      isPlaying={false}
                      ariaLabel="Volumen"
                      tone="dark"
                    />
                  </div>
                  <span className="text-[11px] text-white/55 font-mono tabular-nums w-8 text-right">
                    {isMuted ? 0 : volume}%
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VISTA 2: EXPLORAR (ÁLBUMES PERSONALIZADOS + FOCUS + PLAYLISTS)  */}
          {/* =============================================================== */}
          {activeNavTab === 'explore' && (
            <div className="space-y-5 pt-1">
              {openedAlbum ? (
                /* DETALLE DE ÁLBUM DE YOUTUBE */
                <div className="space-y-4 animate-fadeIn">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenedAlbum(null);
                      setOpenedAlbumTracks([]);
                    }}
                    className="flex items-center gap-1 text-xs font-bold text-white/75 hover:text-white cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" /> Volver a Explorar
                  </button>

                  <div className="flex items-center gap-3.5 p-3.5 rounded-[24px] bg-white/[0.07] border border-white/12">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-zinc-800 shrink-0 shadow-lg">
                      {openedAlbum.thumbnailUrl ? (
                        <img src={openedAlbum.thumbnailUrl} alt={openedAlbum.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Disc3 className="w-8 h-8 text-rose-400" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-300">
                        Álbum de YouTube
                      </span>
                      <h2 className="text-sm font-black text-white line-clamp-2 leading-snug mt-0.5">
                        {openedAlbum.title}
                      </h2>
                      <p className="text-[11px] text-white/60 truncate mt-0.5">
                        {openedAlbum.artist}
                        {openedAlbumTracks.length > 0 ? ` · ${openedAlbumTracks.length} pistas` : ''}
                      </p>
                    </div>
                  </div>

                  {!isLoadingAlbumTracks && openedAlbumTracks.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlayOpenedAlbum()}
                        className="flex-1 py-2.5 px-4 rounded-full bg-white text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Reproducir álbum
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAlbumAsPlaylist}
                        className="py-2.5 px-4 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                      >
                        <ListPlus className="w-4 h-4" /> Guardar lista
                      </button>
                    </div>
                  )}

                  {isLoadingAlbumTracks ? (
                    <div className="py-12 flex flex-col items-center justify-center text-white/55 gap-2.5">
                      <div className="w-6 h-6 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs">Cargando canciones del álbum...</span>
                    </div>
                  ) : openedAlbumTracks.length === 0 ? (
                    <div className="py-10 text-center text-xs text-white/45">
                      No se pudieron cargar pistas de este álbum. Intenta con otro álbum.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {openedAlbumTracks.map((song, idx) => {
                        const isCurrent = currentSong?.videoId === song.videoId;
                        return (
                          <div
                            key={`${song.id}-${idx}`}
                            className={`flex items-center justify-between gap-2 p-2 rounded-[16px] transition-colors ${
                              isCurrent ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
                            }`}
                          >
                            <div
                              onClick={() => handlePlayOpenedAlbum(song)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                            >
                              <span className="w-5 text-center text-[11px] font-mono text-white/45 shrink-0">
                                {isCurrent && isPlaying ? (
                                  <EqualizerBars isPlaying={true} className="h-3 gap-[2px]" barClassName="bg-rose-400" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <img
                                src={song.thumbnailUrl}
                                alt={song.title}
                                className="w-9 h-9 rounded-lg object-cover shrink-0 bg-zinc-800"
                              />
                              <div className="min-w-0">
                                <p className={`text-xs font-bold truncate ${isCurrent ? 'text-rose-300' : 'text-white'}`}>
                                  {song.title}
                                </p>
                                <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  addToQueue(song);
                                  showNotice('Añadida a la cola');
                                }}
                                className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
                                title="Añadir a la cola"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleFavorite(song)}
                                className={`p-1.5 rounded-full cursor-pointer ${
                                  isFavorite(song.id) ? 'text-rose-400' : 'text-white/45 hover:text-white'
                                }`}
                                title="Favorito"
                              >
                                <Heart className={`w-3.5 h-3.5 ${isFavorite(song.id) ? 'fill-current' : ''}`} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Chips de Géneros / Para ti (OpenTune Mood Bar) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {MOOD_CHIPS.map((chip) => {
                      const active = selectedMood === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setSelectedMood(chip.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                            active
                              ? 'bg-white text-zinc-950 shadow-xs'
                              : 'bg-white/[0.08] text-white/70 hover:bg-white/[0.15] hover:text-white'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* SECCIÓN: ÁLBUMES DE YOUTUBE SEGÚN GUSTO DEL USUARIO */}
                  <div>
                    <div className="mb-3">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-white/75 flex items-center gap-1.5">
                        <Disc3 className="w-3.5 h-3.5 text-rose-400" />
                        {selectedMood === 'for-you'
                          ? 'Álbumes para ti'
                          : `Álbumes de ${MOOD_CHIPS.find((m) => m.id === selectedMood)?.label}`}
                      </h2>
                      {selectedMood === 'for-you' && topArtists.length > 0 && (
                        <p className="text-[11px] text-white/50 mt-0.5 truncate">
                          Basado en {topArtists.slice(0, 3).join(', ')}
                        </p>
                      )}
                    </div>

                    {isLoadingAlbums ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        {[0, 1, 2, 3].map((n) => (
                          <div
                            key={n}
                            className="p-2.5 rounded-[22px] bg-white/[0.05] border border-white/[0.06] animate-pulse space-y-2"
                          >
                            <div className="aspect-square w-full rounded-2xl bg-white/[0.08]" />
                            <div className="h-3 w-3/4 rounded bg-white/[0.08]" />
                            <div className="h-2.5 w-1/2 rounded bg-white/[0.06]" />
                          </div>
                        ))}
                      </div>
                    ) : recommendedAlbums.length > 0 ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        {recommendedAlbums.slice(0, 8).map((alb) => (
                          <div
                            key={alb.playlistId}
                            onClick={() => handleOpenAlbum(alb)}
                            className="p-2.5 rounded-[22px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] cursor-pointer transition-all group flex flex-col gap-2"
                          >
                            <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-800">
                              <img
                                src={alb.thumbnailUrl}
                                alt={alb.title}
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              {alb.trackCount > 0 && (
                                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-bold text-white">
                                  {alb.trackCount}
                                </span>
                              )}
                              <div className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white text-zinc-950 flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </div>
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-white line-clamp-1">{alb.title}</p>
                              <p className="text-[11px] text-white/55 truncate">{alb.artist}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-white/[0.04] text-center text-xs text-white/45">
                        No se encontraron álbumes para esta selección.
                      </div>
                    )}
                  </div>

                  {/* SECCIÓN: SELECCIONES FOCUS */}
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-white/55 mb-2.5 flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-rose-400" /> Estaciones Focus
                    </h2>
                    <div className="space-y-2">
                      {CURATED_LISTS.map((c) => {
                        const curatedSong: Song = {
                          id: c.videoId,
                          videoId: c.videoId,
                          title: c.title,
                          artist: c.artist,
                          thumbnailUrl: c.thumb,
                          duration: 0,
                          addedAt: Date.now(),
                        };
                        const isCurrent = currentSong?.videoId === c.videoId;
                        return (
                          <div
                            key={c.videoId}
                            onClick={() => (isCurrent ? togglePlayPause() : playSong(curatedSong))}
                            className={`p-2.5 rounded-[20px] border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                              isCurrent
                                ? 'bg-white/[0.14] border-rose-400/40'
                                : 'bg-white/[0.06] hover:bg-white/[0.11] border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-zinc-800">
                                <img src={c.thumb} alt={c.title} className="w-full h-full object-cover" />
                                {isCurrent && isPlaying && (
                                  <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                                    <EqualizerBars isPlaying={true} className="h-3 gap-[2px]" barClassName="bg-white" />
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <span className="text-[9px] font-bold text-rose-300/90 uppercase tracking-wider">
                                  {c.tag}
                                </span>
                                <p className="text-xs font-extrabold text-white truncate">{c.title}</p>
                                <p className="text-[11px] text-white/55 truncate">{c.artist}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSongToAddToPlaylist(curatedSong);
                                }}
                                className="p-2 rounded-full text-white/55 hover:text-white hover:bg-white/10 cursor-pointer"
                                title="Añadir a playlist"
                              >
                                <ListPlus className="w-4 h-4" />
                              </button>
                              <div
                                className={`opentune-play-morph w-8 h-8 bg-white text-zinc-950 flex items-center justify-center shadow-xs ${
                                  isCurrent && isPlaying ? 'rounded-[10px]' : 'rounded-full'
                                }`}
                              >
                                {isCurrent && isPlaying ? (
                                  <Pause className="w-3.5 h-3.5 fill-current" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VISTA 3: BUSCAR EN YOUTUBE (CANCIONES, ÁLBUMES O ENLACE)        */}
          {/* =============================================================== */}
          {activeNavTab === 'search' && (
            <div className="space-y-3.5 pt-1">
              <form onSubmit={(e) => handleSearch(e)} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/45 absolute left-4 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowSuggestions(true);
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="Buscar canción, álbum o pegar enlace YouTube..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder-white/45 focus:outline-none focus:border-rose-400 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSuggestions([]);
                      }}
                      className="absolute right-3 top-2.5 text-white/50 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSearching}
                  className="px-4 py-2.5 rounded-full bg-white text-zinc-950 font-bold text-xs active:scale-95 transition-transform cursor-pointer shrink-0"
                >
                  {isSearching ? '...' : 'Buscar'}
                </button>
              </form>

              {/* Filtro Canciones vs Álbumes */}
              <div className="inline-flex p-1 rounded-full bg-white/[0.07] border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setSearchMode('songs');
                    if (searchQuery.trim()) handleSearch(undefined, searchQuery, 'songs');
                  }}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    searchMode === 'songs' ? 'bg-white text-zinc-950 shadow-xs' : 'text-white/65 hover:text-white'
                  }`}
                >
                  Canciones
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchMode('albums');
                    if (searchQuery.trim()) handleSearch(undefined, searchQuery, 'albums');
                  }}
                  className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    searchMode === 'albums' ? 'bg-white text-zinc-950 shadow-xs' : 'text-white/65 hover:text-white'
                  }`}
                >
                  Álbumes
                </button>
              </div>

              {showSuggestions && suggestions.length > 0 && (
                <div className="rounded-[22px] bg-zinc-900/95 border border-white/12 p-1.5 shadow-xl">
                  {suggestions.map((s, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSearchQuery(s);
                        handleSearch(undefined, s);
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-white/80 hover:bg-white/10 hover:text-white rounded-xl flex items-center gap-2.5 cursor-pointer"
                    >
                      <Search className="w-3.5 h-3.5 text-white/40 shrink-0" />
                      <span className="truncate">{s}</span>
                    </button>
                  ))}
                </div>
              )}

              {isSearching && (
                <div className="py-12 flex flex-col items-center justify-center text-white/55 gap-2.5">
                  <div className="w-6 h-6 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">
                    {searchMode === 'albums' ? 'Buscando álbumes en YouTube...' : 'Buscando en YouTube...'}
                  </span>
                </div>
              )}

              {!isSearching && searchMode === 'albums' && searchAlbumResults.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {searchAlbumResults.map((alb) => (
                    <div
                      key={alb.playlistId}
                      onClick={() => {
                        setMusicDrawerTab('explore');
                        handleOpenAlbum(alb);
                      }}
                      className="p-2.5 rounded-[22px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] cursor-pointer transition-all group flex flex-col gap-2"
                    >
                      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-zinc-800">
                        <img
                          src={alb.thumbnailUrl}
                          alt={alb.title}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        {alb.trackCount > 0 && (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-bold text-white">
                            {alb.trackCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white line-clamp-1">{alb.title}</p>
                        <p className="text-[11px] text-white/55 truncate">{alb.artist}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!isSearching && searchMode === 'songs' && searchResults.length > 0 && (
                <div className="space-y-1.5">
                  {searchResults.map((song) => {
                    const isCurrent = currentSong?.videoId === song.videoId;
                    return (
                      <div
                        key={song.id}
                        className={`flex items-center justify-between gap-2.5 p-2 rounded-[18px] transition-colors group ${
                          isCurrent ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        <div
                          onClick={() => {
                            playSong(song);
                            setMusicDrawerTab('player');
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                        >
                          <img
                            src={song.thumbnailUrl}
                            alt={song.title}
                            className="w-11 h-11 rounded-xl object-cover bg-zinc-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${isCurrent ? 'text-rose-300' : 'text-white'}`}>
                              {song.title}
                            </p>
                            <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSongToAddToPlaylist(song)}
                            className="p-2 rounded-full text-white/60 hover:text-rose-300 hover:bg-white/10 cursor-pointer"
                            title="Añadir a playlist"
                          >
                            <ListPlus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              addToQueue(song);
                              showNotice('Añadida a la cola');
                            }}
                            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 cursor-pointer"
                            title="Añadir a la cola"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(song)}
                            className={`p-2 rounded-full cursor-pointer ${
                              isFavorite(song.id) ? 'text-rose-400' : 'text-white/50 hover:text-white'
                            }`}
                            title="Favorito"
                          >
                            <Heart className={`w-4 h-4 ${isFavorite(song.id) ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isSearching &&
                ((searchMode === 'songs' && searchResults.length === 0) ||
                  (searchMode === 'albums' && searchAlbumResults.length === 0)) && (
                  <div className="py-12 text-center text-xs text-white/45">
                    Busca canciones o álbumes, o pega directamente un enlace de álbum/playlist de YouTube.
                  </div>
                )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VISTA 4: BIBLIOTECA (PLAYLISTS CRUD + FAVORITOS)                */}
          {/* =============================================================== */}
          {activeNavTab === 'playlists' && (
            <div className="space-y-4 pt-1">
              {/* Switch pill Playlists / Favoritos */}
              {!selectedPlaylist && (
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex p-1 rounded-full bg-white/[0.07] border border-white/10">
                    <button
                      type="button"
                      onClick={() => setLibrarySubTab('playlists')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        librarySubTab === 'playlists'
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Playlists ({playlists.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibrarySubTab('favorites')}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        librarySubTab === 'favorites'
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      Favoritos ({favorites.length})
                    </button>
                  </div>

                  {librarySubTab === 'playlists' && (
                    <button
                      type="button"
                      onClick={() => setIsCreatingPl((prev) => !prev)}
                      className="px-3.5 py-1.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Nueva
                    </button>
                  )}
                </div>
              )}

              {librarySubTab === 'favorites' && !selectedPlaylist ? (
                <div className="space-y-3">
                  {favorites.length > 0 && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          playSong(favorites[0]);
                          setMusicDrawerTab('player');
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" /> Reproducir favoritos
                      </button>
                    </div>
                  )}

                  {favorites.length === 0 ? (
                    <div className="py-12 text-center text-xs text-white/45">
                      Aún no has marcado canciones favoritas.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {favorites.map((song, idx) => (
                        <div
                          key={`${song.id}-${idx}`}
                          className="flex items-center justify-between gap-2.5 p-2 rounded-[18px] hover:bg-white/[0.08] transition-colors"
                        >
                          <div
                            onClick={() => {
                              playSong(song);
                              setMusicDrawerTab('player');
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                          >
                            <img
                              src={song.thumbnailUrl}
                              alt={song.title}
                              className="w-10 h-10 rounded-xl object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">{song.title}</p>
                              <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSongToAddToPlaylist(song)}
                              className="p-1.5 rounded-full text-white/55 hover:text-white cursor-pointer"
                              title="Añadir a playlist"
                            >
                              <ListPlus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavorite(song)}
                              className="p-1.5 rounded-full text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                              title="Quitar de favoritos"
                            >
                              <Heart className="w-4 h-4 fill-current" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : selectedPlaylist ? (
                /* Detalle de Playlist */
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaylistId(null);
                        setEditingPlaylistId(null);
                        setConfirmDeletePlId(null);
                      }}
                      className="flex items-center gap-1 text-xs font-bold text-white/75 hover:text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" /> Volver a listas
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditPlaylist(selectedPlaylist)}
                        className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlId(selectedPlaylist.id)}
                        className="px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Eliminar
                      </button>
                    </div>
                  </div>

                  {confirmDeletePlId === selectedPlaylist.id && (
                    <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-between gap-2 animate-fadeIn">
                      <p className="text-xs font-semibold text-rose-200">
                        ¿Eliminar "{selectedPlaylist.name}"?
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePlId(null)}
                          className="px-3 py-1 rounded-full text-xs bg-white/10 text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmDeletePlaylist(selectedPlaylist)}
                          className="px-3 py-1 rounded-full text-xs font-bold bg-rose-500 text-white cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  )}

                  {editingPlaylistId === selectedPlaylist.id ? (
                    <form
                      onSubmit={handleSaveEditPlaylist}
                      className="p-3.5 rounded-[22px] bg-white/[0.06] border border-white/12 space-y-2.5 animate-fadeIn"
                    >
                      <input
                        type="text"
                        value={editPlName}
                        onChange={(e) => setEditPlName(e.target.value)}
                        placeholder="Nombre de la playlist"
                        required
                        className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs font-semibold text-white focus:outline-none focus:border-rose-400"
                      />
                      <input
                        type="text"
                        value={editPlDesc}
                        onChange={(e) => setEditPlDesc(e.target.value)}
                        placeholder="Descripción opcional"
                        className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder-white/45 focus:outline-none focus:border-rose-400"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingPlaylistId(null)}
                          className="px-3 py-1.5 rounded-full text-xs text-white/60 hover:text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-full bg-white text-zinc-950 text-xs font-bold cursor-pointer"
                        >
                          Guardar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="p-4 rounded-[24px] bg-white/[0.07] border border-white/10 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-white truncate">{selectedPlaylist.name}</h3>
                        {selectedPlaylist.description && (
                          <p className="text-xs text-white/60 mt-0.5">{selectedPlaylist.description}</p>
                        )}
                        <p className="text-[11px] text-white/45 mt-1">
                          {selectedPlaylist.songs.length} pistas guardadas
                        </p>
                      </div>
                      {selectedPlaylist.songs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            playSong(selectedPlaylist.songs[0], selectedPlaylist);
                            setMusicDrawerTab('player');
                          }}
                          className="px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Reproducir
                        </button>
                      )}
                    </div>
                  )}

                  {selectedPlaylist.songs.length === 0 ? (
                    <div className="py-10 text-center rounded-[24px] border border-dashed border-white/15 space-y-2.5">
                      <p className="text-xs text-white/50">Esta playlist no tiene canciones aún.</p>
                      <button
                        type="button"
                        onClick={() => setMusicDrawerTab('search')}
                        className="px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Search className="w-3.5 h-3.5" /> Buscar canciones
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedPlaylist.songs.map((song, idx) => {
                        const isCurrent = currentSong?.videoId === song.videoId;
                        return (
                          <div
                            key={`${song.id}-${idx}`}
                            className={`flex items-center justify-between gap-2.5 p-2 rounded-[18px] transition-colors ${
                              isCurrent ? 'bg-white/[0.14]' : 'hover:bg-white/[0.08]'
                            }`}
                          >
                            <div
                              onClick={() => {
                                playSong(song, selectedPlaylist);
                                setMusicDrawerTab('player');
                              }}
                              className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                            >
                              <span className="w-5 text-center text-[11px] font-mono text-white/45">
                                {isCurrent && isPlaying ? (
                                  <EqualizerBars isPlaying={true} className="h-3 gap-[2px]" barClassName="bg-rose-400" />
                                ) : (
                                  idx + 1
                                )}
                              </span>
                              <img
                                src={song.thumbnailUrl}
                                alt={song.title}
                                className="w-10 h-10 rounded-xl object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className={`text-xs font-bold truncate ${isCurrent ? 'text-rose-300' : 'text-white'}`}>
                                  {song.title}
                                </p>
                                <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeSongFromPlaylist(selectedPlaylist.id, song.id)}
                              className="p-1.5 rounded-full text-white/45 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                              title="Quitar de la playlist"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                /* Lista de Playlists */
                <div className="space-y-3">
                  {isCreatingPl && (
                    <form
                      onSubmit={handleCreatePlaylistSubmit}
                      className="p-3.5 rounded-[22px] bg-white/[0.07] border border-white/15 space-y-2.5 animate-fadeIn"
                    >
                      <input
                        type="text"
                        value={newPlName}
                        onChange={(e) => setNewPlName(e.target.value)}
                        placeholder="Nombre de la nueva playlist..."
                        required
                        autoFocus
                        className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs font-semibold text-white placeholder-white/45 focus:outline-none focus:border-rose-400"
                      />
                      <input
                        type="text"
                        value={newPlDesc}
                        onChange={(e) => setNewPlDesc(e.target.value)}
                        placeholder="Descripción opcional..."
                        className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder-white/45 focus:outline-none focus:border-rose-400"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsCreatingPl(false)}
                          className="px-3 py-1.5 rounded-full text-xs text-white/60 hover:text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-full bg-white text-zinc-950 text-xs font-bold cursor-pointer"
                        >
                          Crear
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2">
                    {playlists.map((pl) => {
                      const cover = pl.songs[0]?.thumbnailUrl;
                      return (
                        <div key={pl.id} className="space-y-1.5">
                          {editingPlaylistId === pl.id ? (
                            <form
                              onSubmit={handleSaveEditPlaylist}
                              className="p-3 rounded-[22px] bg-white/[0.08] border border-rose-400/35 space-y-2 animate-fadeIn"
                            >
                              <input
                                type="text"
                                value={editPlName}
                                onChange={(e) => setEditPlName(e.target.value)}
                                required
                                className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs font-semibold text-white focus:outline-none focus:border-rose-400"
                              />
                              <input
                                type="text"
                                value={editPlDesc}
                                onChange={(e) => setEditPlDesc(e.target.value)}
                                placeholder="Descripción opcional"
                                className="w-full px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/12 text-xs text-white placeholder-white/45 focus:outline-none focus:border-rose-400"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingPlaylistId(null)}
                                  className="px-3 py-1 rounded-full text-xs text-white/60 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="submit"
                                  className="px-3.5 py-1 rounded-full bg-white text-zinc-950 text-xs font-bold cursor-pointer"
                                >
                                  Guardar
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div
                              onClick={() => setSelectedPlaylistId(pl.id)}
                              className="p-2.5 rounded-[22px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] cursor-pointer transition-colors flex items-center justify-between gap-2.5"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-gradient-to-br from-rose-500/25 to-indigo-500/25 flex items-center justify-center shrink-0">
                                  {cover ? (
                                    <img src={cover} alt={pl.name} className="w-full h-full object-cover" />
                                  ) : (
                                    <ListMusic className="w-5 h-5 text-rose-300" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-white truncate">{pl.name}</p>
                                  <p className="text-[11px] text-white/55 truncate">
                                    {pl.songs.length} {pl.songs.length === 1 ? 'canción' : 'canciones'}
                                    {pl.description ? ` · ${pl.description}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {pl.songs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      playSong(pl.songs[0], pl);
                                      setMusicDrawerTab('player');
                                    }}
                                    className="w-8 h-8 rounded-full bg-white text-zinc-950 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                                    title="Reproducir playlist"
                                  >
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => startEditPlaylist(pl, e)}
                                  className="p-1.5 rounded-full text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
                                  title="Editar playlist"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeletePlId(pl.id);
                                  }}
                                  className="p-1.5 rounded-full text-white/50 hover:text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                                  title="Eliminar playlist"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}

                          {confirmDeletePlId === pl.id && (
                            <div className="px-3.5 py-2 rounded-2xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-between gap-2 animate-fadeIn">
                              <span className="text-[11px] font-semibold text-rose-200">
                                ¿Eliminar "{pl.name}"?
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlId(null)}
                                  className="px-2.5 py-1 rounded-full text-[11px] bg-white/10 text-white cursor-pointer"
                                >
                                  No
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDeletePlaylist(pl)}
                                  className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500 text-white cursor-pointer"
                                >
                                  Eliminar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VISTA 5: COLA DE REPRODUCCIÓN                                   */}
          {/* =============================================================== */}
          {activeNavTab === 'queue' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-white/55">
                  En espera ({queue.length})
                </span>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="text-xs font-bold text-rose-400 hover:underline cursor-pointer"
                  >
                    Limpiar cola
                  </button>
                )}
              </div>

              {queue.length === 0 ? (
                <div className="py-12 text-center text-xs text-white/45">
                  La cola está vacía.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {queue.map((song, idx) => {
                    const isCurrent = idx === queueIndex;
                    return (
                      <div
                        key={`${song.id}-${idx}`}
                        className={`flex items-center justify-between gap-2.5 p-2 rounded-[18px] transition-colors ${
                          isCurrent ? 'bg-white/[0.14] border border-white/15' : 'hover:bg-white/[0.08]'
                        }`}
                      >
                        <div
                          onClick={() => {
                            playSong(song);
                            setMusicDrawerTab('player');
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="w-5 text-center text-[11px] font-mono text-white/45">
                            {isCurrent && isPlaying ? (
                              <EqualizerBars isPlaying={true} className="h-3 gap-[2px]" barClassName="bg-rose-400" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <img
                            src={song.thumbnailUrl}
                            alt={song.title}
                            className="w-10 h-10 rounded-xl object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className={`text-xs font-bold truncate ${isCurrent ? 'text-rose-300' : 'text-white'}`}>
                              {song.title}
                            </p>
                            <p className="text-[11px] text-white/55 truncate">{song.artist}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromQueue(idx)}
                          className="p-1.5 rounded-full text-white/45 hover:text-rose-400 cursor-pointer"
                          title="Quitar de la cola"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. MINI-PLAYER FLOTANTE OPENTUNE (visible al navegar fuera de Player) */}
        {activeNavTab !== 'player' && currentSong && (
          <div className="relative z-20 px-4 pb-2 shrink-0">
            <div className="relative overflow-hidden rounded-[22px] bg-white/[0.10] backdrop-blur-2xl border border-white/15 shadow-lg">
              <div className="flex items-center gap-2.5 p-2.5">
                <div
                  onClick={() => setMusicDrawerTab('player')}
                  className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                >
                  <img
                    src={currentSong.thumbnailUrl}
                    alt={currentSong.title}
                    className="w-10 h-10 rounded-xl object-cover shrink-0 ring-1 ring-white/15"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white truncate">{currentSong.title}</p>
                    <p className="text-[11px] text-white/60 truncate">{currentSong.artist}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className={`opentune-play-morph w-9 h-9 bg-white text-zinc-950 flex items-center justify-center active:scale-90 cursor-pointer ${
                      isPlaying ? 'rounded-[11px]' : 'rounded-full'
                    }`}
                    aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={playNext}
                    className="w-8 h-8 rounded-full text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
                    title="Siguiente"
                  >
                    <SkipForward className="w-4 h-4 fill-current" />
                  </button>
                </div>
              </div>
              {duration > 0 && (
                <div className="h-[2.5px] w-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-rose-400 to-white transition-[width] duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* 4. BARRA DE NAVEGACIÓN INFERIOR MATERIAL 3 PILL DOCK (FIRMA OPENTUNE) */}
        <nav className="relative z-20 px-4 pb-4 pt-1.5 shrink-0">
          <div className="grid grid-cols-5 gap-1 p-1.5 rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/12">
            {BOTTOM_NAV.map((item) => {
              const isActive = activeNavTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMusicDrawerTab(item.id);
                    if (item.id !== 'playlists') setSelectedPlaylistId(null);
                  }}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-full text-[10px] font-bold transition-all active:scale-95 cursor-pointer ${
                    isActive
                      ? 'bg-white text-zinc-950 shadow-sm'
                      : 'text-white/60 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate max-w-full leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </dialog>
  );
};

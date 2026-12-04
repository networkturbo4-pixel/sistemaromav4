import React, { useEffect, useRef } from 'react';
import { useMusicPlayer } from '../../context/MusicPlayerContext';
import { findFallbackVideoIds } from '../../services/musicService';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

export const YouTubeAudioEngine: React.FC = () => {
  const {
    currentSong,
    isPlaying,
    volume,
    isMuted,
    queue,
    seekRequested,
    onSeekHandled,
    onEngineTimeUpdate,
    onEngineSongEnded,
    onEnginePlayerStateChange,
    setPlaybackNotice,
    setPlaybackError,
  } = useMusicPlayer();

  const playerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isApiLoadedRef = useRef<boolean>(false);
  const isApiLoadingRef = useRef<boolean>(false);
  const hasActivatedRef = useRef<boolean>(false);
  const silentAudioRef = useRef<HTMLAudioElement | null>(null);

  // Refs para manejo automático de fallback en Error 150 / 101 / 152
  const fallbackCandidatesRef = useRef<string[]>([]);
  const triedIdsRef = useRef<Set<string>>(new Set());
  const isFetchingFallbackRef = useRef<boolean>(false);
  const fallbackSongIdRef = useRef<string | null>(null);

  // Refs para evitar closures obsoletos dentro de los callbacks de YT.Player
  const isPlayingRef = useRef<boolean>(isPlaying);
  const currentSongRef = useRef(currentSong);
  const queueLenRef = useRef<number>(queue.length);
  const volumeRef = useRef<number>(volume);
  const isMutedRef = useRef<boolean>(isMuted);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    queueLenRef.current = queue.length;
  }, [queue.length]);

  useEffect(() => {
    currentSongRef.current = currentSong;
    if (currentSong?.videoId && fallbackSongIdRef.current !== currentSong.videoId) {
      fallbackSongIdRef.current = currentSong.videoId;
      fallbackCandidatesRef.current = [];
      triedIdsRef.current = new Set([currentSong.videoId]);
      isFetchingFallbackRef.current = false;
    }
  }, [currentSong]);

  useEffect(() => {
    volumeRef.current = volume;
    isMutedRef.current = isMuted;
  }, [volume, isMuted]);

  const ensureSilentAudio = () => {
    if (silentAudioRef.current) return silentAudioRef.current;
    try {
      const audio = new Audio(
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAA=='
      );
      audio.loop = true;
      silentAudioRef.current = audio;
    } catch {}
    return silentAudioRef.current;
  };

  useEffect(() => {
    return () => {
      if (silentAudioRef.current) {
        silentAudioRef.current.pause();
        silentAudioRef.current = null;
      }
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  // Carga diferida REAL: solo inyectar YouTube IFrame API cuando el usuario presiona Play por primera vez
  useEffect(() => {
    if (!currentSong?.videoId) return;
    if (!isPlaying && !hasActivatedRef.current) return;

    hasActivatedRef.current = true;

    if (window.YT && window.YT.Player) {
      isApiLoadedRef.current = true;
      initPlayer();
      return;
    }

    if (isApiLoadingRef.current) return;
    isApiLoadingRef.current = true;

    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      const firstScriptTag = document.getElementsByTagName('script')[0];
      firstScriptTag?.parentNode?.insertBefore(tag, firstScriptTag);
    }

    const prevOnReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevOnReady) prevOnReady();
      isApiLoadedRef.current = true;
      initPlayer();
    };
  }, [currentSong?.videoId, isPlaying]);

  const initPlayer = () => {
    const activeSong = currentSongRef.current;
    if (playerRef.current || !containerRef.current || !window.YT || !activeSong?.videoId) return;

    try {
      prevVideoIdRef.current = activeSong.videoId;
      playerRef.current = new window.YT.Player('roma-yt-audio-player-iframe', {
        height: '180',
        width: '320',
        host: 'https://www.youtube.com',
        videoId: activeSong.videoId,
        playerVars: {
          enablejsapi: 1,
          autoplay: isPlayingRef.current ? 1 : 0,
          controls: 0,
          disablekb: 1,
          fs: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: any) => {
            const vol = isMutedRef.current ? 0 : volumeRef.current;
            event.target.setVolume(vol);
            const latestSong = currentSongRef.current;
            if (latestSong && isPlayingRef.current) {
              prevVideoIdRef.current = latestSong.videoId;
              event.target.loadVideoById(latestSong.videoId);
              event.target.playVideo();
            }
          },
          onStateChange: (event: any) => {
            const state = event.data;
            // YT.PlayerState.ENDED === 0
            if (state === 0) {
              onEngineSongEnded();
            }
            // YT.PlayerState.PLAYING === 1
            else if (state === 1) {
              setPlaybackError(null);
              setPlaybackNotice(null);
              onEnginePlayerStateChange(true);
              const silent = ensureSilentAudio();
              if (silent) {
                silent.play().catch(() => {});
              }
            }
            // YT.PlayerState.PAUSED === 2
            else if (state === 2) {
              // Si el estado de la app indica que debe reproducirse (por ejemplo carga inicial o buffer),
              // forzar reproducción y NO pausar el estado en React
              if (isPlayingRef.current) {
                try {
                  playerRef.current?.playVideo?.();
                } catch {}
              } else {
                onEnginePlayerStateChange(false);
                if (silentAudioRef.current) {
                  silentAudioRef.current.pause();
                }
              }
            }
          },
          onError: async (event: any) => {
            const code = event?.data;
            console.warn('YouTube Audio Engine error:', code);

            // Errores de inserción bloqueada / video no disponible (150, 101, 152, 100, 5, 2)
            if (code === 150 || code === 101 || code === 152 || code === 100 || code === 5 || code === 2) {
              const song = currentSongRef.current;
              if (!song) return;

              const tryNextCandidate = () => {
                while (fallbackCandidatesRef.current.length > 0) {
                  const nextId = fallbackCandidatesRef.current.shift()!;
                  if (triedIdsRef.current.has(nextId)) continue;
                  triedIdsRef.current.add(nextId);
                  try {
                    playerRef.current?.loadVideoById?.(nextId);
                    playerRef.current?.playVideo?.();
                    return true;
                  } catch {}
                }
                return false;
              };

              // 1. Si ya tenemos candidatos alternativos en memoria, probar el siguiente
              if (tryNextCandidate()) {
                setPlaybackNotice('Probando versión alternativa...');
                return;
              }

              // 2. Si aún no hemos buscado alternativas para esta canción (máx 4 intentos totales)
              if (!isFetchingFallbackRef.current && triedIdsRef.current.size < 4) {
                isFetchingFallbackRef.current = true;
                setPlaybackNotice('Video bloqueado por YouTube — buscando versión reproducible...');
                const candidates = await findFallbackVideoIds(
                  song.title,
                  song.artist,
                  Array.from(triedIdsRef.current)
                );
                isFetchingFallbackRef.current = false;

                // Verificar que el usuario no haya cambiado de canción mientras buscábamos
                if (currentSongRef.current?.videoId !== song.videoId) return;

                fallbackCandidatesRef.current = candidates.slice(0, 3);
                if (tryNextCandidate()) {
                  return;
                }
              }

              // 3. Si ninguna versión alternativa pudo reproducirse
              setPlaybackNotice(null);
              if (queueLenRef.current > 1) {
                setPlaybackNotice('Video restringido por YouTube — saltando a la siguiente pista...');
                setTimeout(() => {
                  setPlaybackNotice(null);
                  onEngineSongEnded();
                }, 1200);
              } else {
                onEnginePlayerStateChange(false);
                setPlaybackError(
                  'YouTube bloqueó la reproducción incrustada de este video (Error 150). Prueba otra versión o ábrelo en YouTube.'
                );
              }
            }
          },
        },
      });
    } catch (err) {
      console.warn('Error initializing YouTube Player:', err);
    }
  };

  // Sync song changes
  const prevVideoIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!playerRef.current || !currentSong?.videoId) return;

    if (prevVideoIdRef.current !== currentSong.videoId) {
      prevVideoIdRef.current = currentSong.videoId;
      try {
        if (typeof playerRef.current.loadVideoById === 'function') {
          if (isPlaying) {
            playerRef.current.loadVideoById(currentSong.videoId);
            try {
              playerRef.current.playVideo();
            } catch {}
          } else {
            playerRef.current.cueVideoById(currentSong.videoId);
          }
        }
      } catch (err) {
        console.warn('Error loading video in YT Player', err);
      }
    }
  }, [currentSong, isPlaying]);

  // Sync isPlaying state
  useEffect(() => {
    if (!playerRef.current) return;
    try {
      if (isPlaying) {
        if (typeof playerRef.current.playVideo === 'function') {
          playerRef.current.playVideo();
        }
        const silent = ensureSilentAudio();
        if (silent) {
          silent.play().catch(() => {});
        }
      } else {
        if (typeof playerRef.current.pauseVideo === 'function') {
          playerRef.current.pauseVideo();
        }
        if (silentAudioRef.current) {
          silentAudioRef.current.pause();
        }
      }
    } catch {}
  }, [isPlaying]);

  // Sync volume & mute
  useEffect(() => {
    if (!playerRef.current || typeof playerRef.current.setVolume !== 'function') return;
    try {
      const targetVol = isMuted ? 0 : volume;
      playerRef.current.setVolume(targetVol);
    } catch {}
  }, [volume, isMuted]);

  // Sync seek requests
  useEffect(() => {
    if (seekRequested === null || !playerRef.current) return;
    try {
      if (typeof playerRef.current.seekTo === 'function') {
        playerRef.current.seekTo(seekRequested, true);
      }
    } catch {}
    onSeekHandled();
  }, [seekRequested, onSeekHandled]);

  // Time update polling — solo activo mientras se está reproduciendo (cero CPU en pausa)
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    if (!isPlaying) return;

    intervalRef.current = setInterval(() => {
      if (!playerRef.current) return;
      try {
        if (typeof playerRef.current.getCurrentTime === 'function') {
          const time = playerRef.current.getCurrentTime() || 0;
          const dur = playerRef.current.getDuration() || 0;
          onEngineTimeUpdate(time, dur);
        }
      } catch {}
    }, 500);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isPlaying, onEngineTimeUpdate]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        bottom: '-300px',
        right: '-300px',
        width: '1px',
        height: '1px',
        opacity: 0,
        pointerEvents: 'none',
        zIndex: -9999,
      }}
      aria-hidden="true"
    >
      <div id="roma-yt-audio-player-iframe" />
    </div>
  );
};

import { Song, Playlist, YouTubeAlbum } from '../types/music';

// Scoped key generators for Multi-Tenant & Multi-User isolation
export function getPlaylistsStorageKey(tenantId?: string, userId?: string): string {
  const t = (tenantId || 'global').trim();
  const u = (userId || 'guest').trim();
  return `roma_music_playlists_${t}_${u}`;
}

export function getFavoritesStorageKey(tenantId?: string, userId?: string): string {
  const t = (tenantId || 'global').trim();
  const u = (userId || 'guest').trim();
  return `roma_music_favorites_${t}_${u}`;
}

export function getLastPlayedStorageKey(tenantId?: string, userId?: string): string {
  const t = (tenantId || 'global').trim();
  const u = (userId || 'guest').trim();
  return `roma_music_last_played_${t}_${u}`;
}

export function getSettingsStorageKey(tenantId?: string, userId?: string): string {
  const t = (tenantId || 'global').trim();
  const u = (userId || 'guest').trim();
  return `roma_music_settings_${t}_${u}`;
}

export function getHistoryStorageKey(tenantId?: string, userId?: string): string {
  const t = (tenantId || 'global').trim();
  const u = (userId || 'guest').trim();
  return `roma_music_history_${t}_${u}`;
}

export function getAlbumCacheKey(queryKey: string): string {
  return `roma_music_albums_cache_${queryKey.toLowerCase().trim()}`;
}

export function extractYouTubePlaylistId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^(PL|OLAK5uy_|RDCLAK5uy_|UU|LL)[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,})/);
  return match ? match[1] : null;
}

const CLIENT_ALBUM_CACHE_TTL_MS = 45 * 60 * 1000;

export async function searchYouTubeAlbums(query: string): Promise<YouTubeAlbum[]> {
  const clean = query.trim();
  if (!clean) return [];

  const cacheKey = getAlbumCacheKey(clean);
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.expiresAt > Date.now() && Array.isArray(parsed.albums)) {
        return parsed.albums;
      }
    }
  } catch {}

  try {
    const res = await fetch(`/api/music/albums?q=${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      const albums: YouTubeAlbum[] = Array.isArray(data.albums) ? data.albums : [];
      if (albums.length > 0) {
        try {
          localStorage.setItem(
            cacheKey,
            JSON.stringify({ expiresAt: Date.now() + CLIENT_ALBUM_CACHE_TTL_MS, albums })
          );
        } catch {}
      }
      return albums;
    }
  } catch (err) {
    console.warn('Error fetching YouTube albums:', err);
  }
  return [];
}

export async function fetchYouTubeAlbumTracks(
  playlistId: string
): Promise<{ album: YouTubeAlbum; tracks: Song[] } | null> {
  const clean = playlistId.trim();
  if (!clean) return null;

  try {
    const res = await fetch(`/api/music/album/${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (data?.album && Array.isArray(data.tracks)) {
        return { album: data.album, tracks: data.tracks };
      }
    }
  } catch (err) {
    console.warn('Error fetching album tracks:', err);
  }
  return null;
}

export async function findFallbackVideoIds(
  title: string,
  artist: string,
  excludeIds: string[]
): Promise<string[]> {
  try {
    const params = new URLSearchParams({
      title: title || '',
      artist: artist || '',
      exclude: excludeIds.join(','),
    });
    const res = await fetch(`/api/music/fallback?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data.candidates) ? data.candidates : [];
    }
  } catch {}
  return [];
}

export function getListeningHistory(tenantId?: string, userId?: string): Song[] {
  try {
    const raw = localStorage.getItem(getHistoryStorageKey(tenantId, userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

export function recordListeningHistory(song: Song, tenantId?: string, userId?: string): Song[] {
  const prev = getListeningHistory(tenantId, userId);
  const filtered = prev.filter((s) => s.videoId !== song.videoId);
  const next = [{ ...song, addedAt: Date.now() }, ...filtered].slice(0, 25);
  try {
    localStorage.setItem(getHistoryStorageKey(tenantId, userId), JSON.stringify(next));
  } catch {}
  return next;
}

const GENERIC_ARTISTS = new Set([
  'youtube',
  'youtube music',
  'artista desconocido',
  'various artists',
  'lofi girl',
  'lofi girl / chilledcow',
  'instrumental',
  'synthwave / retrowave',
]);

/**
 * Calcula los artistas favoritos del usuario a partir de su historial reciente,
 * favoritos y canciones en playlists (sin llamadas extra al servidor).
 */
export function computeTopArtists(
  history: Song[],
  favorites: Song[],
  playlists: Playlist[],
  currentSong?: Song | null
): string[] {
  const scores = new Map<string, number>();

  const addScore = (artistRaw?: string, weight = 1) => {
    if (!artistRaw) return;
    // Tomar el artista principal antes de feat/ft/x/comma
    const clean = artistRaw
      .split(/\s*(?:,|&|feat\.?|ft\.?|x\s)\s*/i)[0]
      .replace(/ - Topic$/i, '')
      .trim();
    if (!clean || clean.length < 2) return;
    const norm = clean.toLowerCase();
    if (GENERIC_ARTISTS.has(norm)) return;

    const existingKey = Array.from(scores.keys()).find((k) => k.toLowerCase() === norm) || clean;
    scores.set(existingKey, (scores.get(existingKey) || 0) + weight);
  };

  if (currentSong) addScore(currentSong.artist, 4);
  history.forEach((s, idx) => addScore(s.artist, Math.max(1, 3 - idx * 0.1)));
  favorites.forEach((s) => addScore(s.artist, 3));
  playlists.forEach((pl) => {
    if (pl.id === 'default-lofi') return;
    pl.songs.forEach((s) => addScore(s.artist, 2));
  });

  return Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([artist]) => artist);
}

export async function searchMusic(query: string): Promise<Song[]> {
  const clean = query.trim();
  if (!clean) return [];

  try {
    const res = await fetch(`/api/music/search?q=${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.results)) {
        return data.results;
      }
    }
  } catch (err) {
    console.error('Error fetching search results from /api/music/search:', err);
  }

  // Client-side fallback if server fails
  try {
    const isYtUrl = clean.includes('youtube.com') || clean.includes('youtu.be');
    if (isYtUrl) {
      const directMatch = clean.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|live)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?/\s]{11})/);
      const videoId = directMatch ? directMatch[1] : null;
      if (videoId) {
        const noembedRes = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`);
        if (noembedRes.ok) {
          const info = await noembedRes.json();
          return [
            {
              id: videoId,
              videoId,
              title: info.title || 'Video de YouTube',
              artist: info.author_name || 'YouTube',
              thumbnailUrl: info.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              duration: 0,
              addedAt: Date.now(),
            },
          ];
        }
      }
    }
  } catch {}

  return [];
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (!clean || clean.length < 2) return [];

  try {
    const res = await fetch(`/api/music/suggestions?q=${encodeURIComponent(clean)}`);
    if (res.ok) {
      const data = await res.json();
      return Array.isArray(data.suggestions) ? data.suggestions : [];
    }
  } catch {}
  return [];
}

export function getDefaultPlaylist(): Playlist {
  return {
    id: 'default-lofi',
    name: 'Focus & Trabajo 🎧',
    description: 'Música relajante para concentrarse mientras trabajas en el sistema',
    accentColor: '#3b82f6',
    createdAt: Date.now(),
    songs: [
      {
        id: 'jfKfPfyJRdk',
        videoId: 'jfKfPfyJRdk',
        title: 'lofi hip hop radio 📚 - beats to relax/study to',
        artist: 'Lofi Girl',
        thumbnailUrl: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg',
        duration: 0,
        addedAt: Date.now(),
      },
      {
        id: '5qap5aO4i9A',
        videoId: '5qap5aO4i9A',
        title: 'Lofi Hip Hop Radio - Beats to Sleep/Chill to',
        artist: 'Lofi Girl',
        thumbnailUrl: 'https://i.ytimg.com/vi/5qap5aO4i9A/hqdefault.jpg',
        duration: 0,
        addedAt: Date.now(),
      },
    ],
  };
}

// Local Storage helpers with Tenant + User isolation
export function getSavedPlaylists(tenantId?: string, userId?: string): Playlist[] {
  const key = getPlaylistsStorageKey(tenantId, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }

    // Migration fallback: check legacy global key if tenant/user specific key doesn't exist yet
    const legacyRaw = localStorage.getItem('roma_music_playlists');
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem(key, legacyRaw);
        return parsed;
      }
    }
  } catch {}

  return [getDefaultPlaylist()];
}

export function savePlaylists(playlists: Playlist[], tenantId?: string, userId?: string): void {
  try {
    const key = getPlaylistsStorageKey(tenantId, userId);
    localStorage.setItem(key, JSON.stringify(playlists));
  } catch {}
}

export function getSavedFavorites(tenantId?: string, userId?: string): Song[] {
  const key = getFavoritesStorageKey(tenantId, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }

    // Migration fallback
    const legacyRaw = localStorage.getItem('roma_music_favorites');
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        localStorage.setItem(key, legacyRaw);
        return parsed;
      }
    }
  } catch {}
  return [];
}

export function saveFavorites(favorites: Song[], tenantId?: string, userId?: string): void {
  try {
    const key = getFavoritesStorageKey(tenantId, userId);
    localStorage.setItem(key, JSON.stringify(favorites));
  } catch {}
}

export function getSavedLastPlayed(tenantId?: string, userId?: string): Song | null {
  const key = getLastPlayedStorageKey(tenantId, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);

    const legacyRaw = localStorage.getItem('roma_music_last_played');
    if (legacyRaw) return JSON.parse(legacyRaw);
  } catch {}
  return null;
}

export function saveLastPlayed(song: Song | null, tenantId?: string, userId?: string): void {
  try {
    const key = getLastPlayedStorageKey(tenantId, userId);
    if (song) {
      localStorage.setItem(key, JSON.stringify(song));
    } else {
      localStorage.removeItem(key);
    }
  } catch {}
}

export function getPlayerSettings(tenantId?: string, userId?: string): { volume: number; repeatMode: 'off' | 'all' | 'one'; isShuffle: boolean } {
  const key = getSettingsStorageKey(tenantId, userId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);

    const legacyRaw = localStorage.getItem('roma_music_settings');
    if (legacyRaw) return JSON.parse(legacyRaw);
  } catch {}
  return { volume: 80, repeatMode: 'off', isShuffle: false };
}

export function savePlayerSettings(
  settings: { volume: number; repeatMode: 'off' | 'all' | 'one'; isShuffle: boolean },
  tenantId?: string,
  userId?: string
): void {
  try {
    const key = getSettingsStorageKey(tenantId, userId);
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {}
}

// Server API Synchronization per User & Tenant
export async function fetchUserMusicLibrary(
  token: string | null
): Promise<{ playlists?: Playlist[]; favorites?: Song[] } | null> {
  if (!token) return null;
  try {
    const res = await fetch('/api/music/library', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      return {
        playlists: Array.isArray(data.playlists) ? data.playlists : [],
        favorites: Array.isArray(data.favorites) ? data.favorites : [],
      };
    }
  } catch (err) {
    console.warn('Could not sync music library with server:', err);
  }
  return null;
}

export async function saveUserMusicLibrary(
  token: string | null,
  data: { playlists?: Playlist[]; favorites?: Song[] }
): Promise<void> {
  if (!token) return;
  try {
    await fetch('/api/music/library', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });
  } catch (err) {
    console.warn('Could not save music library to server:', err);
  }
}

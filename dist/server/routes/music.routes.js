"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const db_1 = require("../db");
const router = (0, express_1.Router)();
// Helper to extract 11-char video ID
function extractVideoId(input) {
    if (!input)
        return null;
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed))
        return trimmed;
    const match = trimmed.match(/(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|live)\/|.*[?&]v=|shorts\/)|youtu\.be\/)([^"&?/\s]{11})/);
    return match ? match[1] : null;
}
// Helper to extract YouTube playlist/album ID (PL..., OLAK5uy_..., RDCLAK5uy_...)
function extractPlaylistId(input) {
    if (!input)
        return null;
    const trimmed = input.trim();
    if (/^(PL|OLAK5uy_|RDCLAK5uy_|UU|LL)[a-zA-Z0-9_-]{10,}$/.test(trimmed))
        return trimmed;
    const match = trimmed.match(/[?&]list=([a-zA-Z0-9_-]{10,})/);
    return match ? match[1] : null;
}
// Lightweight in-memory TTL cache (15 min) for album searches & tracklists
const ALBUM_CACHE_TTL_MS = 15 * 60 * 1000;
const albumSearchCache = new Map();
const albumDetailCache = new Map();
const YT_INNERTUBE_HEADERS = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
};
const YT_INNERTUBE_CONTEXT = {
    client: {
        clientName: 'WEB',
        clientVersion: '2.20250101.00.00',
        hl: 'es',
        gl: 'US',
    },
};
function parseTrackCount(text) {
    if (!text)
        return 0;
    const m = String(text).replace(/[.,\s]/g, '').match(/(\d+)/);
    return m ? Number(m[1]) : 0;
}
// Clean song title and artist
function cleanSongTitle(rawTitle, author) {
    if (!rawTitle)
        return { title: 'Canción Desconocida', artist: author || 'Artista Desconocido' };
    let title = rawTitle
        .replace(/\[(Official\s*Video|Music\s*Video|Video\s*Oficial|Audio\s*Oficial|Audio|HD|4K|HQ|Lyric\s*Video|Letra)\]/gi, '')
        .replace(/\((Official\s*Video|Music\s*Video|Video\s*Oficial|Audio\s*Oficial|Audio|HD|4K|HQ|Lyric\s*Video|Letra|En\s*Vivo|Live)\)/gi, '')
        .trim();
    let artist = (author && author !== 'YouTube' && author !== 'YouTube Music') ? author : '';
    const sep = title.includes(' - ') ? ' - ' : title.includes(' – ') ? ' – ' : null;
    if (sep) {
        const parts = title.split(sep);
        artist = parts[0].trim();
        title = parts.slice(1).join(sep).trim();
    }
    return {
        title: title || rawTitle,
        artist: artist || author || 'Artista Desconocido',
    };
}
// Parse duration "3:45" or "1:02:15" to seconds
function parseDuration(durationStr) {
    if (!durationStr)
        return 0;
    const parts = durationStr.split(':').map(Number);
    if (parts.some(isNaN))
        return 0;
    if (parts.length === 2)
        return parts[0] * 60 + parts[1];
    if (parts.length === 3)
        return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
}
// GET /api/music/suggestions?q=...
router.get('/suggestions', async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        if (!q || q.length < 2) {
            return res.json({ suggestions: [] });
        }
        const url = `https://suggestqueries.google.com/complete/search?client=chrome&ds=yt&q=${encodeURIComponent(q)}`;
        const response = await fetch(url);
        if (!response.ok) {
            return res.json({ suggestions: [] });
        }
        const data = await response.json();
        const suggestions = Array.isArray(data) && Array.isArray(data[1]) ? data[1].slice(0, 8) : [];
        return res.json({ suggestions });
    }
    catch (error) {
        return res.json({ suggestions: [] });
    }
});
// GET /api/music/search?q=...
router.get('/search', async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        if (!q) {
            return res.json({ results: [] });
        }
        // Direct video link or ID
        const directId = extractVideoId(q);
        if (directId) {
            try {
                const noembedRes = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${directId}`)}`);
                if (noembedRes.ok) {
                    const info = await noembedRes.json();
                    const { title, artist } = cleanSongTitle(info.title || '', info.author_name);
                    return res.json({
                        results: [
                            {
                                id: directId,
                                videoId: directId,
                                title,
                                artist,
                                thumbnailUrl: info.thumbnail_url || `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
                                duration: 0,
                                addedAt: Date.now(),
                            },
                        ],
                    });
                }
            }
            catch { }
        }
        // YouTube Innertube search
        const ytRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            },
            body: JSON.stringify({
                context: {
                    client: {
                        clientName: 'WEB',
                        clientVersion: '2.20250101.00.00',
                        hl: 'es',
                        gl: 'US',
                    },
                },
                query: q,
            }),
        });
        if (!ytRes.ok) {
            return res.json({ results: [] });
        }
        const data = await ytRes.json();
        const results = [];
        // Parse contents from Innertube response
        const primaryContents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents
            ?.sectionListRenderer?.contents || [];
        for (const section of primaryContents) {
            const items = section.itemSectionRenderer?.contents || [];
            for (const item of items) {
                const vr = item.videoRenderer;
                if (!vr || !vr.videoId)
                    continue;
                const videoId = vr.videoId;
                const rawTitle = vr.title?.runs?.[0]?.text || vr.title?.accessibility?.accessibilityData?.label || '';
                const author = vr.ownerText?.runs?.[0]?.text || vr.shortBylineText?.runs?.[0]?.text || '';
                const durationText = vr.lengthText?.simpleText || vr.lengthText?.runs?.[0]?.text || '';
                const durationSec = parseDuration(durationText);
                const thumbs = vr.thumbnail?.thumbnails || [];
                const thumbUrl = thumbs.length > 0 ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
                const { title, artist } = cleanSongTitle(rawTitle, author);
                results.push({
                    id: videoId,
                    videoId,
                    title,
                    artist,
                    thumbnailUrl: thumbUrl,
                    duration: durationSec,
                    addedAt: Date.now(),
                });
                if (results.length >= 25)
                    break;
            }
            if (results.length >= 25)
                break;
        }
        return res.json({ results });
    }
    catch (error) {
        console.error('Error in /api/music/search:', error);
        return res.status(500).json({ error: 'Error al buscar en YouTube' });
    }
});
// GET /api/music/albums?q=... — Buscar álbumes y playlists de YouTube
router.get('/albums', async (req, res) => {
    try {
        const rawQ = String(req.query.q || '').trim();
        if (!rawQ) {
            return res.json({ albums: [] });
        }
        const cacheKey = rawQ.toLowerCase();
        const cached = albumSearchCache.get(cacheKey);
        if (cached && cached.expiresAt > Date.now()) {
            return res.json({ albums: cached.data });
        }
        const ytRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
            method: 'POST',
            headers: YT_INNERTUBE_HEADERS,
            body: JSON.stringify({
                context: YT_INNERTUBE_CONTEXT,
                query: rawQ,
                params: 'EgIQAw%3D%3D', // Filtro de playlists / álbumes en YouTube
            }),
        });
        if (!ytRes.ok) {
            return res.json({ albums: [] });
        }
        const data = await ytRes.json();
        const albums = [];
        const seen = new Set();
        const walk = (node) => {
            if (!node || typeof node !== 'object' || albums.length >= 16)
                return;
            // Formato moderno YouTube: lockupViewModel
            if (node.lockupViewModel) {
                const lv = node.lockupViewModel;
                const playlistId = lv.contentId;
                if (playlistId && !seen.has(playlistId)) {
                    const title = lv.metadata?.lockupMetadataViewModel?.title?.content || '';
                    const rows = lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
                    const firstRowText = rows[0]?.metadataParts?.[0]?.text?.content || 'YouTube Music';
                    const thumbSources = lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ||
                        lv.contentImage?.thumbnailViewModel?.image?.sources ||
                        [];
                    const thumbnailUrl = thumbSources.length > 0 ? thumbSources[thumbSources.length - 1].url : '';
                    const overlays = lv.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays || [];
                    let trackCount = 0;
                    for (const ov of overlays) {
                        const badgeText = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
                        if (badgeText) {
                            trackCount = parseTrackCount(badgeText);
                            break;
                        }
                    }
                    if (title && thumbnailUrl) {
                        seen.add(playlistId);
                        albums.push({
                            id: playlistId,
                            playlistId,
                            title,
                            artist: firstRowText,
                            thumbnailUrl,
                            trackCount,
                        });
                    }
                }
                return;
            }
            // Formato clásico YouTube: playlistRenderer
            if (node.playlistRenderer) {
                const pr = node.playlistRenderer;
                const playlistId = pr.playlistId;
                if (playlistId && !seen.has(playlistId)) {
                    const title = pr.title?.simpleText || pr.title?.runs?.[0]?.text || '';
                    const artist = pr.shortBylineText?.runs?.[0]?.text ||
                        pr.longBylineText?.runs?.[0]?.text ||
                        'YouTube Music';
                    const thumbs = pr.thumbnails?.[0]?.thumbnails || pr.thumbnail?.thumbnails || [];
                    const thumbnailUrl = thumbs.length > 0 ? thumbs[thumbs.length - 1].url : '';
                    const trackCount = parseTrackCount(pr.videoCount);
                    if (title && thumbnailUrl) {
                        seen.add(playlistId);
                        albums.push({
                            id: playlistId,
                            playlistId,
                            title,
                            artist,
                            thumbnailUrl,
                            trackCount,
                        });
                    }
                }
                return;
            }
            if (Array.isArray(node)) {
                for (const item of node)
                    walk(item);
            }
            else {
                for (const key of Object.keys(node))
                    walk(node[key]);
            }
        };
        walk(data.contents);
        albumSearchCache.set(cacheKey, {
            expiresAt: Date.now() + ALBUM_CACHE_TTL_MS,
            data: albums,
        });
        return res.json({ albums });
    }
    catch (error) {
        console.error('Error in /api/music/albums:', error);
        return res.status(500).json({ error: 'Error al buscar álbumes en YouTube' });
    }
});
// GET /api/music/album/:playlistId — Obtener pistas de un álbum/playlist de YouTube
router.get('/album/:playlistId', async (req, res) => {
    try {
        const rawId = decodeURIComponent(String(req.params.playlistId || '').trim());
        const playlistId = extractPlaylistId(rawId) || rawId;
        if (!playlistId || playlistId.length < 8) {
            return res.status(400).json({ error: 'ID de álbum o playlist no válido' });
        }
        const cached = albumDetailCache.get(playlistId);
        if (cached && cached.expiresAt > Date.now()) {
            return res.json(cached.data);
        }
        const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`;
        const ytRes = await fetch('https://www.youtube.com/youtubei/v1/browse?prettyPrint=false', {
            method: 'POST',
            headers: YT_INNERTUBE_HEADERS,
            body: JSON.stringify({
                context: YT_INNERTUBE_CONTEXT,
                browseId,
            }),
        });
        if (!ytRes.ok) {
            return res.status(502).json({ error: 'No se pudo cargar el álbum desde YouTube' });
        }
        const data = await ytRes.json();
        const albumTitle = data.metadata?.playlistMetadataRenderer?.title ||
            data.header?.playlistHeaderRenderer?.title?.simpleText ||
            data.header?.pageHeaderRenderer?.pageTitle ||
            'Álbum de YouTube';
        const tracks = [];
        const seen = new Set();
        const walk = (node) => {
            if (!node || typeof node !== 'object' || tracks.length >= 60)
                return;
            // Formato moderno YouTube: lockupViewModel
            if (node.lockupViewModel) {
                const lv = node.lockupViewModel;
                const videoId = lv.contentId;
                if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
                    const rawTitle = lv.metadata?.lockupMetadataViewModel?.title?.content || '';
                    const rows = lv.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
                    const author = rows[0]?.metadataParts?.[0]?.text?.content || '';
                    const thumbSources = lv.contentImage?.thumbnailViewModel?.image?.sources || [];
                    const thumbUrl = thumbSources.length > 0
                        ? thumbSources[thumbSources.length - 1].url
                        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
                    const overlays = lv.contentImage?.thumbnailViewModel?.overlays || [];
                    let durationSec = 0;
                    for (const ov of overlays) {
                        const badgeText = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
                        if (badgeText && badgeText.includes(':')) {
                            durationSec = parseDuration(badgeText);
                            break;
                        }
                    }
                    if (rawTitle) {
                        seen.add(videoId);
                        const { title, artist } = cleanSongTitle(rawTitle, author);
                        tracks.push({
                            id: videoId,
                            videoId,
                            title,
                            artist,
                            thumbnailUrl: thumbUrl,
                            duration: durationSec,
                            addedAt: Date.now(),
                        });
                    }
                }
                return;
            }
            // Formato clásico YouTube: playlistVideoRenderer
            if (node.playlistVideoRenderer) {
                const vr = node.playlistVideoRenderer;
                const videoId = vr.videoId;
                if (videoId && !seen.has(videoId)) {
                    const rawTitle = vr.title?.runs?.[0]?.text || vr.title?.simpleText || '';
                    const author = vr.shortBylineText?.runs?.[0]?.text || '';
                    const durationSec = Number(vr.lengthSeconds) || parseDuration(vr.lengthText?.simpleText);
                    const thumbs = vr.thumbnail?.thumbnails || [];
                    const thumbUrl = thumbs.length > 0
                        ? thumbs[thumbs.length - 1].url
                        : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
                    if (rawTitle) {
                        seen.add(videoId);
                        const { title, artist } = cleanSongTitle(rawTitle, author);
                        tracks.push({
                            id: videoId,
                            videoId,
                            title,
                            artist,
                            thumbnailUrl: thumbUrl,
                            duration: durationSec,
                            addedAt: Date.now(),
                        });
                    }
                }
                return;
            }
            if (Array.isArray(node)) {
                for (const item of node)
                    walk(item);
            }
            else {
                for (const key of Object.keys(node))
                    walk(node[key]);
            }
        };
        walk(data.contents);
        const payload = {
            album: {
                id: playlistId,
                playlistId,
                title: albumTitle,
                artist: tracks[0]?.artist || 'YouTube Music',
                thumbnailUrl: tracks[0]?.thumbnailUrl || '',
                trackCount: tracks.length,
            },
            tracks,
        };
        if (tracks.length > 0) {
            albumDetailCache.set(playlistId, {
                expiresAt: Date.now() + ALBUM_CACHE_TTL_MS,
                data: payload,
            });
        }
        return res.json(payload);
    }
    catch (error) {
        console.error('Error in /api/music/album/:playlistId:', error);
        return res.status(500).json({ error: 'Error al obtener canciones del álbum' });
    }
});
// GET /api/music/fallback?title=...&artist=...&exclude=... — Buscar versiones alternativas reproducibles cuando YT devuelve Error 150/101
router.get('/fallback', async (req, res) => {
    try {
        const rawTitle = String(req.query.title || '').trim();
        const rawArtist = String(req.query.artist || '').trim();
        const excludeRaw = String(req.query.exclude || '').trim();
        const excluded = new Set(excludeRaw
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean));
        if (!rawTitle && !rawArtist) {
            return res.json({ candidates: [] });
        }
        // Limpiar ruido del título (paréntesis largos, pipe, etc.) para encontrar mejores versiones alternativas
        const cleanBaseTitle = rawTitle
            .split('|')[0]
            .replace(/\(.*?\)|\[.*?\]/g, '')
            .trim()
            .slice(0, 60);
        const cleanBaseArtist = rawArtist && !/^(youtube|best music|artista desconocido|various artists)$/i.test(rawArtist)
            ? rawArtist.slice(0, 40)
            : '';
        const query = `${cleanBaseTitle} ${cleanBaseArtist} audio letra`.trim();
        const ytRes = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
            method: 'POST',
            headers: YT_INNERTUBE_HEADERS,
            body: JSON.stringify({
                context: YT_INNERTUBE_CONTEXT,
                query,
            }),
        });
        if (!ytRes.ok) {
            return res.json({ candidates: [] });
        }
        const data = await ytRes.json();
        const candidates = [];
        const primaryContents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents
            ?.sectionListRenderer?.contents || [];
        for (const section of primaryContents) {
            const items = section.itemSectionRenderer?.contents || [];
            for (const item of items) {
                const vr = item.videoRenderer;
                if (!vr?.videoId)
                    continue;
                if (excluded.has(vr.videoId) || candidates.includes(vr.videoId))
                    continue;
                candidates.push(vr.videoId);
                if (candidates.length >= 6)
                    break;
            }
            if (candidates.length >= 6)
                break;
        }
        return res.json({ candidates });
    }
    catch (error) {
        console.error('Error in /api/music/fallback:', error);
        return res.json({ candidates: [] });
    }
});
// GET /api/music/metadata?id=...
router.get('/metadata', async (req, res) => {
    try {
        const raw = String(req.query.id || req.query.url || '').trim();
        const videoId = extractVideoId(raw);
        if (!videoId) {
            return res.status(400).json({ error: 'ID o URL de video no válido' });
        }
        const noembedRes = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`);
        if (noembedRes.ok) {
            const info = await noembedRes.json();
            const { title, artist } = cleanSongTitle(info.title || '', info.author_name);
            return res.json({
                id: videoId,
                videoId,
                title,
                artist,
                thumbnailUrl: info.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                duration: 0,
                addedAt: Date.now(),
            });
        }
        return res.json({
            id: videoId,
            videoId,
            title: `Canción (${videoId})`,
            artist: 'YouTube',
            thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            duration: 0,
            addedAt: Date.now(),
        });
    }
    catch (err) {
        return res.status(500).json({ error: 'Error al obtener metadatos' });
    }
});
// GET /api/music/library - Obtener playlists y favoritos del usuario autenticado en su tenant
router.get('/library', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const userId = req.auth?.user?.id;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: 'Tenant o usuario no identificado' });
        }
        const data = await db_1.db.getUserMusicData(tenantId, userId);
        return res.json({ success: true, ...data });
    }
    catch (error) {
        console.error('Error fetching user music library:', error);
        return res.status(500).json({ error: error.message || 'Error al obtener biblioteca de música' });
    }
});
// POST /api/music/library - Guardar playlists y/o favoritos del usuario autenticado en su tenant
router.post('/library', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const userId = req.auth?.user?.id;
        if (!tenantId || !userId) {
            return res.status(400).json({ error: 'Tenant o usuario no identificado' });
        }
        const { playlists, favorites } = req.body || {};
        await db_1.db.saveUserMusicData(tenantId, userId, { playlists, favorites });
        return res.json({ success: true });
    }
    catch (error) {
        console.error('Error saving user music library:', error);
        return res.status(500).json({ error: error.message || 'Error al guardar biblioteca de música' });
    }
});
exports.default = router;

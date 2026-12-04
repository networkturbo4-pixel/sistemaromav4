"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicWhiteboardRouter = void 0;
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const auth_1 = require("../middleware/auth");
const db_1 = require("../db");
const googleDriveService_1 = require("../services/googleDriveService");
const drive_routes_1 = require("./drive.routes");
const whiteboardRealtimeService_1 = require("../services/whiteboardRealtimeService");
const router = (0, express_1.Router)();
exports.publicWhiteboardRouter = (0, express_1.Router)();
// Multer storage for whiteboard media uploads
const whiteboardUploadStorage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => {
        const dir = path_1.default.resolve(process.cwd(), 'uploads', 'whiteboards');
        if (!fs_1.default.existsSync(dir)) {
            fs_1.default.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const ext = path_1.default.extname(file.originalname) || '.png';
        const unique = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        cb(null, `wb-${unique}${ext}`);
    },
});
const upload = (0, multer_1.default)({
    storage: whiteboardUploadStorage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});
// =============================================================================
// CARPETAS DE PIZARRAS
// =============================================================================
// GET /api/workspace/whiteboards/folders
router.get('/folders', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const folders = await db_1.db.getWhiteboardFolders(tenantId);
        return res.json({ success: true, folders });
    }
    catch (error) {
        console.error('Error fetching whiteboard folders:', error);
        return res.status(500).json({ error: error.message || 'Error al listar carpetas' });
    }
});
// POST /api/workspace/whiteboards/folders
router.post('/folders', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const userId = req.auth?.user?.id || 'usr-system';
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const { name, color } = req.body;
        if (!name?.trim()) {
            return res.status(400).json({ error: 'El nombre de la carpeta es requerido' });
        }
        const folder = await db_1.db.createWhiteboardFolder(tenantId, { name, color }, userId);
        return res.status(201).json({ success: true, folder });
    }
    catch (error) {
        console.error('Error creating whiteboard folder:', error);
        return res.status(500).json({ error: error.message || 'Error al crear carpeta' });
    }
});
// PUT /api/workspace/whiteboards/folders/:folderId
router.put('/folders/:folderId', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const folderId = req.params.folderId;
        const { name, color } = req.body;
        const folder = await db_1.db.updateWhiteboardFolder(folderId, tenantId, { name, color });
        if (!folder) {
            return res.status(404).json({ error: 'Carpeta no encontrada' });
        }
        return res.json({ success: true, folder });
    }
    catch (error) {
        console.error('Error updating whiteboard folder:', error);
        return res.status(500).json({ error: error.message || 'Error al actualizar carpeta' });
    }
});
// DELETE /api/workspace/whiteboards/folders/:folderId
router.delete('/folders/:folderId', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const folderId = req.params.folderId;
        const ok = await db_1.db.deleteWhiteboardFolder(folderId, tenantId);
        return res.json({ success: ok });
    }
    catch (error) {
        console.error('Error deleting whiteboard folder:', error);
        return res.status(500).json({ error: error.message || 'Error al eliminar carpeta' });
    }
});
// =============================================================================
// LISTAR Y GESTIONAR PIZARRAS (CRUD)
// =============================================================================
// GET /api/workspace/whiteboards
router.get('/', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const userId = req.auth?.user?.id;
        const isAdmin = req.auth?.user?.roleId === 'role-admin';
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const { folderId, search, tag } = req.query;
        const list = await db_1.db.getWhiteboards(tenantId, {
            folderId: typeof folderId === 'string' ? folderId : undefined,
            search: typeof search === 'string' ? search : undefined,
            tag: typeof tag === 'string' ? tag : undefined,
        }, userId, isAdmin);
        return res.json({ success: true, whiteboards: list });
    }
    catch (error) {
        console.error('Error fetching whiteboards:', error);
        return res.status(500).json({ error: error.message || 'Error al obtener pizarras' });
    }
});
// POST /api/workspace/whiteboards
router.post('/', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const user = req.auth?.user;
        if (!tenantId || !user) {
            return res.status(401).json({ error: 'Usuario o tenant no especificado' });
        }
        const { title, folderId, tags, profilePic, accessType, publicRole, initialInvites } = req.body;
        const board = await db_1.db.createWhiteboard(tenantId, {
            title: title || 'Pizarra Creativa',
            folderId,
            tags,
            profilePic,
            accessType,
            publicRole,
            initialInvites,
        }, user.id, user.name, user.avatar || '');
        return res.status(201).json({ success: true, whiteboard: board });
    }
    catch (error) {
        console.error('Error creating whiteboard:', error);
        return res.status(500).json({ error: error.message || 'Error al crear pizarra' });
    }
});
// GET /api/workspace/whiteboards/:id
router.get('/:id', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        const board = await db_1.db.getWhiteboardById(id, tenantId);
        if (!board) {
            return res.status(404).json({ error: 'Pizarra no encontrada' });
        }
        return res.json({ success: true, whiteboard: board });
    }
    catch (error) {
        console.error('Error getting whiteboard by id:', error);
        return res.status(500).json({ error: error.message || 'Error al obtener pizarra' });
    }
});
// PUT /api/workspace/whiteboards/:id
router.put('/:id', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const updated = await db_1.db.updateWhiteboard(id, tenantId, req.body);
        if (!updated) {
            return res.status(404).json({ error: 'Pizarra no encontrada' });
        }
        return res.json({ success: true, whiteboard: updated });
    }
    catch (error) {
        console.error('Error updating whiteboard:', error);
        return res.status(500).json({ error: error.message || 'Error al actualizar pizarra' });
    }
});
// PUT /api/workspace/whiteboards/:id/canvas (AUTOSAVE & MANUAL SAVE)
router.put('/:id/canvas', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        const { content, thumbnail } = req.body;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const ok = await db_1.db.saveWhiteboardCanvas(id, tenantId, content, thumbnail);
        if (!ok) {
            return res.status(404).json({ error: 'No se pudo guardar el canvas' });
        }
        return res.json({ success: true, savedAt: new Date().toISOString() });
    }
    catch (error) {
        console.error('Error saving whiteboard canvas:', error);
        return res.status(500).json({ error: error.message || 'Error al guardar canvas' });
    }
});
// DELETE /api/workspace/whiteboards/:id
router.delete('/:id', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        if (!tenantId) {
            return res.status(400).json({ error: 'Tenant no especificado' });
        }
        const ok = await db_1.db.deleteWhiteboard(id, tenantId);
        return res.json({ success: ok });
    }
    catch (error) {
        console.error('Error deleting whiteboard:', error);
        return res.status(500).json({ error: error.message || 'Error al eliminar pizarra' });
    }
});
// POST /api/workspace/whiteboards/:id/duplicate
router.post('/:id/duplicate', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const user = req.auth?.user;
        const id = req.params.id;
        if (!tenantId || !user) {
            return res.status(401).json({ error: 'No autorizado' });
        }
        const copy = await db_1.db.duplicateWhiteboard(id, tenantId, user.id, user.name);
        if (!copy) {
            return res.status(404).json({ error: 'Pizarra original no encontrada' });
        }
        return res.status(201).json({ success: true, whiteboard: copy });
    }
    catch (error) {
        console.error('Error duplicating whiteboard:', error);
        return res.status(500).json({ error: error.message || 'Error al duplicar pizarra' });
    }
});
// =============================================================================
// COMPARTIR Y ACCESOS
// =============================================================================
// GET /api/workspace/whiteboards/:id/share
router.get('/:id/share', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        const board = await db_1.db.getWhiteboardById(id, tenantId);
        if (!board) {
            return res.status(404).json({ error: 'Pizarra no encontrada' });
        }
        // Listar usuarios del tenant para selector
        const users = (await db_1.db.getUsersByTenant(tenantId || '')) || [];
        return res.json({
            success: true,
            data: {
                id: board.id,
                title: board.title,
                accessType: board.accessType,
                publicRole: board.publicRole,
                shareToken: board.shareToken,
                assignedUsers: board.assignedUsers || [],
                invitations: board.invitations || [],
                availableUsers: users.map((u) => ({
                    id: u.id,
                    name: u.name,
                    email: u.email,
                    avatar: u.avatar || '',
                })),
            },
        });
    }
    catch (error) {
        console.error('Error fetching share info:', error);
        return res.status(500).json({ error: error.message || 'Error al obtener datos para compartir' });
    }
});
// PUT /api/workspace/whiteboards/:id/share
router.put('/:id/share', auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = req.auth?.tenant?.id;
        const id = req.params.id;
        const { accessType, publicRole, assignedUsers, invitations } = req.body;
        const board = await db_1.db.getWhiteboardById(id, tenantId);
        if (!board) {
            return res.status(404).json({ error: 'Pizarra no encontrada' });
        }
        const updated = await db_1.db.updateWhiteboard(id, tenantId || '', {
            accessType: accessType || board.accessType,
            publicRole: publicRole || board.publicRole,
            assignedUsers: assignedUsers || board.assignedUsers,
            invitations: invitations || board.invitations,
        });
        return res.json({ success: true, whiteboard: updated });
    }
    catch (error) {
        console.error('Error updating share configuration:', error);
        return res.status(500).json({ error: error.message || 'Error al actualizar configuración compartida' });
    }
});
// =============================================================================
// SUBIDA DE ARCHIVOS / ASSETS PARA EL LIENZO (IMAGEN, STICKY, MEDIA)
// =============================================================================
// POST /api/workspace/whiteboards/upload-asset
router.post('/upload-asset', auth_1.requireAuth, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No se subió ningún archivo' });
        }
        const relativeUrl = `/uploads/whiteboards/${req.file.filename}`;
        let driveId = undefined;
        // Subida opcional a Google Drive en segundo plano si está disponible
        await (0, drive_routes_1.ensureDriveConfigForTenant)(req.auth?.tenant?.id);
        if (googleDriveService_1.googleDriveService.isReady()) {
            try {
                const rootFolderId = googleDriveService_1.googleDriveService.getRootFolderId();
                const stream = fs_1.default.createReadStream(req.file.path);
                const driveUpload = await googleDriveService_1.googleDriveService.uploadStream({
                    fileName: req.file.filename,
                    mimeType: req.file.mimetype,
                    stream,
                    parentFolderId: rootFolderId,
                });
                if (driveUpload && driveUpload.id) {
                    driveId = driveUpload.id;
                }
            }
            catch (driveErr) {
                console.warn('Drive upload failed, using local asset:', driveErr);
            }
        }
        return res.json({
            success: true,
            url: relativeUrl,
            driveId,
            fileName: req.file.originalname,
            size: req.file.size,
        });
    }
    catch (error) {
        console.error('Error uploading whiteboard asset:', error);
        return res.status(500).json({ error: error.message || 'Error al subir asset de pizarra' });
    }
});
// =============================================================================
// TIEMPO REAL (SSE FALLBACK + HTTP BROADCAST PARA CPANEL / PROXIES)
// =============================================================================
// GET /api/workspace/whiteboards/:id/stream
router.get('/:id/stream', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const clientId = (typeof req.query.clientId === 'string' && req.query.clientId) ||
        `sse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    whiteboardRealtimeService_1.whiteboardRealtimeService.registerSseClient(id, {
        clientId,
        userId: user?.id || clientId,
        name: user?.name || 'Usuario',
        avatar: user?.avatar || '',
        role: 'editor',
    }, res);
});
// POST /api/workspace/whiteboards/:id/realtime
router.post('/:id/realtime', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const { clientId, event } = req.body || {};
    if (!clientId || !event) {
        return res.status(400).json({ error: 'clientId y event son requeridos' });
    }
    whiteboardRealtimeService_1.whiteboardRealtimeService.handleIncomingEvent(id, clientId, event);
    return res.json({ ok: true });
});
// =============================================================================
// COMENTARIOS CON PINES EN EL LIENZO
// =============================================================================
router.get('/:id/comments', auth_1.requireAuth, async (req, res) => {
    const board = await db_1.db.getWhiteboardById(req.params.id, req.auth?.tenant?.id);
    if (!board)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    return res.json({ success: true, comments: board.comments || [] });
});
router.post('/:id/comments', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const { x, y, text, targetObjectId, authorColor } = req.body || {};
    if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'El comentario no puede estar vacío' });
    }
    const comment = await db_1.db.addWhiteboardComment(id, {
        x: Number(x) || 0,
        y: Number(y) || 0,
        targetObjectId,
        text: String(text),
        authorId: user?.id || 'usr',
        authorName: user?.name || 'Usuario',
        authorAvatar: user?.avatar || '',
        authorColor,
    });
    if (!comment)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'comments:sync',
        comments: board?.comments || [],
    });
    return res.status(201).json({ success: true, comment, comments: board?.comments || [] });
});
router.post('/:id/comments/:commentId/replies', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const commentId = req.params.commentId;
    const user = req.auth?.user;
    const { text, authorColor } = req.body || {};
    if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'La respuesta no puede estar vacía' });
    }
    const comment = await db_1.db.replyWhiteboardComment(id, commentId, {
        text: String(text),
        authorId: user?.id || 'usr',
        authorName: user?.name || 'Usuario',
        authorAvatar: user?.avatar || '',
        authorColor,
    });
    if (!comment)
        return res.status(404).json({ error: 'Comentario no encontrado' });
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'comments:sync',
        comments: board?.comments || [],
    });
    return res.json({ success: true, comment, comments: board?.comments || [] });
});
router.patch('/:id/comments/:commentId/resolve', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const commentId = req.params.commentId;
    const resolved = Boolean(req.body?.resolved);
    const comment = await db_1.db.toggleResolveWhiteboardComment(id, commentId, resolved);
    if (!comment)
        return res.status(404).json({ error: 'Comentario no encontrado' });
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'comments:sync',
        comments: board?.comments || [],
    });
    return res.json({ success: true, comment, comments: board?.comments || [] });
});
router.delete('/:id/comments/:commentId', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const commentId = req.params.commentId;
    const ok = await db_1.db.deleteWhiteboardComment(id, commentId);
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'comments:sync',
        comments: board?.comments || [],
    });
    return res.json({ success: ok, comments: board?.comments || [] });
});
// =============================================================================
// HISTORIAL DE VERSIONES (SNAPSHOTS)
// =============================================================================
router.get('/:id/versions', auth_1.requireAuth, async (req, res) => {
    const board = await db_1.db.getWhiteboardById(req.params.id, req.auth?.tenant?.id);
    if (!board)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    return res.json({ success: true, versions: board.versions || [] });
});
router.post('/:id/versions', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const { label, content, thumbnail } = req.body || {};
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    if (!board)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    const version = await db_1.db.createWhiteboardVersion(id, {
        label: label || `Snapshot ${new Date().toLocaleTimeString()}`,
        content: content || board.content || '{}',
        thumbnail: thumbnail || board.thumbnail,
        createdBy: user?.id || 'usr',
        createdByName: user?.name || 'Usuario',
    });
    return res.status(201).json({ success: true, version, versions: board.versions || [] });
});
router.post('/:id/versions/:versionId/restore', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const versionId = req.params.versionId;
    const board = await db_1.db.restoreWhiteboardVersion(id, versionId);
    if (!board)
        return res.status(404).json({ error: 'Versión no encontrada' });
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'canvas:op',
        op: { kind: 'replace', content: board.content },
        ts: Date.now(),
    });
    return res.json({ success: true, whiteboard: board });
});
// =============================================================================
// FACILITACIÓN: DOT VOTING Y TEMPORIZADOR SINCRONIZADO
// =============================================================================
router.put('/:id/voting', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const { active, title, maxVotesPerUser, reset } = req.body || {};
    const board = await db_1.db.getWhiteboardById(id, req.auth?.tenant?.id);
    if (!board)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    let session = null;
    if (active) {
        session = {
            id: `vote-${Date.now()}`,
            title: title || 'Votación de Ideas',
            active: true,
            maxVotesPerUser: Math.max(1, Math.min(20, Number(maxVotesPerUser) || 3)),
            votes: reset || !board.votingSession ? {} : board.votingSession.votes || {},
            createdBy: user?.id || 'usr',
            createdAt: new Date().toISOString(),
        };
    }
    else if (board.votingSession) {
        session = {
            ...board.votingSession,
            active: false,
            endedAt: new Date().toISOString(),
        };
    }
    const saved = await db_1.db.updateWhiteboardVoting(id, session);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'voting:sync',
        votingSession: saved,
    });
    return res.json({ success: true, votingSession: saved });
});
router.post('/:id/voting/vote', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const { objectId, delta } = req.body || {};
    if (!objectId)
        return res.status(400).json({ error: 'objectId requerido' });
    const saved = await db_1.db.castWhiteboardVote(id, String(objectId), user?.id || 'usr', delta === -1 ? -1 : 1);
    if (!saved)
        return res.status(400).json({ error: 'No hay una votación activa' });
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'voting:sync',
        votingSession: saved,
    });
    return res.json({ success: true, votingSession: saved });
});
router.put('/:id/timer', auth_1.requireAuth, async (req, res) => {
    const id = req.params.id;
    const user = req.auth?.user;
    const { durationSec, remainingSec, running } = req.body || {};
    const state = {
        durationSec: Math.max(10, Number(durationSec) || 300),
        remainingSec: Math.max(0, Number(remainingSec ?? durationSec) || 0),
        running: Boolean(running),
        startedAt: running ? new Date().toISOString() : null,
        startedBy: user?.name || 'Usuario',
    };
    const saved = await db_1.db.updateWhiteboardTimer(id, state);
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(id, {
        type: 'timer:sync',
        timerState: saved,
    });
    return res.json({ success: true, timerState: saved });
});
// =============================================================================
// GENERADOR IA PARA PIZARRA (ROMITA BOARD ARCHITECT)
// =============================================================================
router.post('/:id/ai-generate', auth_1.requireAuth, async (req, res) => {
    try {
        const { prompt, mode } = req.body || {};
        const cleanPrompt = String(prompt || '').trim();
        const boardMode = mode === 'flowchart' || mode === 'brainstorm' || mode === 'journey' ? mode : 'mindmap';
        if (!cleanPrompt) {
            return res.status(400).json({ error: 'Describe qué quieres generar en la pizarra' });
        }
        const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
        if (apiKey) {
            try {
                const { GoogleGenAI } = await Promise.resolve().then(() => __importStar(require('@google/genai')));
                const ai = new GoogleGenAI({ apiKey });
                const sysPrompt = `Eres un arquitecto de tableros Miro para una agencia creativa.
Devuelve EXCLUSIVAMENTE un JSON válido sin markdown ni texto adicional con este formato:
{
  "title": "Título corto",
  "mode": "${boardMode}",
  "nodes": [
    { "id": "n1", "label": "Texto conciso", "group": "Categoría", "color": "yellow|blue|green|pink|purple|orange" }
  ],
  "edges": [
    { "from": "n1", "to": "n2", "label": "opcional" }
  ]
}
Genera entre 6 y 10 nodos claros y accionables en español sobre: "${cleanPrompt}".`;
                const response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: sysPrompt,
                });
                const raw = (response.text || '').replace(/```json|```/gi, '').trim();
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length > 0) {
                    return res.json({ success: true, blueprint: parsed, source: 'gemini' });
                }
            }
            catch (aiErr) {
                console.warn('[Whiteboard AI] Gemini fallback:', aiErr.message);
            }
        }
        // Fallback estructurado inteligente si no hay API key o falla la red
        const topic = cleanPrompt.slice(0, 60);
        const fallback = boardMode === 'flowchart'
            ? {
                title: `Flujo: ${topic}`,
                mode: 'flowchart',
                nodes: [
                    { id: 'n1', label: `Inicio: ${topic}`, group: 'Inicio', color: 'purple' },
                    { id: 'n2', label: 'Investigación y Brief', group: 'Proceso', color: 'blue' },
                    { id: 'n3', label: 'Propuesta Creativa', group: 'Proceso', color: 'blue' },
                    { id: 'n4', label: '¿Aprobado por Cliente?', group: 'Decisión', color: 'orange' },
                    { id: 'n5', label: 'Ajustes e Iteración', group: 'Proceso', color: 'pink' },
                    { id: 'n6', label: 'Producción y Lanzamiento', group: 'Fin', color: 'green' },
                ],
                edges: [
                    { from: 'n1', to: 'n2' },
                    { from: 'n2', to: 'n3' },
                    { from: 'n3', to: 'n4' },
                    { from: 'n4', to: 'n5', label: 'Cambios' },
                    { from: 'n5', to: 'n3' },
                    { from: 'n4', to: 'n6', label: 'Sí' },
                ],
            }
            : boardMode === 'journey'
                ? {
                    title: `User Journey: ${topic}`,
                    mode: 'journey',
                    nodes: [
                        { id: 'n1', label: '1. Descubrimiento\nAnuncio / Redes', group: 'Fase 1', color: 'blue' },
                        { id: 'n2', label: '2. Interés\nLanding / Portafolio', group: 'Fase 2', color: 'purple' },
                        { id: 'n3', label: '3. Evaluación\nCotización / Demo', group: 'Fase 3', color: 'yellow' },
                        { id: 'n4', label: '4. Conversión\nFirma y Onboarding', group: 'Fase 4', color: 'green' },
                        { id: 'n5', label: '5. Fidelización\nResultados y Upsell', group: 'Fase 5', color: 'pink' },
                    ],
                    edges: [
                        { from: 'n1', to: 'n2' },
                        { from: 'n2', to: 'n3' },
                        { from: 'n3', to: 'n4' },
                        { from: 'n4', to: 'n5' },
                    ],
                }
                : boardMode === 'brainstorm'
                    ? {
                        title: `Lluvia de Ideas: ${topic}`,
                        mode: 'brainstorm',
                        nodes: [
                            { id: 'n1', label: `Objetivo principal:\n${topic}`, group: 'Core', color: 'yellow' },
                            { id: 'n2', label: 'Público objetivo y dolores clave', group: 'Audiencia', color: 'blue' },
                            { id: 'n3', label: 'Propuesta de valor diferencial', group: 'Valor', color: 'green' },
                            { id: 'n4', label: 'Canales de difusión prioritarios', group: 'Canales', color: 'pink' },
                            { id: 'n5', label: 'Ideas disruptivas / Alto impacto', group: 'Ideas', color: 'purple' },
                            { id: 'n6', label: 'Quick wins (primeros 7 días)', group: 'Acción', color: 'orange' },
                        ],
                        edges: [],
                    }
                    : {
                        title: topic,
                        mode: 'mindmap',
                        nodes: [
                            { id: 'n1', label: topic, group: 'Centro', color: 'purple' },
                            { id: 'n2', label: 'Estrategia', group: 'Rama', color: 'blue' },
                            { id: 'n3', label: 'Diseño & Contenido', group: 'Rama', color: 'pink' },
                            { id: 'n4', label: 'Canales & Pauta', group: 'Rama', color: 'orange' },
                            { id: 'n5', label: 'Métricas & KPIs', group: 'Rama', color: 'green' },
                            { id: 'n6', label: 'Entregables Clave', group: 'Rama', color: 'yellow' },
                        ],
                        edges: [
                            { from: 'n1', to: 'n2' },
                            { from: 'n1', to: 'n3' },
                            { from: 'n1', to: 'n4' },
                            { from: 'n1', to: 'n5' },
                            { from: 'n1', to: 'n6' },
                        ],
                    };
        return res.json({ success: true, blueprint: fallback, source: 'template' });
    }
    catch (error) {
        return res.status(500).json({ error: error.message || 'Error generando tablero con IA' });
    }
});
// =============================================================================
// RUTAS PÚBLICAS DE PIZARRA COMPARTIDA (/api/public/whiteboards/:token)
// =============================================================================
async function resolvePublicBoard(token) {
    const board = await db_1.db.getWhiteboardByShareToken(token);
    if (!board)
        return null;
    const invite = board.invitations?.find((i) => i.token === token);
    if (invite) {
        return { board, role: invite.role };
    }
    if (board.accessType === 'public') {
        return { board, role: (board.publicRole || 'viewer') };
    }
    return null;
}
exports.publicWhiteboardRouter.get('/:token', async (req, res) => {
    const resolved = await resolvePublicBoard(req.params.token);
    if (!resolved) {
        return res.status(404).json({ error: 'Pizarra no encontrada o acceso restringido' });
    }
    return res.json({
        success: true,
        whiteboard: resolved.board,
        role: resolved.role,
    });
});
exports.publicWhiteboardRouter.put('/:token/canvas', async (req, res) => {
    const resolved = await resolvePublicBoard(req.params.token);
    if (!resolved)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    if (resolved.role !== 'editor') {
        return res.status(403).json({ error: 'Esta pizarra es de solo lectura' });
    }
    const { content, thumbnail } = req.body || {};
    const ok = await db_1.db.saveWhiteboardCanvas(resolved.board.id, resolved.board.tenantId, content, thumbnail);
    return res.json({ success: ok, savedAt: new Date().toISOString() });
});
exports.publicWhiteboardRouter.get('/:token/stream', async (req, res) => {
    const resolved = await resolvePublicBoard(req.params.token);
    if (!resolved)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    const clientId = (typeof req.query.clientId === 'string' && req.query.clientId) ||
        `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const guestName = (typeof req.query.name === 'string' && req.query.name) || 'Invitado';
    whiteboardRealtimeService_1.whiteboardRealtimeService.registerSseClient(resolved.board.id, {
        clientId,
        userId: clientId,
        name: guestName,
        role: resolved.role,
    }, res);
});
exports.publicWhiteboardRouter.post('/:token/realtime', async (req, res) => {
    const resolved = await resolvePublicBoard(req.params.token);
    if (!resolved)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    const { clientId, event } = req.body || {};
    if (!clientId || !event)
        return res.status(400).json({ error: 'Datos inválidos' });
    if (resolved.role === 'viewer' && event.type === 'canvas:op') {
        return res.status(403).json({ error: 'Solo lectura' });
    }
    whiteboardRealtimeService_1.whiteboardRealtimeService.handleIncomingEvent(resolved.board.id, clientId, event);
    return res.json({ ok: true });
});
exports.publicWhiteboardRouter.post('/:token/comments', async (req, res) => {
    const resolved = await resolvePublicBoard(req.params.token);
    if (!resolved)
        return res.status(404).json({ error: 'Pizarra no encontrada' });
    const { x, y, text, authorName, authorId } = req.body || {};
    if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'El comentario no puede estar vacío' });
    }
    const comment = await db_1.db.addWhiteboardComment(resolved.board.id, {
        x: Number(x) || 0,
        y: Number(y) || 0,
        text: String(text),
        authorId: authorId || `guest-${Date.now()}`,
        authorName: authorName || 'Invitado',
    });
    whiteboardRealtimeService_1.whiteboardRealtimeService.broadcastToBoard(resolved.board.id, {
        type: 'comments:sync',
        comments: resolved.board.comments || [],
    });
    return res.status(201).json({ success: true, comment, comments: resolved.board.comments || [] });
});
exports.default = router;

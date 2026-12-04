import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import {
  AuthenticatedRequest,
  requireAuth,
} from '../middleware/auth';
import { db } from '../db';
import { googleDriveService } from '../services/googleDriveService';
import { ensureDriveConfigForTenant } from './drive.routes';
import { whiteboardRealtimeService } from '../services/whiteboardRealtimeService';
import {
  WhiteboardAccessType,
  WhiteboardPublicRole,
  WhiteboardVotingSession,
  WhiteboardTimerState,
} from '../../shared/types';

const router = Router();
export const publicWhiteboardRouter = Router();

// Multer storage for whiteboard media uploads
const whiteboardUploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = path.resolve(process.cwd(), 'uploads', 'whiteboards');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    const unique = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    cb(null, `wb-${unique}${ext}`);
  },
});

const upload = multer({
  storage: whiteboardUploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
});

// =============================================================================
// CARPETAS DE PIZARRAS
// =============================================================================

// GET /api/workspace/whiteboards/folders
router.get('/folders', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }
    const folders = await db.getWhiteboardFolders(tenantId);
    return res.json({ success: true, folders });
  } catch (error: any) {
    console.error('Error fetching whiteboard folders:', error);
    return res.status(500).json({ error: error.message || 'Error al listar carpetas' });
  }
});

// POST /api/workspace/whiteboards/folders
router.post('/folders', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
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
    const folder = await db.createWhiteboardFolder(tenantId, { name, color }, userId);
    return res.status(201).json({ success: true, folder });
  } catch (error: any) {
    console.error('Error creating whiteboard folder:', error);
    return res.status(500).json({ error: error.message || 'Error al crear carpeta' });
  }
});

// PUT /api/workspace/whiteboards/folders/:folderId
router.put('/folders/:folderId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }
    const folderId = req.params.folderId as string;
    const { name, color } = req.body;
    const folder = await db.updateWhiteboardFolder(folderId, tenantId, { name, color });
    if (!folder) {
      return res.status(404).json({ error: 'Carpeta no encontrada' });
    }
    return res.json({ success: true, folder });
  } catch (error: any) {
    console.error('Error updating whiteboard folder:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar carpeta' });
  }
});

// DELETE /api/workspace/whiteboards/folders/:folderId
router.delete('/folders/:folderId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }
    const folderId = req.params.folderId as string;
    const ok = await db.deleteWhiteboardFolder(folderId, tenantId);
    return res.json({ success: ok });
  } catch (error: any) {
    console.error('Error deleting whiteboard folder:', error);
    return res.status(500).json({ error: error.message || 'Error al eliminar carpeta' });
  }
});

// =============================================================================
// LISTAR Y GESTIONAR PIZARRAS (CRUD)
// =============================================================================

// GET /api/workspace/whiteboards
router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const userId = req.auth?.user?.id;
    const isAdmin = req.auth?.user?.roleId === 'role-admin';

    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }

    const { folderId, search, tag } = req.query;

    const list = await db.getWhiteboards(
      tenantId,
      {
        folderId: typeof folderId === 'string' ? folderId : undefined,
        search: typeof search === 'string' ? search : undefined,
        tag: typeof tag === 'string' ? tag : undefined,
      },
      userId,
      isAdmin
    );

    return res.json({ success: true, whiteboards: list });
  } catch (error: any) {
    console.error('Error fetching whiteboards:', error);
    return res.status(500).json({ error: error.message || 'Error al obtener pizarras' });
  }
});

// POST /api/workspace/whiteboards
router.post('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const user = req.auth?.user;
    if (!tenantId || !user) {
      return res.status(401).json({ error: 'Usuario o tenant no especificado' });
    }

    const { title, folderId, tags, profilePic, accessType, publicRole, initialInvites } = req.body;

    const board = await db.createWhiteboard(
      tenantId,
      {
        title: title || 'Pizarra Creativa',
        folderId,
        tags,
        profilePic,
        accessType,
        publicRole,
        initialInvites,
      },
      user.id,
      user.name,
      (user as any).avatar || ''
    );

    return res.status(201).json({ success: true, whiteboard: board });
  } catch (error: any) {
    console.error('Error creating whiteboard:', error);
    return res.status(500).json({ error: error.message || 'Error al crear pizarra' });
  }
});

// GET /api/workspace/whiteboards/:id
router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    const board = await db.getWhiteboardById(id, tenantId);
    if (!board) {
      return res.status(404).json({ error: 'Pizarra no encontrada' });
    }
    return res.json({ success: true, whiteboard: board });
  } catch (error: any) {
    console.error('Error getting whiteboard by id:', error);
    return res.status(500).json({ error: error.message || 'Error al obtener pizarra' });
  }
});

// PUT /api/workspace/whiteboards/:id
router.put('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }

    const updated = await db.updateWhiteboard(id, tenantId, req.body);
    if (!updated) {
      return res.status(404).json({ error: 'Pizarra no encontrada' });
    }
    return res.json({ success: true, whiteboard: updated });
  } catch (error: any) {
    console.error('Error updating whiteboard:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar pizarra' });
  }
});

// PUT /api/workspace/whiteboards/:id/canvas (AUTOSAVE & MANUAL SAVE)
router.put('/:id/canvas', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    const { content, thumbnail } = req.body;

    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }

    const ok = await db.saveWhiteboardCanvas(id, tenantId, content, thumbnail);
    if (!ok) {
      return res.status(404).json({ error: 'No se pudo guardar el canvas' });
    }
    return res.json({ success: true, savedAt: new Date().toISOString() });
  } catch (error: any) {
    console.error('Error saving whiteboard canvas:', error);
    return res.status(500).json({ error: error.message || 'Error al guardar canvas' });
  }
});

// DELETE /api/workspace/whiteboards/:id
router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant no especificado' });
    }
    const ok = await db.deleteWhiteboard(id, tenantId);
    return res.json({ success: ok });
  } catch (error: any) {
    console.error('Error deleting whiteboard:', error);
    return res.status(500).json({ error: error.message || 'Error al eliminar pizarra' });
  }
});

// POST /api/workspace/whiteboards/:id/duplicate
router.post('/:id/duplicate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const user = req.auth?.user;
    const id = req.params.id as string;
    if (!tenantId || !user) {
      return res.status(401).json({ error: 'No autorizado' });
    }
    const copy = await db.duplicateWhiteboard(id, tenantId, user.id, user.name);
    if (!copy) {
      return res.status(404).json({ error: 'Pizarra original no encontrada' });
    }
    return res.status(201).json({ success: true, whiteboard: copy });
  } catch (error: any) {
    console.error('Error duplicating whiteboard:', error);
    return res.status(500).json({ error: error.message || 'Error al duplicar pizarra' });
  }
});

// =============================================================================
// COMPARTIR Y ACCESOS
// =============================================================================

// GET /api/workspace/whiteboards/:id/share
router.get('/:id/share', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    const board = await db.getWhiteboardById(id, tenantId);
    if (!board) {
      return res.status(404).json({ error: 'Pizarra no encontrada' });
    }

    // Listar usuarios del tenant para selector
    const users = (await db.getUsersByTenant(tenantId || '')) || [];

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
          avatar: (u as any).avatar || '',
        })),
      },
    });
  } catch (error: any) {
    console.error('Error fetching share info:', error);
    return res.status(500).json({ error: error.message || 'Error al obtener datos para compartir' });
  }
});

// PUT /api/workspace/whiteboards/:id/share
router.put('/:id/share', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tenantId = req.auth?.tenant?.id;
    const id = req.params.id as string;
    const { accessType, publicRole, assignedUsers, invitations } = req.body;

    const board = await db.getWhiteboardById(id, tenantId);
    if (!board) {
      return res.status(404).json({ error: 'Pizarra no encontrada' });
    }

    const updated = await db.updateWhiteboard(id, tenantId || '', {
      accessType: (accessType as WhiteboardAccessType) || board.accessType,
      publicRole: (publicRole as WhiteboardPublicRole) || board.publicRole,
      assignedUsers: assignedUsers || board.assignedUsers,
      invitations: invitations || board.invitations,
    });

    return res.json({ success: true, whiteboard: updated });
  } catch (error: any) {
    console.error('Error updating share configuration:', error);
    return res.status(500).json({ error: error.message || 'Error al actualizar configuración compartida' });
  }
});

// =============================================================================
// SUBIDA DE ARCHIVOS / ASSETS PARA EL LIENZO (IMAGEN, STICKY, MEDIA)
// =============================================================================

// POST /api/workspace/whiteboards/upload-asset
router.post(
  '/upload-asset',
  requireAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No se subió ningún archivo' });
      }

      const relativeUrl = `/uploads/whiteboards/${req.file.filename}`;
      let driveId: string | undefined = undefined;

      // Subida opcional a Google Drive en segundo plano si está disponible
      await ensureDriveConfigForTenant(req.auth?.tenant?.id);
      if (googleDriveService.isReady()) {
        try {
          const rootFolderId = googleDriveService.getRootFolderId();
          const stream = fs.createReadStream(req.file.path);
          const driveUpload = await googleDriveService.uploadStream({
            fileName: req.file.filename,
            mimeType: req.file.mimetype,
            stream,
            parentFolderId: rootFolderId,
          });
          if (driveUpload && driveUpload.id) {
            driveId = driveUpload.id;
          }
        } catch (driveErr) {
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
    } catch (error: any) {
      console.error('Error uploading whiteboard asset:', error);
      return res.status(500).json({ error: error.message || 'Error al subir asset de pizarra' });
    }
  }
);

// =============================================================================
// TIEMPO REAL (SSE FALLBACK + HTTP BROADCAST PARA CPANEL / PROXIES)
// =============================================================================

// GET /api/workspace/whiteboards/:id/stream
router.get('/:id/stream', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const clientId =
    (typeof req.query.clientId === 'string' && req.query.clientId) ||
    `sse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  whiteboardRealtimeService.registerSseClient(
    id,
    {
      clientId,
      userId: user?.id || clientId,
      name: user?.name || 'Usuario',
      avatar: (user as any)?.avatar || '',
      role: 'editor',
    },
    res
  );
});

// POST /api/workspace/whiteboards/:id/realtime
router.post('/:id/realtime', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const { clientId, event } = req.body || {};
  if (!clientId || !event) {
    return res.status(400).json({ error: 'clientId y event son requeridos' });
  }
  whiteboardRealtimeService.handleIncomingEvent(id, clientId, event);
  return res.json({ ok: true });
});

// =============================================================================
// COMENTARIOS CON PINES EN EL LIENZO
// =============================================================================

router.get('/:id/comments', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const board = await db.getWhiteboardById(req.params.id as string, req.auth?.tenant?.id);
  if (!board) return res.status(404).json({ error: 'Pizarra no encontrada' });
  return res.json({ success: true, comments: board.comments || [] });
});

router.post('/:id/comments', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const { x, y, text, targetObjectId, authorColor } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ error: 'El comentario no puede estar vacío' });
  }
  const comment = await db.addWhiteboardComment(id, {
    x: Number(x) || 0,
    y: Number(y) || 0,
    targetObjectId,
    text: String(text),
    authorId: user?.id || 'usr',
    authorName: user?.name || 'Usuario',
    authorAvatar: (user as any)?.avatar || '',
    authorColor,
  });
  if (!comment) return res.status(404).json({ error: 'Pizarra no encontrada' });
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'comments:sync',
    comments: board?.comments || [],
  });
  return res.status(201).json({ success: true, comment, comments: board?.comments || [] });
});

router.post('/:id/comments/:commentId/replies', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const commentId = req.params.commentId as string;
  const user = req.auth?.user;
  const { text, authorColor } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ error: 'La respuesta no puede estar vacía' });
  }
  const comment = await db.replyWhiteboardComment(id, commentId, {
    text: String(text),
    authorId: user?.id || 'usr',
    authorName: user?.name || 'Usuario',
    authorAvatar: (user as any)?.avatar || '',
    authorColor,
  });
  if (!comment) return res.status(404).json({ error: 'Comentario no encontrado' });
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'comments:sync',
    comments: board?.comments || [],
  });
  return res.json({ success: true, comment, comments: board?.comments || [] });
});

router.patch('/:id/comments/:commentId/resolve', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const commentId = req.params.commentId as string;
  const resolved = Boolean(req.body?.resolved);
  const comment = await db.toggleResolveWhiteboardComment(id, commentId, resolved);
  if (!comment) return res.status(404).json({ error: 'Comentario no encontrado' });
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'comments:sync',
    comments: board?.comments || [],
  });
  return res.json({ success: true, comment, comments: board?.comments || [] });
});

router.delete('/:id/comments/:commentId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const commentId = req.params.commentId as string;
  const ok = await db.deleteWhiteboardComment(id, commentId);
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'comments:sync',
    comments: board?.comments || [],
  });
  return res.json({ success: ok, comments: board?.comments || [] });
});

// =============================================================================
// HISTORIAL DE VERSIONES (SNAPSHOTS)
// =============================================================================

router.get('/:id/versions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const board = await db.getWhiteboardById(req.params.id as string, req.auth?.tenant?.id);
  if (!board) return res.status(404).json({ error: 'Pizarra no encontrada' });
  return res.json({ success: true, versions: board.versions || [] });
});

router.post('/:id/versions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const { label, content, thumbnail } = req.body || {};
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  if (!board) return res.status(404).json({ error: 'Pizarra no encontrada' });
  const version = await db.createWhiteboardVersion(id, {
    label: label || `Snapshot ${new Date().toLocaleTimeString()}`,
    content: content || board.content || '{}',
    thumbnail: thumbnail || board.thumbnail,
    createdBy: user?.id || 'usr',
    createdByName: user?.name || 'Usuario',
  });
  return res.status(201).json({ success: true, version, versions: board.versions || [] });
});

router.post('/:id/versions/:versionId/restore', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const versionId = req.params.versionId as string;
  const board = await db.restoreWhiteboardVersion(id, versionId);
  if (!board) return res.status(404).json({ error: 'Versión no encontrada' });
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'canvas:op',
    op: { kind: 'replace', content: board.content },
    ts: Date.now(),
  });
  return res.json({ success: true, whiteboard: board });
});

// =============================================================================
// FACILITACIÓN: DOT VOTING Y TEMPORIZADOR SINCRONIZADO
// =============================================================================

router.put('/:id/voting', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const { active, title, maxVotesPerUser, reset } = req.body || {};
  const board = await db.getWhiteboardById(id, req.auth?.tenant?.id);
  if (!board) return res.status(404).json({ error: 'Pizarra no encontrada' });

  let session: WhiteboardVotingSession | null = null;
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
  } else if (board.votingSession) {
    session = {
      ...board.votingSession,
      active: false,
      endedAt: new Date().toISOString(),
    };
  }

  const saved = await db.updateWhiteboardVoting(id, session);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'voting:sync',
    votingSession: saved,
  });
  return res.json({ success: true, votingSession: saved });
});

router.post('/:id/voting/vote', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const { objectId, delta } = req.body || {};
  if (!objectId) return res.status(400).json({ error: 'objectId requerido' });
  const saved = await db.castWhiteboardVote(
    id,
    String(objectId),
    user?.id || 'usr',
    delta === -1 ? -1 : 1
  );
  if (!saved) return res.status(400).json({ error: 'No hay una votación activa' });
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'voting:sync',
    votingSession: saved,
  });
  return res.json({ success: true, votingSession: saved });
});

router.put('/:id/timer', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id as string;
  const user = req.auth?.user;
  const { durationSec, remainingSec, running } = req.body || {};
  const state: WhiteboardTimerState = {
    durationSec: Math.max(10, Number(durationSec) || 300),
    remainingSec: Math.max(0, Number(remainingSec ?? durationSec) || 0),
    running: Boolean(running),
    startedAt: running ? new Date().toISOString() : null,
    startedBy: user?.name || 'Usuario',
  };
  const saved = await db.updateWhiteboardTimer(id, state);
  whiteboardRealtimeService.broadcastToBoard(id, {
    type: 'timer:sync',
    timerState: saved,
  });
  return res.json({ success: true, timerState: saved });
});

// =============================================================================
// GENERADOR IA PARA PIZARRA (ROMITA BOARD ARCHITECT)
// =============================================================================

router.post('/:id/ai-generate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { prompt, mode } = req.body || {};
    const cleanPrompt = String(prompt || '').trim();
    const boardMode: 'mindmap' | 'flowchart' | 'brainstorm' | 'journey' =
      mode === 'flowchart' || mode === 'brainstorm' || mode === 'journey' ? mode : 'mindmap';

    if (!cleanPrompt) {
      return res.status(400).json({ error: 'Describe qué quieres generar en la pizarra' });
    }

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    if (apiKey) {
      try {
        const { GoogleGenAI } = await import('@google/genai');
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
      } catch (aiErr) {
        console.warn('[Whiteboard AI] Gemini fallback:', (aiErr as Error).message);
      }
    }

    // Fallback estructurado inteligente si no hay API key o falla la red
    const topic = cleanPrompt.slice(0, 60);
    const fallback =
      boardMode === 'flowchart'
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
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Error generando tablero con IA' });
  }
});

// =============================================================================
// RUTAS PÚBLICAS DE PIZARRA COMPARTIDA (/api/public/whiteboards/:token)
// =============================================================================

async function resolvePublicBoard(token: string) {
  const board = await db.getWhiteboardByShareToken(token);
  if (!board) return null;
  const invite = board.invitations?.find((i) => i.token === token);
  if (invite) {
    return { board, role: invite.role as 'editor' | 'viewer' };
  }
  if (board.accessType === 'public') {
    return { board, role: (board.publicRole || 'viewer') as 'editor' | 'viewer' };
  }
  return null;
}

publicWhiteboardRouter.get('/:token', async (req: Request, res: Response) => {
  const resolved = await resolvePublicBoard(req.params.token as string);
  if (!resolved) {
    return res.status(404).json({ error: 'Pizarra no encontrada o acceso restringido' });
  }
  return res.json({
    success: true,
    whiteboard: resolved.board,
    role: resolved.role,
  });
});

publicWhiteboardRouter.put('/:token/canvas', async (req: Request, res: Response) => {
  const resolved = await resolvePublicBoard(req.params.token as string);
  if (!resolved) return res.status(404).json({ error: 'Pizarra no encontrada' });
  if (resolved.role !== 'editor') {
    return res.status(403).json({ error: 'Esta pizarra es de solo lectura' });
  }
  const { content, thumbnail } = req.body || {};
  const ok = await db.saveWhiteboardCanvas(resolved.board.id, resolved.board.tenantId, content, thumbnail);
  return res.json({ success: ok, savedAt: new Date().toISOString() });
});

publicWhiteboardRouter.get('/:token/stream', async (req: Request, res: Response) => {
  const resolved = await resolvePublicBoard(req.params.token as string);
  if (!resolved) return res.status(404).json({ error: 'Pizarra no encontrada' });
  const clientId =
    (typeof req.query.clientId === 'string' && req.query.clientId) ||
    `guest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const guestName = (typeof req.query.name === 'string' && req.query.name) || 'Invitado';

  whiteboardRealtimeService.registerSseClient(
    resolved.board.id,
    {
      clientId,
      userId: clientId,
      name: guestName,
      role: resolved.role,
    },
    res
  );
});

publicWhiteboardRouter.post('/:token/realtime', async (req: Request, res: Response) => {
  const resolved = await resolvePublicBoard(req.params.token as string);
  if (!resolved) return res.status(404).json({ error: 'Pizarra no encontrada' });
  const { clientId, event } = req.body || {};
  if (!clientId || !event) return res.status(400).json({ error: 'Datos inválidos' });
  if (resolved.role === 'viewer' && event.type === 'canvas:op') {
    return res.status(403).json({ error: 'Solo lectura' });
  }
  whiteboardRealtimeService.handleIncomingEvent(resolved.board.id, clientId, event);
  return res.json({ ok: true });
});

publicWhiteboardRouter.post('/:token/comments', async (req: Request, res: Response) => {
  const resolved = await resolvePublicBoard(req.params.token as string);
  if (!resolved) return res.status(404).json({ error: 'Pizarra no encontrada' });
  const { x, y, text, authorName, authorId } = req.body || {};
  if (!text || !String(text).trim()) {
    return res.status(400).json({ error: 'El comentario no puede estar vacío' });
  }
  const comment = await db.addWhiteboardComment(resolved.board.id, {
    x: Number(x) || 0,
    y: Number(y) || 0,
    text: String(text),
    authorId: authorId || `guest-${Date.now()}`,
    authorName: authorName || 'Invitado',
  });
  whiteboardRealtimeService.broadcastToBoard(resolved.board.id, {
    type: 'comments:sync',
    comments: resolved.board.comments || [],
  });
  return res.status(201).json({ success: true, comment, comments: resolved.board.comments || [] });
});

export default router;

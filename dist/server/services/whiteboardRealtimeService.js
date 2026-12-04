"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.whiteboardRealtimeService = void 0;
const url_1 = require("url");
// Resilient import of `ws` so cPanel environments without native WS still boot cleanly via SSE fallback
let WsModule = null;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    WsModule = require('ws');
}
catch {
    console.warn('⚠️ [WhiteboardRealtime] Paquete ws no disponible; operando en modo SSE + HTTP fallback.');
}
const PARTICIPANT_COLORS = [
    '#7c3aed', // violet
    '#2563eb', // blue
    '#059669', // emerald
    '#d97706', // amber
    '#dc2626', // red
    '#db2777', // pink
    '#0891b2', // cyan
    '#4f46e5', // indigo
    '#ea580c', // orange
];
function pickColor(seed) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
        hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    }
    return PARTICIPANT_COLORS[Math.abs(hash) % PARTICIPANT_COLORS.length];
}
class WhiteboardRealtimeService {
    rooms = new Map();
    wss = null;
    attachWebSocketServer(server) {
        if (!WsModule || !WsModule.WebSocketServer)
            return;
        if (this.wss)
            return;
        this.wss = new WsModule.WebSocketServer({
            server,
            path: '/ws/whiteboard',
        });
        this.wss.on('connection', (ws, req) => {
            try {
                const parsed = new url_1.URL(req.url || '/', 'http://localhost');
                const boardId = parsed.searchParams.get('boardId') || '';
                const clientId = parsed.searchParams.get('clientId') ||
                    `cli-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                const userId = parsed.searchParams.get('userId') || clientId;
                const name = (parsed.searchParams.get('name') || 'Invitado').slice(0, 48);
                const avatar = parsed.searchParams.get('avatar') || '';
                const role = parsed.searchParams.get('role') === 'viewer' ? 'viewer' : 'editor';
                if (!boardId) {
                    ws.close(1008, 'boardId requerido');
                    return;
                }
                const participant = {
                    clientId,
                    userId,
                    name,
                    avatar,
                    color: pickColor(userId || clientId),
                    role,
                    cursor: null,
                    viewport: null,
                    selectedIds: [],
                    lastSeen: Date.now(),
                };
                const heartbeat = setInterval(() => {
                    try {
                        if (ws.readyState === 1) {
                            ws.ping();
                        }
                    }
                    catch { }
                }, 25000);
                const client = {
                    participant,
                    transport: 'ws',
                    ws,
                    heartbeat,
                };
                this.addClientToRoom(boardId, client);
                // Send initial room state
                this.sendToClient(client, {
                    type: 'room:init',
                    clientId,
                    transport: 'ws',
                    self: participant,
                    participants: this.getParticipants(boardId),
                });
                ws.on('message', (raw) => {
                    try {
                        const msg = JSON.parse(raw.toString());
                        this.handleIncomingEvent(boardId, clientId, msg);
                    }
                    catch { }
                });
                ws.on('close', () => {
                    this.removeClientFromRoom(boardId, clientId);
                });
                ws.on('error', () => {
                    this.removeClientFromRoom(boardId, clientId);
                });
            }
            catch (err) {
                console.warn('[WhiteboardRealtime] WS connection error:', err.message);
                try {
                    ws.close();
                }
                catch { }
            }
        });
        console.log('⚡ [WhiteboardRealtime] WebSocket activo en /ws/whiteboard (con fallback SSE)');
    }
    registerSseClient(boardId, info, res) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        const participant = {
            clientId: info.clientId,
            userId: info.userId,
            name: (info.name || 'Invitado').slice(0, 48),
            avatar: info.avatar || '',
            color: pickColor(info.userId || info.clientId),
            role: info.role,
            cursor: null,
            viewport: null,
            selectedIds: [],
            lastSeen: Date.now(),
        };
        const heartbeat = setInterval(() => {
            try {
                res.write(': ping\n\n');
            }
            catch { }
        }, 22000);
        const client = {
            participant,
            transport: 'sse',
            sseRes: res,
            heartbeat,
        };
        this.addClientToRoom(boardId, client);
        this.sendToClient(client, {
            type: 'room:init',
            clientId: info.clientId,
            transport: 'sse',
            self: participant,
            participants: this.getParticipants(boardId),
        });
        res.on('close', () => {
            this.removeClientFromRoom(boardId, info.clientId);
        });
    }
    addClientToRoom(boardId, client) {
        let room = this.rooms.get(boardId);
        if (!room) {
            room = new Map();
            this.rooms.set(boardId, room);
        }
        const existing = room.get(client.participant.clientId);
        if (existing?.heartbeat)
            clearInterval(existing.heartbeat);
        room.set(client.participant.clientId, client);
        this.broadcastToBoard(boardId, {
            type: 'presence:join',
            participant: client.participant,
            participants: this.getParticipants(boardId),
        }, client.participant.clientId);
    }
    removeClientFromRoom(boardId, clientId) {
        const room = this.rooms.get(boardId);
        if (!room)
            return;
        const client = room.get(clientId);
        if (!client)
            return;
        if (client.heartbeat)
            clearInterval(client.heartbeat);
        room.delete(clientId);
        if (room.size === 0) {
            this.rooms.delete(boardId);
        }
        else {
            this.broadcastToBoard(boardId, {
                type: 'presence:leave',
                clientId,
                participants: this.getParticipants(boardId),
            });
        }
    }
    getParticipants(boardId) {
        const room = this.rooms.get(boardId);
        if (!room)
            return [];
        return Array.from(room.values()).map((c) => c.participant);
    }
    handleIncomingEvent(boardId, senderClientId, event) {
        if (!event || typeof event.type !== 'string')
            return;
        const room = this.rooms.get(boardId);
        const sender = room?.get(senderClientId);
        if (sender) {
            sender.participant.lastSeen = Date.now();
        }
        switch (event.type) {
            case 'presence:cursor': {
                if (sender && event.cursor && typeof event.cursor.x === 'number' && typeof event.cursor.y === 'number') {
                    sender.participant.cursor = { x: event.cursor.x, y: event.cursor.y };
                }
                this.broadcastToBoard(boardId, {
                    type: 'presence:cursor',
                    clientId: senderClientId,
                    cursor: event.cursor,
                    name: sender?.participant.name || event.name,
                    color: sender?.participant.color || event.color,
                }, senderClientId);
                break;
            }
            case 'presence:selection': {
                if (sender && Array.isArray(event.selectedIds)) {
                    sender.participant.selectedIds = event.selectedIds.slice(0, 50);
                }
                this.broadcastToBoard(boardId, {
                    type: 'presence:selection',
                    clientId: senderClientId,
                    selectedIds: event.selectedIds || [],
                    name: sender?.participant.name,
                    color: sender?.participant.color,
                }, senderClientId);
                break;
            }
            case 'presence:viewport': {
                if (sender && Array.isArray(event.viewport)) {
                    sender.participant.viewport = event.viewport;
                }
                this.broadcastToBoard(boardId, {
                    type: 'presence:viewport',
                    clientId: senderClientId,
                    viewport: event.viewport,
                }, senderClientId);
                break;
            }
            case 'follow:bring_all': {
                this.broadcastToBoard(boardId, {
                    type: 'follow:bring_all',
                    clientId: senderClientId,
                    name: sender?.participant.name || 'Presentador',
                    viewport: event.viewport,
                }, senderClientId);
                break;
            }
            case 'canvas:op': {
                if (sender && sender.participant.role === 'viewer')
                    return;
                this.broadcastToBoard(boardId, {
                    type: 'canvas:op',
                    clientId: senderClientId,
                    op: event.op,
                    ts: Date.now(),
                }, senderClientId);
                break;
            }
            case 'reaction:burst': {
                this.broadcastToBoard(boardId, {
                    type: 'reaction:burst',
                    clientId: senderClientId,
                    emoji: String(event.emoji || '🎉').slice(0, 8),
                    name: sender?.participant.name || 'Colaborador',
                    x: typeof event.x === 'number' ? event.x : 0.5,
                    ts: Date.now(),
                });
                break;
            }
            case 'comments:sync':
            case 'timer:sync':
            case 'voting:sync': {
                this.broadcastToBoard(boardId, {
                    ...event,
                    clientId: senderClientId,
                    ts: Date.now(),
                }, senderClientId);
                break;
            }
            default:
                break;
        }
    }
    broadcastToBoard(boardId, payload, excludeClientId) {
        const room = this.rooms.get(boardId);
        if (!room)
            return;
        for (const [cid, client] of room.entries()) {
            if (excludeClientId && cid === excludeClientId)
                continue;
            this.sendToClient(client, payload);
        }
    }
    sendToClient(client, payload) {
        const serialized = JSON.stringify(payload);
        try {
            if (client.transport === 'ws' && client.ws && client.ws.readyState === 1) {
                client.ws.send(serialized);
            }
            else if (client.transport === 'sse' && client.sseRes && !client.sseRes.writableEnded) {
                client.sseRes.write(`data: ${serialized}\n\n`);
            }
        }
        catch { }
    }
}
exports.whiteboardRealtimeService = new WhiteboardRealtimeService();

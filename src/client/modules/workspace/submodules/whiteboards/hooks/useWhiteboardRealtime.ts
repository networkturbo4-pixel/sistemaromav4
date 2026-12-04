import { useEffect, useRef, useState, useCallback } from 'react';
import { FloatingReaction, LiveParticipant } from '../engine/whiteboardTypes';
import {
  WhiteboardComment,
  WhiteboardTimerState,
  WhiteboardVotingSession,
} from '../../../../../../shared/types';

interface UseWhiteboardRealtimeOptions {
  boardId: string;
  publicToken?: string; // If set, uses /api/public/whiteboards/:token for SSE fallback
  userId: string;
  userName: string;
  userAvatar?: string;
  role: 'editor' | 'viewer';
  authToken?: string | null;
  enabled?: boolean;
  onRemoteCanvasOp?: (op: any, senderClientId: string) => void;
  onBringAll?: (viewport: number[], presenterName: string) => void;
  onCommentsSync?: (comments: WhiteboardComment[]) => void;
  onTimerSync?: (timer: WhiteboardTimerState | null) => void;
  onVotingSync?: (session: WhiteboardVotingSession | null) => void;
}

export function useWhiteboardRealtime(opts: UseWhiteboardRealtimeOptions) {
  const {
    boardId,
    publicToken,
    userId,
    userName,
    userAvatar,
    role,
    authToken,
    enabled = true,
  } = opts;

  const clientIdRef = useRef<string>(
    `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  );
  const wsRef = useRef<WebSocket | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const transportRef = useRef<'ws' | 'sse' | 'offline'>('offline');
  const lastCursorSentRef = useRef<number>(0);

  const callbacksRef = useRef(opts);
  callbacksRef.current = opts;

  const [transport, setTransport] = useState<'ws' | 'sse' | 'offline'>('offline');
  const [participants, setParticipants] = useState<LiveParticipant[]>([]);
  const [selfInfo, setSelfInfo] = useState<LiveParticipant | null>(null);
  const [followingClientId, setFollowingClientId] = useState<string | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const handleServerMessage = useCallback((msg: any) => {
    if (!msg || typeof msg.type !== 'string') return;

    switch (msg.type) {
      case 'room:init':
        setSelfInfo(msg.self || null);
        setParticipants(
          (msg.participants || []).filter(
            (p: LiveParticipant) => p.clientId !== clientIdRef.current
          )
        );
        break;

      case 'presence:join':
      case 'presence:leave':
        setParticipants(
          (msg.participants || []).filter(
            (p: LiveParticipant) => p.clientId !== clientIdRef.current
          )
        );
        if (msg.type === 'presence:leave' && msg.clientId) {
          setFollowingClientId((prev) => (prev === msg.clientId ? null : prev));
        }
        break;

      case 'presence:cursor':
        setParticipants((prev) =>
          prev.map((p) =>
            p.clientId === msg.clientId ? { ...p, cursor: msg.cursor } : p
          )
        );
        break;

      case 'presence:selection':
        setParticipants((prev) =>
          prev.map((p) =>
            p.clientId === msg.clientId
              ? { ...p, selectedIds: msg.selectedIds || [] }
              : p
          )
        );
        break;

      case 'presence:viewport':
        setParticipants((prev) =>
          prev.map((p) =>
            p.clientId === msg.clientId ? { ...p, viewport: msg.viewport } : p
          )
        );
        break;

      case 'follow:bring_all':
        if (Array.isArray(msg.viewport)) {
          callbacksRef.current.onBringAll?.(msg.viewport, msg.name || 'Presentador');
        }
        break;

      case 'canvas:op':
        if (msg.op) {
          callbacksRef.current.onRemoteCanvasOp?.(msg.op, msg.clientId);
        }
        break;

      case 'comments:sync':
        if (Array.isArray(msg.comments)) {
          callbacksRef.current.onCommentsSync?.(msg.comments);
        }
        break;

      case 'timer:sync':
        callbacksRef.current.onTimerSync?.(msg.timerState ?? null);
        break;

      case 'voting:sync':
        callbacksRef.current.onVotingSync?.(msg.votingSession ?? null);
        break;

      case 'reaction:burst': {
        const reaction: FloatingReaction = {
          id: `rx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          emoji: msg.emoji || '🎉',
          name: msg.name || 'Equipo',
          x: typeof msg.x === 'number' ? msg.x : 0.2 + Math.random() * 0.6,
          createdAt: Date.now(),
        };
        setReactions((prev) => [...prev.slice(-14), reaction]);
        setTimeout(() => {
          setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
        }, 2800);
        break;
      }
    }
  }, []);

  // Connect WS first; if WS fails or closes immediately (e.g. cPanel proxy), automatically fall back to SSE + HTTP
  useEffect(() => {
    if (!enabled || !boardId) return;

    let disposed = false;
    const cid = clientIdRef.current;

    const connectSseFallback = () => {
      if (disposed) return;
      try {
        const params = new URLSearchParams({
          clientId: cid,
          name: userName || 'Invitado',
        });
        if (authToken && !publicToken) {
          params.set('token', authToken);
        }
        const sseUrl = publicToken
          ? `/api/public/whiteboards/${encodeURIComponent(publicToken)}/stream?${params.toString()}`
          : `/api/workspace/whiteboards/${encodeURIComponent(boardId)}/stream?${params.toString()}`;

        const es = new EventSource(sseUrl);
        sseRef.current = es;

        es.onopen = () => {
          if (disposed) return;
          transportRef.current = 'sse';
          setTransport('sse');
        };
        es.onmessage = (ev) => {
          try {
            handleServerMessage(JSON.parse(ev.data));
          } catch {}
        };
        es.onerror = () => {
          if (disposed) return;
          transportRef.current = 'offline';
          setTransport('offline');
        };
      } catch {
        transportRef.current = 'offline';
        setTransport('offline');
      }
    };

    // Attempt WebSocket first
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        boardId,
        clientId: cid,
        userId: userId || cid,
        name: userName || 'Invitado',
        avatar: userAvatar || '',
        role,
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/whiteboard?${qs.toString()}`);
      wsRef.current = ws;

      let opened = false;
      const fallbackTimer = setTimeout(() => {
        if (!opened && !disposed) {
          try {
            ws.close();
          } catch {}
          connectSseFallback();
        }
      }, 2800);

      ws.onopen = () => {
        opened = true;
        clearTimeout(fallbackTimer);
        if (disposed) return;
        transportRef.current = 'ws';
        setTransport('ws');
      };

      ws.onmessage = (ev) => {
        try {
          handleServerMessage(JSON.parse(ev.data));
        } catch {}
      };

      ws.onerror = () => {
        clearTimeout(fallbackTimer);
        if (!opened && !disposed) {
          connectSseFallback();
        }
      };

      ws.onclose = () => {
        clearTimeout(fallbackTimer);
        if (!disposed && !opened) {
          connectSseFallback();
        }
      };
    } catch {
      connectSseFallback();
    }

    return () => {
      disposed = true;
      const ws = wsRef.current;
      if (ws) {
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.close();
          } else if (ws.readyState === WebSocket.CONNECTING) {
            ws.onopen = () => {
              try {
                ws.close();
              } catch {}
            };
          }
        } catch {}
      }
      try {
        sseRef.current?.close();
      } catch {}
      wsRef.current = null;
      sseRef.current = null;
      transportRef.current = 'offline';
    };
  }, [enabled, boardId, publicToken, userId, userName, userAvatar, role, authToken, handleServerMessage]);

  const sendEvent = useCallback(
    (event: any) => {
      if (!enabled || !boardId) return;
      if (transportRef.current === 'ws' && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify(event));
          return;
        } catch {}
      }

      if (transportRef.current === 'sse') {
        const url = publicToken
          ? `/api/public/whiteboards/${encodeURIComponent(publicToken)}/realtime`
          : `/api/workspace/whiteboards/${encodeURIComponent(boardId)}/realtime`;
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken && !publicToken) {
          headers.Authorization = `Bearer ${authToken}`;
        }
        fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ clientId: clientIdRef.current, event }),
        }).catch(() => {});
      }
    },
    [enabled, boardId, publicToken, authToken]
  );

  const sendCursor = useCallback(
    (x: number, y: number) => {
      const now = Date.now();
      if (now - lastCursorSentRef.current < 45) return; // ~22fps throttle
      lastCursorSentRef.current = now;
      sendEvent({ type: 'presence:cursor', cursor: { x, y } });
    },
    [sendEvent]
  );

  const sendSelection = useCallback(
    (selectedIds: string[]) => {
      sendEvent({ type: 'presence:selection', selectedIds });
    },
    [sendEvent]
  );

  const sendViewport = useCallback(
    (viewport: number[]) => {
      sendEvent({ type: 'presence:viewport', viewport });
    },
    [sendEvent]
  );

  const sendBringAll = useCallback(
    (viewport: number[]) => {
      sendEvent({ type: 'follow:bring_all', viewport });
    },
    [sendEvent]
  );

  const sendCanvasOp = useCallback(
    (op: any) => {
      if (role === 'viewer') return;
      sendEvent({ type: 'canvas:op', op });
    },
    [role, sendEvent]
  );

  const sendReaction = useCallback(
    (emoji: string) => {
      sendEvent({
        type: 'reaction:burst',
        emoji,
        x: 0.25 + Math.random() * 0.5,
      });
    },
    [sendEvent]
  );

  return {
    clientId: clientIdRef.current,
    transport,
    selfInfo,
    participants,
    reactions,
    followingClientId,
    setFollowingClientId,
    sendCursor,
    sendSelection,
    sendViewport,
    sendBringAll,
    sendCanvasOp,
    sendReaction,
  };
}

import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, ArrowRight, Loader2 } from 'lucide-react';
import { Whiteboard } from '../../shared/types';
import { WhiteboardEditorView } from '../modules/workspace/submodules/whiteboards/WhiteboardEditorView';

interface PublicWhiteboardViewProps {
  token: string;
}

export const PublicWhiteboardView: React.FC<PublicWhiteboardViewProps> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [board, setBoard] = useState<Whiteboard | null>(null);
  const [role, setRole] = useState<'editor' | 'viewer'>('viewer');
  const [guestName, setGuestName] = useState<string>(() => {
    try {
      return localStorage.getItem('roma_wb_guest_name') || '';
    } catch {
      return '';
    }
  });
  const [nameInput, setNameInput] = useState(guestName);
  const [entered, setEntered] = useState<boolean>(Boolean(guestName));

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/public/whiteboards/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok || !data?.whiteboard) {
          throw new Error(data?.error || 'Pizarra no disponible o acceso restringido');
        }
        if (active) {
          setBoard(data.whiteboard);
          setRole(data.role === 'editor' ? 'editor' : 'viewer');
        }
      } catch (err: any) {
        if (active) setError(err.message || 'No se pudo cargar la pizarra');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleEnter = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim() || 'Invitado';
    setGuestName(clean);
    try {
      localStorage.setItem('roma_wb_guest_name', clean);
    } catch {}
    setEntered(true);
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-slate-950 text-white flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
        <p className="text-sm font-bold text-slate-300">Cargando pizarra colaborativa...</p>
      </div>
    );
  }

  if (error || !board) {
    return (
      <div className="min-h-dvh bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6 text-rose-400" />
        </div>
        <h1 className="text-lg font-extrabold mb-1">Acceso no disponible</h1>
        <p className="text-xs text-slate-400 max-w-sm">
          {error || 'Esta pizarra es privada o el enlace de invitación ha caducado.'}
        </p>
      </div>
    );
  }

  if (!entered) {
    return (
      <div className="min-h-dvh bg-slate-950 text-white flex items-center justify-center p-4">
        <form
          onSubmit={handleEnter}
          className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold">{board.title}</h1>
              <p className="text-xs text-slate-400">
                Acceso público ({role === 'editor' ? 'Puedes editar y colaborar' : 'Solo lectura y comentarios'})
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              ¿Cómo quieres aparecer en el cursor en vivo?
            </label>
            <input
              type="text"
              autoFocus
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Ej: María (Cliente)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Entrar a la pizarra</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  return (
    <WhiteboardEditorView
      whiteboardId={board.id}
      publicToken={token}
      guestName={guestName}
      initialBoard={board}
      readOnly={role !== 'editor'}
    />
  );
};

import React from 'react';
import {
  ArrowLeft,
  Plus,
  FolderPlus,
  Hourglass,
  Newspaper,
  MessageSquare,
  Calendar,
  Clock,
  ChevronDown,
  Edit3,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { PermissionGate } from '../../../../context/AppContext';
import {
  WorkspaceMonth,
  WorkspaceProject,
  WorkspaceMonthStatus,
} from '../../../../shared/types';
import {
  calculateCountdown,
  formatMonthDateRange,
  formatCreatedDate,
} from '../../types';

interface SocialMonthsViewProps {
  months: WorkspaceMonth[];
  activeProject?: WorkspaceProject;
  selectedProjectId: string;
  currentTime: number;
  getMonthStats: (m: WorkspaceMonth) => {
    totalPosts: number;
    drafts: number;
    review: number;
    approved: number;
    published: number;
    comments: number;
    progressPercent: number;
  };
  onBackToProjects: () => void;
  onOpenNewMonth: () => void;
  onOpenEditMonth: (m: WorkspaceMonth) => void;
  onDeleteMonth: (m: WorkspaceMonth) => void;
  onUpdateMonthStatus: (monthId: string, status: WorkspaceMonthStatus) => void;
  onSelectMonth: (monthId: string) => void;
}

export const SocialMonthsView: React.FC<SocialMonthsViewProps> = ({
  months,
  activeProject,
  selectedProjectId,
  currentTime,
  getMonthStats,
  onBackToProjects,
  onOpenNewMonth,
  onOpenEditMonth,
  onDeleteMonth,
  onUpdateMonthStatus,
  onSelectMonth,
}) => {
  const projectMonths = months.filter((m) => m.projectId === selectedProjectId);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Cabecera del Proyecto y Acciones */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 rounded-2xl sm:rounded-3xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
              {activeProject?.brandName || activeProject?.name}
            </span>
            {activeProject?.serviceOrderCode && (
              <span className="text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-md">
                {activeProject.serviceOrderCode}
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
            Campañas y Meses de Contenido
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Administra los meses del proyecto y sus 7 carpetas sincronizadas en Google Drive.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={onBackToProjects}
            className="flex-1 sm:flex-initial justify-center px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Volver</span>
            <span className="hidden sm:inline">a Proyectos</span>
          </button>

          <PermissionGate permission="workspace.social.manage">
            <button
              type="button"
              onClick={onOpenNewMonth}
              className="flex-1 sm:flex-initial justify-center px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Nuevo Mes</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Grid de Meses */}
      {projectMonths.length === 0 ? (
        <div className="py-16 text-center bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-lg mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
            <FolderPlus className="w-7 h-7" />
          </div>
          <h3 className="text-base font-black text-slate-900 dark:text-white mb-1">
            No hay meses creados para este proyecto
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto mb-6">
            Crea tu primer mes de campaña para organizar publicaciones y generar automáticamente la estructura de 7 carpetas en Google Drive.
          </p>
          <button
            type="button"
            onClick={onOpenNewMonth}
            className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition inline-flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Crear Primer Mes</span>
          </button>
        </div>
      ) : (
        <div className="roma-grid-cards gap-4 sm:gap-5">
          {projectMonths.map((m) => {
            const stats = getMonthStats(m);
            const nameParts = m.name.split(' ');
            const titleFirst = nameParts[0] || m.name;
            const titleRest = nameParts.slice(1).join(' ') || `${m.year}`;

            return (
              <div
                key={m.id}
                className="roma-card roma-card-cq p-5 flex flex-col justify-between hover:border-indigo-500/35 transition-colors"
              >
                <div>
                  {/* Cabecera del Card: Nombre + Countdown (con wrap seguro) */}
                  <div className="flex items-start justify-between gap-2.5 flex-wrap">
                    <div className="min-w-0">
                      <h3 className="text-[19px] font-bold tracking-tight tenant-text leading-tight">
                        {titleFirst} <span className="font-semibold opacity-85">{titleRest}</span>
                      </h3>
                    </div>

                    {/* Pill de cuenta regresiva con reloj de arena */}
                    <div className="bg-sky-500/10 border border-sky-500/20 rounded-full px-2.5 py-1 flex items-center gap-1.5 text-sky-600 dark:text-sky-400 font-semibold text-[11px] shrink-0 roma-tabular">
                      <Hourglass className="w-3.5 h-3.5 shrink-0" />
                      <span className="tracking-tight font-mono">{calculateCountdown(m.endDate, currentTime)}</span>
                    </div>
                  </div>

                  {/* Fila 1: Estadísticas (Publicaciones & Comentarios) */}
                  <div className="roma-kpi-pair mt-4">
                    {/* Publicaciones */}
                    <div className="rounded-xl border tenant-border bg-slate-500/[0.03] p-2.5 sm:p-3 flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-blue-500/12 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 flex items-center justify-center shrink-0">
                        <Newspaper className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg font-bold roma-tabular tenant-text leading-none">
                          {stats.totalPosts}
                        </div>
                        <div className="text-[9.5px] font-semibold tenant-muted uppercase tracking-wider mt-1 truncate">
                          Publicaciones
                        </div>
                      </div>
                    </div>

                    {/* Comentarios */}
                    <div className="rounded-xl border tenant-border bg-slate-500/[0.03] p-2.5 sm:p-3 flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-purple-500/12 text-purple-600 dark:text-purple-400 ring-1 ring-purple-500/20 flex items-center justify-center shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg font-bold roma-tabular tenant-text leading-none">
                          {stats.comments}
                        </div>
                        <div className="text-[9.5px] font-semibold tenant-muted uppercase tracking-wider mt-1 truncate">
                          Comentarios
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Fila 2: Progreso General */}
                  <div className="mt-3.5 rounded-xl border tenant-border bg-slate-500/[0.025] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-wider tenant-muted uppercase">
                        Progreso general
                      </span>
                      <span className="text-[11px] font-bold roma-tabular text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                        {stats.progressPercent}%
                      </span>
                    </div>

                    {/* Barra */}
                    <div className="w-full h-1.5 bg-slate-500/15 rounded-full my-2.5 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{ width: `${stats.progressPercent}%` }}
                      />
                    </div>

                    {/* 4 estados adaptativos con @container (2x2 en angosto, 4 cols >= 300px) */}
                    <div className="roma-status-quad">
                      <div className="border tenant-border rounded-lg px-1 py-1.5 text-center tenant-surface min-w-0">
                        <div className="text-xs font-bold roma-tabular tenant-text leading-tight">{stats.drafts}</div>
                        <div className="text-[8.5px] font-semibold tenant-muted uppercase tracking-tight mt-0.5 truncate" title="Borrador">Borrador</div>
                      </div>
                      <div className="border tenant-border rounded-lg px-1 py-1.5 text-center tenant-surface min-w-0">
                        <div className="text-xs font-bold roma-tabular text-amber-500 leading-tight">{stats.review}</div>
                        <div className="text-[8.5px] font-semibold tenant-muted uppercase tracking-tight mt-0.5 truncate" title="Revisión">Revisión</div>
                      </div>
                      <div className="border tenant-border rounded-lg px-1 py-1.5 text-center tenant-surface min-w-0">
                        <div className="text-xs font-bold roma-tabular text-blue-500 leading-tight">{stats.approved}</div>
                        <div className="text-[8.5px] font-semibold tenant-muted uppercase tracking-tight mt-0.5 truncate" title="Aprobado">Aprobado</div>
                      </div>
                      <div className="border tenant-border rounded-lg px-1 py-1.5 text-center tenant-surface min-w-0">
                        <div className="text-xs font-bold roma-tabular text-emerald-500 leading-tight">{stats.published}</div>
                        <div className="text-[8.5px] font-semibold tenant-muted uppercase tracking-tight mt-0.5 truncate" title="Publicado">Publicado</div>
                      </div>
                    </div>
                  </div>

                  {/* Fila 3: Fechas (con wrap seguro para evitar colisión) */}
                  <div className="mt-3.5 flex items-center justify-between flex-wrap gap-x-3 gap-y-1 text-[11px] tenant-muted font-medium px-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="truncate">{formatMonthDateRange(m.startDate, m.endDate)}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 opacity-80 roma-tabular">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>{formatCreatedDate(m.createdAt)}</span>
                    </div>
                  </div>
                </div>

                <div>
                  {/* Divisor */}
                  <div className="my-3.5 border-t border-slate-100 dark:border-slate-800" />

                  {/* Fila 4: Acciones inferiores */}
                  <div className="flex items-center justify-between gap-1.5">
                    {/* Status Dropdown */}
                    <div className="relative">
                      <select
                        value={m.status}
                        onChange={(e) => onUpdateMonthStatus(m.id, e.target.value as WorkspaceMonthStatus)}
                        className={`appearance-none text-[11px] font-black px-2.5 py-1.5 pr-6 rounded-xl cursor-pointer transition border ${
                          m.status === 'completed'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : m.status === 'in_progress'
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : 'bg-amber-100/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        <option value="pending">PENDIENTE</option>
                        <option value="in_progress">EN PROCESO</option>
                        <option value="completed">COMPLETADO</option>
                      </select>
                      <ChevronDown className="w-3 h-3 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-60" />
                    </div>

                    {/* Botones de acción: Editar y Borrar */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenEditMonth(m)}
                        className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                        title="Editar mes"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteMonth(m)}
                        className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                        title="Eliminar mes"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Botón Principal: Entrar al Mes */}
                  <button
                    type="button"
                    onClick={() => onSelectMonth(m.id)}
                    className="w-full mt-3.5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                  >
                    <span>Entrar al Mes</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

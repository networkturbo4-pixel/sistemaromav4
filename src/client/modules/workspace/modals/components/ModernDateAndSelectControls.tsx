import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Edit3,
  Trash2,
  Plus,
} from 'lucide-react';

const MONTH_LABELS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const WEEKDAYS_SHORT = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const WEEKDAYS_NAME = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatReadableDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso;
  return `${WEEKDAYS_NAME[d.getDay()]}, ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function getRelativeBadge(iso: string): { label: string; tone: string } | null {
  const d = parseIsoDate(iso);
  if (!d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return {
      label: 'Hoy',
      tone: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/70',
    };
  }
  if (diffDays === 1) {
    return {
      label: 'Mañana',
      tone: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/70',
    };
  }
  if (diffDays > 1) {
    return {
      label: `En ${diffDays} días`,
      tone: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/80',
    };
  }
  const abs = Math.abs(diffDays);
  return {
    label: abs === 1 ? 'Hace 1 día' : `Hace ${abs} días`,
    tone: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
  };
}

interface ModernDatePickerCardProps {
  value: string;
  onChange: (nextIso: string) => void;
  label?: string;
}

export const ModernDatePickerCard: React.FC<ModernDatePickerCardProps> = ({
  value,
  onChange,
  label = 'Fecha límite de entrega',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedDate = parseIsoDate(value);
  const today = new Date();
  const [viewYear, setViewYear] = useState<number>(selectedDate?.getFullYear() ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(selectedDate?.getMonth() ?? today.getMonth());

  useEffect(() => {
    if (open) {
      const base = parseIsoDate(value) || new Date();
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
    }
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const buildCalendarDays = () => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Monday = 0 ... Sunday = 6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({
        date: new Date(viewYear, viewMonth - 1, daysInPrevMonth - i),
        inCurrentMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: new Date(viewYear, viewMonth, d),
        inCurrentMonth: true,
      });
    }
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({
        date: new Date(viewYear, viewMonth + 1, d),
        inCurrentMonth: false,
      });
    }
    return cells;
  };

  const selectDate = (d: Date) => {
    onChange(toIsoDate(d));
    setOpen(false);
  };

  const applyPreset = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    selectDate(d);
  };

  const todayIso = toIsoDate(today);
  const relBadge = value ? getRelativeBadge(value) : null;

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
        {label}
      </span>

      {value ? (
        <div className="group rounded-xl border border-slate-200/85 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/60 p-2.5 flex items-center justify-between gap-2 transition-colors duration-150 hover:border-slate-300 dark:hover:border-slate-600">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p
                className="text-xs font-semibold text-slate-900 dark:text-white truncate tabular-nums leading-tight"
                title={formatReadableDate(value)}
              >
                {formatReadableDate(value)}
              </p>
              {relBadge && (
                <span
                  className={`inline-block mt-1 px-1.5 py-0.5 rounded-md border text-[10px] font-medium leading-none tabular-nums ${relBadge.tone}`}
                >
                  {relBadge.label}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              title="Editar fecha"
              aria-label="Editar fecha"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-300 dark:hover:border-indigo-700 transition-[transform,color,border-color] duration-150 active:scale-[0.95] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              title="Eliminar fecha"
              aria-label="Eliminar fecha"
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 transition-[transform,color,border-color] duration-150 active:scale-[0.95] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="w-full px-3 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/80 hover:border-indigo-400 dark:hover:border-indigo-600 text-slate-600 dark:text-slate-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
          <span>Asignar fecha de entrega</span>
        </button>
      )}

      {/* Popover de Calendario Moderno */}
      {open && (
        <div className="origin-top left-0 top-full mt-2 absolute w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/80 ring-1 ring-black/5 dark:ring-white/10 rounded-2xl shadow-[0_18px_40px_-12px_rgba(15,23,42,0.22)] p-2.5 z-50 space-y-2 animate-fadeIn">
          {/* Atajos rápidos */}
          <div className="grid grid-cols-3 gap-1">
            {[
              { label: 'Hoy', offset: 0 },
              { label: 'Mañana', offset: 1 },
              { label: '+7 días', offset: 7 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.offset)}
                className="py-1 px-2 rounded-lg bg-slate-100/90 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-[transform,background-color,color] duration-150 active:scale-[0.96] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Navegación Mes / Año */}
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-[transform,background-color] duration-150 active:scale-[0.92] cursor-pointer"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
              {MONTH_LABELS[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-[transform,background-color] duration-150 active:scale-[0.92] cursor-pointer"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Días de la semana */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-[10px] font-medium text-slate-400 py-1 select-none"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Grilla de días */}
          <div className="grid grid-cols-7 gap-0.5">
            {buildCalendarDays().map((cell, idx) => {
              const iso = toIsoDate(cell.date);
              const isSelected = iso === value;
              const isToday = iso === todayIso;
              return (
                <button
                  key={`${iso}-${idx}`}
                  type="button"
                  onClick={() => selectDate(cell.date)}
                  className={`relative h-8 rounded-lg text-[11px] font-medium tabular-nums flex items-center justify-center transition-[transform,background-color,color] duration-150 active:scale-[0.92] cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white font-semibold shadow-xs'
                      : cell.inCurrentMonth
                      ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span>{cell.date.getDate()}</span>
                  {isToday && !isSelected && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-indigo-500" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

interface ModernSelectProps {
  label: string;
  value: string;
  options: string[];
  onChange: (nextVal: string) => void;
  align?: 'left' | 'right';
}

export const ModernSelect: React.FC<ModernSelectProps> = ({
  label,
  value,
  options,
  onChange,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative min-w-0">
      <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
        {label}
      </span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full px-2.5 py-2 rounded-xl border text-[11px] font-medium flex items-center justify-between gap-1.5 transition-[transform,background-color,border-color] duration-150 active:scale-[0.98] cursor-pointer ${
          open
            ? 'bg-white dark:bg-slate-800 border-indigo-500 ring-2 ring-indigo-500/15 text-slate-900 dark:text-white'
            : 'bg-slate-50/80 dark:bg-slate-800/70 border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800'
        }`}
      >
        <span className="truncate">{value}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-indigo-500' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left'
          } top-full mt-1.5 min-w-[148px] w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/80 ring-1 ring-black/5 dark:ring-white/10 rounded-xl shadow-[0_14px_32px_-10px_rgba(15,23,42,0.2)] p-1 z-50 space-y-0.5 animate-fadeIn`}
        >
          {options.map((opt) => {
            const isSelected = opt === value;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-between gap-2 transition-colors duration-150 cursor-pointer ${
                  isSelected
                    ? 'bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{opt}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

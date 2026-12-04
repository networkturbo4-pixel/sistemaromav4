import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  Tenant,
  TenantSummary,
  User,
  Role,
  DEFAULT_CUSTOMIZATION,
  DEFAULT_COMPANY_INFO,
  ToastStyleVariant,
  ToastAudioTheme,
  ConfirmModalStyleVariant,
  TypographyScale,
  UserThemePreference,
  AppNotification,
  NotificationType,
} from '../../shared/types';
import { playNotificationChime, playNotificationSound } from '../utils/notificationSound';
import {
  PermissionKey,
  hasPermission,
  hasAnyPermission,
} from '../../shared/permissions';
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  XCircle,
  X,
  ShieldAlert,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface ToastAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
}

export type ToastPriority = 'normal' | 'urgent' | 'critical';

export interface ToastOptions {
  styleOverride?: ToastStyleVariant;
  priority?: ToastPriority;
  actions?: ToastAction[];
  duration?: number;
  title?: string;
  soundTheme?: ToastAudioTheme;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  styleOverride?: ToastStyleVariant;
  priority?: ToastPriority;
  actions?: ToastAction[];
  duration?: number;
  createdAt: number;
}

interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  styleOverride?: ConfirmModalStyleVariant;
}

interface AppContextValue {
  token: string | null;
  user: User | null;
  role: Role | null;
  tenant: Tenant;
  engineInfo: { engine: string; isPostgresConnected: boolean };
  isLoading: boolean;
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  userThemePreference: UserThemePreference | null;
  setThemeMode: (mode: ThemeMode) => void;
  toggleQuickTheme: () => void;
  saveUserThemePreference: (pref: UserThemePreference | null) => Promise<void>;
  loginWithPin: (pin: string, tenantSlug?: string, mode?: 'personal' | 'cliente') => Promise<void>;
  logout: (reason?: string) => void;
  updateCurrentUser: (updatedUser: Partial<User>) => void;
  refreshSession: (options?: { silent?: boolean }) => Promise<void>;
  switchTenant: (targetTenantId: string) => Promise<void>;
  tenantsList: TenantSummary[];
  loadTenantsList: () => Promise<TenantSummary[]>;
  isSwitchingTenant: boolean;
  updateTenantState: (updatedTenant: Tenant) => void;
  applyLiveCustomizationPreview: (
    customization: Tenant['customization'],
    prefOverride?: UserThemePreference | null
  ) => void;
  can: (permission: PermissionKey) => boolean;
  canAny: (permissions: PermissionKey[]) => boolean;
  toast: (
    message: string,
    type?: 'success' | 'error' | 'info' | 'warning',
    optionsOrStyle?: ToastStyleVariant | ToastOptions
  ) => void;
  showToast: (
    message: string,
    type?: 'success' | 'error' | 'info' | 'warning',
    optionsOrStyle?: ToastStyleVariant | ToastOptions
  ) => void;
  confirmAction: (options: ConfirmDialogOptions) => Promise<boolean>;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
  attendanceCheck: {
    alreadyCheckedInToday: boolean;
    requiresAttendanceCheckIn: boolean;
    isOutsideTolerance: boolean;
    strictTardinessLock: boolean;
    hasAuthenticatorConfigured: boolean;
    expectedEntryTime: string;
    toleranceMinutes: number;
    todayAttendance?: any;
  } | null;
  setAttendanceCheck: React.Dispatch<React.SetStateAction<any | null>>;
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  isPushSupported: boolean;
  isPushSubscribed: boolean;
  pushPermission: NotificationPermission;
  loadNotifications: () => Promise<void>;
  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  enablePushNotifications: () => Promise<boolean>;
  disablePushNotifications: () => Promise<boolean>;
  sendTestPushNotification: () => Promise<void>;
  notifyModuleAction: (payload: {
    module: string;
    title: string;
    message: string;
    type?: NotificationType;
    entityId?: string;
    action?: string;
    link?: string;
    metadata?: Record<string, any>;
  }) => Promise<void>;
}

const FALLBACK_TENANT: Tenant = {
  id: 'tenant-roma-01',
  slug: 'roma-agencia',
  name: 'ROMA Agencia Creativa & Diseño',
  status: 'active',
  customization: DEFAULT_CUSTOMIZATION,
  companyInfo: DEFAULT_COMPANY_INFO,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const FONT_SIZE_MAP: Record<TypographyScale, string> = {
  compact: '14px',
  normal: '15px',
  comfortable: '16px',
  large: '17.5px',
};

const FONT_FAMILY_MAP: Record<string, string> = {
  'Inter': "'Inter', system-ui, -apple-system, sans-serif",
  'Space Grotesk': "'Space Grotesk', system-ui, -apple-system, sans-serif",
  'Montserrat': "'Montserrat', system-ui, -apple-system, sans-serif",
  'Plus Jakarta Sans': "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
  'Outfit': "'Outfit', system-ui, -apple-system, sans-serif",
  'Poppins': "'Poppins', system-ui, -apple-system, sans-serif",
};

interface InteractiveToastCardProps {
  item: ToastItem;
  styleVariant: ToastStyleVariant;
  index: number;
  total: number;
  isStackedMode: boolean;
  isStackExpanded: boolean;
  onDismiss: () => void;
  onToggleExpand: () => void;
}

const InteractiveToastCard: React.FC<InteractiveToastCardProps> = ({
  item,
  styleVariant,
  index,
  total,
  isStackedMode,
  isStackExpanded,
  onDismiss,
  onToggleExpand,
}) => {
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const remainingMsRef = useRef<number>(item.duration ?? 3800);
  const timerStartRef = useRef<number>(Date.now());

  // Pausa el autocierre al pasar el cursor o enfocar un control dentro del toast
  useEffect(() => {
    const duration = item.duration ?? 3800;
    if (duration <= 0 || isPaused) return;

    timerStartRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss();
    }, Math.max(250, remainingMsRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - timerStartRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed);
    };
  }, [isPaused, item.duration, onDismiss]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      setIsDragging(true);
      setIsPaused(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const dx = currentX - touchStartRef.current.x;
    const dy = currentY - touchStartRef.current.y;
    setDragOffset({
      x: Math.max(0, dx),
      y: Math.min(0, dy),
    });
  };

  const handleTouchEnd = () => {
    if (dragOffset.x > 75 || dragOffset.y < -55) {
      onDismiss();
    }
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
    setIsPaused(false);
    touchStartRef.current = null;
  };

  const isIsland = styleVariant === 'dynamic-island' || styleVariant === 'pill';

  // Estilos de Prioridad Urgente / Crítica
  let priorityRing = '';
  if (item.priority === 'critical') {
    priorityRing =
      'ring-2 ring-rose-500 shadow-[0_0_25px_rgba(244,63,94,0.5)] border-rose-500/80 animate-pulse';
  } else if (item.priority === 'urgent') {
    priorityRing = 'ring-2 ring-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.35)]';
  }

  // Estilo de Apilado 3D
  const isStackedHidden = isStackedMode && !isStackExpanded && index > 2;
  const isStackedLayer = isStackedMode && !isStackExpanded && index > 0;

  if (isStackedHidden) return null;

  const stackStyle: React.CSSProperties = isStackedLayer
    ? {
        transform: `scale(${1 - index * 0.05}) translateY(${index * -8}px)`,
        opacity: 1 - index * 0.28,
        zIndex: 40 - index,
        pointerEvents: 'none',
      }
    : {
        transform: isDragging
          ? `translateX(${dragOffset.x}px) translateY(${dragOffset.y}px)`
          : undefined,
        opacity: isDragging ? Math.max(0.2, 1 - dragOffset.x / 200) : 1,
        transition: isDragging ? 'none' : 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        zIndex: 50,
      };

  // VARIANTE ESPECIAL: ISLA DINÁMICA (APPLE DYNAMIC ISLAND SPRING ANIMATION)
  if (isIsland) {
    const hasActions = !!(item.actions && item.actions.length > 0);
    const islandTheme =
      item.type === 'success'
        ? {
            badgeBg:
              'bg-emerald-500/20 text-emerald-400 ring-1 ring-emerald-500/40 shadow-[0_0_12px_rgba(16,185,129,0.35)]',
            waveColor: 'bg-emerald-400',
            glowColor:
              'shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_24px_rgba(16,185,129,0.18)]',
          }
        : item.type === 'error'
        ? {
            badgeBg:
              'bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40 shadow-[0_0_12px_rgba(244,63,94,0.35)]',
            waveColor: 'bg-rose-400',
            glowColor:
              'shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_24px_rgba(244,63,94,0.22)]',
          }
        : item.type === 'warning'
        ? {
            badgeBg:
              'bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/40 shadow-[0_0_12px_rgba(245,158,11,0.35)]',
            waveColor: 'bg-amber-400',
            glowColor:
              'shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_24px_rgba(245,158,11,0.18)]',
          }
        : {
            badgeBg:
              'bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40 shadow-[0_0_12px_rgba(99,102,241,0.35)]',
            waveColor: 'bg-indigo-400',
            glowColor:
              'shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_24px_rgba(99,102,241,0.2)]',
          };

    const islandAnimationClass =
      !isDragging && !isStackedLayer ? 'animate-dynamic-island' : '';

    return (
      <div
        style={stackStyle}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocus={() => setIsPaused(true)}
        onBlur={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`pointer-events-auto select-none relative w-full max-w-md bg-black/95 text-white ring-1 ring-white/15 border border-white/10 backdrop-blur-3xl transition-all duration-300 ${
          hasActions
            ? 'rounded-[24px] p-3.5 sm:p-4'
            : 'rounded-full px-4 py-2.5 sm:px-5 sm:py-3'
        } ${islandTheme.glowColor} ${priorityRing} ${islandAnimationClass}`}
      >
        <div className="flex items-center gap-3">
          {/* Icono de Cápsula Dinámica */}
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${islandTheme.badgeBg}`}
          >
            {item.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : item.type === 'error' ? (
              <XCircle className="w-4 h-4" />
            ) : item.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4" />
            ) : (
              <Info className="w-4 h-4" />
            )}
          </div>

          {/* Contenido Central: Título y Mensaje con reveal suave */}
          <div className="flex-1 min-w-0 animate-dynamic-island-content">
            {item.title ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white tracking-tight leading-tight line-clamp-1">
                    {item.title}
                  </span>
                  {item.priority === 'critical' && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase bg-rose-500 text-white tracking-wider">
                      Crítico
                    </span>
                  )}
                  {item.priority === 'urgent' && (
                    <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold uppercase bg-amber-500 text-white tracking-wider">
                      Urgente
                    </span>
                  )}
                </div>
                <p className="text-[12.5px] text-zinc-300 font-medium leading-tight line-clamp-2 mt-0.5">
                  {item.message}
                </p>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <p className="text-[13px] text-zinc-100 font-medium leading-tight line-clamp-2">
                  {item.message}
                </p>
                {item.priority === 'critical' && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black uppercase bg-rose-500 text-white tracking-wider shrink-0">
                    Crítico
                  </span>
                )}
                {item.priority === 'urgent' && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold uppercase bg-amber-500 text-white tracking-wider shrink-0">
                    Urgente
                  </span>
                )}
              </div>
            )}

            {/* Acciones interactivas integradas */}
            {hasActions && (
              <div className="flex items-center gap-2 mt-2 pt-2 border-t border-white/10 flex-wrap">
                {item.actions!.map((act, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      act.onClick();
                      onDismiss();
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition active:scale-95 cursor-pointer ${
                      act.variant === 'primary'
                        ? 'bg-white text-black hover:bg-zinc-200 shadow-xs'
                        : act.variant === 'danger'
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-xs'
                        : 'bg-white/15 hover:bg-white/25 text-white'
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Indicador Derecho Apple: Ondas de Live Activity + Botón Cerrar */}
          <div className="flex items-center gap-2 shrink-0 animate-dynamic-island-content">
            <div
              className="hidden sm:flex items-center gap-0.5 h-4 px-1"
              title="Actividad en vivo"
            >
              <span
                className={`w-0.5 rounded-full animate-island-wave-1 ${islandTheme.waveColor}`}
              />
              <span
                className={`w-0.5 rounded-full animate-island-wave-2 ${islandTheme.waveColor}`}
              />
              <span
                className={`w-0.5 rounded-full animate-island-wave-3 ${islandTheme.waveColor}`}
              />
            </div>

            {isStackedMode && !isStackExpanded && total > 1 && index === 0 && (
              <button
                type="button"
                onClick={onToggleExpand}
                className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center gap-1 cursor-pointer transition shadow-2xs"
                title="Desplegar todas las alertas agrupadas"
              >
                <Layers className="w-3 h-3" />
                <span>+{total - 1}</span>
                <ChevronDown className="w-2.5 h-2.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              aria-label="Cerrar notificación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const iconBadge =
    item.type === 'success' ? (
      <div className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-500 ring-1 ring-emerald-500/20 flex items-center justify-center shrink-0">
        <CheckCircle2 className="w-4 h-4" />
      </div>
    ) : item.type === 'error' ? (
      <div className="w-7 h-7 rounded-lg bg-rose-500/12 text-rose-500 ring-1 ring-rose-500/20 flex items-center justify-center shrink-0">
        <XCircle className="w-4 h-4" />
      </div>
    ) : item.type === 'warning' ? (
      <div className="w-7 h-7 rounded-lg bg-amber-500/12 text-amber-500 ring-1 ring-amber-500/20 flex items-center justify-center shrink-0">
        <AlertTriangle className="w-4 h-4" />
      </div>
    ) : (
      <div className="w-7 h-7 rounded-lg bg-sky-500/12 text-sky-500 ring-1 ring-sky-500/20 flex items-center justify-center shrink-0">
        <Info className="w-4 h-4" />
      </div>
    );

  const progressColor =
    item.type === 'success'
      ? 'bg-emerald-500/70'
      : item.type === 'error'
      ? 'bg-rose-500/75'
      : item.type === 'warning'
      ? 'bg-amber-500/75'
      : 'bg-sky-500/70';

  let variantClass = '';
  if (styleVariant === 'glass') {
    variantClass =
      'backdrop-blur-2xl bg-slate-950/88 text-white border border-white/12 rounded-2xl p-3.5';
  } else if (styleVariant === 'minimal') {
    variantClass =
      'tenant-surface-elevated tenant-text border tenant-border-strong rounded-2xl p-3.5';
  } else if (styleVariant === 'solid') {
    variantClass =
      item.type === 'error'
        ? 'bg-rose-600 text-white border border-rose-400/25 rounded-2xl p-3.5 font-medium'
        : 'tenant-btn-primary text-white border border-white/15 rounded-2xl p-3.5 font-medium';
  } else {
    variantClass =
      'backdrop-blur-xl bg-slate-950/94 text-white border border-white/12 rounded-2xl p-3.5';
  }

  const showProgress = (item.duration ?? 3800) > 0 && !isStackedLayer;

  return (
    <div
      style={{
        ...stackStyle,
        boxShadow: 'var(--app-shadow-toast)',
        ...({ '--toast-duration': `${item.duration ?? 3800}ms` } as React.CSSProperties),
      }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`group/toast pointer-events-auto select-none transition-all duration-200 relative overflow-hidden animate-fadeIn ${variantClass} ${priorityRing}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">
          {styleVariant === 'solid' ? (
            <div className="w-7 h-7 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
              {item.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : item.type === 'error' ? (
                <XCircle className="w-4 h-4" />
              ) : item.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <Info className="w-4 h-4" />
              )}
            </div>
          ) : (
            iconBadge
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            {item.title && (
              <span className="text-[13px] font-semibold tracking-tight leading-tight line-clamp-1">
                {item.title}
              </span>
            )}
            {item.priority === 'critical' && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-rose-500 text-white tracking-wider">
                Crítico
              </span>
            )}
            {item.priority === 'urgent' && (
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase bg-amber-500 text-white tracking-wider">
                Urgente
              </span>
            )}
            {isStackedMode && !isStackExpanded && total > 1 && index === 0 && (
              <button
                type="button"
                onClick={onToggleExpand}
                className="ml-auto text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-500/15 hover:bg-slate-500/25 flex items-center gap-1 cursor-pointer transition"
                title="Desplegar todas las alertas agrupadas"
              >
                <Layers className="w-3 h-3" />
                <span>+{total - 1}</span>
                <ChevronDown className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <p className="text-[13.5px] leading-snug">{item.message}</p>

          {/* Botones de Acción Rápida (Quick Actions) */}
          {item.actions && item.actions.length > 0 && (
            <div className="flex items-center gap-2 mt-2.5 pt-2 border-t border-current/10 flex-wrap">
              {item.actions.map((act, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    act.onClick();
                    onDismiss();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition active:scale-[0.98] cursor-pointer ${
                    act.variant === 'primary'
                      ? 'tenant-btn-primary'
                      : act.variant === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-slate-500/15 hover:bg-slate-500/25'
                  }`}
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="w-7 h-7 rounded-lg opacity-60 hover:opacity-100 hover:bg-slate-500/15 flex items-center justify-center transition cursor-pointer shrink-0 -mr-1 -mt-0.5 tenant-ring"
          aria-label="Cerrar notificación"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {showProgress && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-current/8 overflow-hidden">
          <div
            className={`h-full w-full roma-toast-progress ${
              styleVariant === 'solid' ? 'bg-white/60' : progressColor
            }`}
          />
        </div>
      )}
    </div>
  );
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('roma_saas_token')
  );
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [attendanceCheck, setAttendanceCheck] = useState<any | null>(null);
  const [tenant, setTenant] = useState<Tenant>(() => {
    try {
      const cached = localStorage.getItem('roma_cached_tenant_branding');
      if (cached) {
        const parsed = JSON.parse(cached) as Tenant;
        if (parsed && parsed.customization && parsed.companyInfo) {
          return parsed;
        }
      }
    } catch {}
    return FALLBACK_TENANT;
  });
  const [engineInfo, setEngineInfo] = useState({
    engine: 'PostgreSQL Ready',
    isPostgresConnected: false,
  });
  // Si no hay token y ya tenemos branding en caché, no bloquear la pantalla inicial con un spinner
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    try {
      const hasToken = Boolean(localStorage.getItem('roma_saas_token'));
      if (hasToken) return true;
      return !localStorage.getItem('roma_cached_tenant_branding');
    } catch {
      return true;
    }
  });

  // Gestión de Tema (Light / Dark / System) siguiendo modern-web-guidance
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('color-scheme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'system';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);

    const storageHandler = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const val = e.newValue;
        setThemeModeState(val === 'light' || val === 'dark' ? val : 'system');
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute('content', val ?? 'light dark');
      }
    };
    window.addEventListener('storage', storageHandler);

    return () => {
      mq.removeEventListener('change', handler);
      window.removeEventListener('storage', storageHandler);
    };
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    root.style.colorScheme = resolvedTheme;

    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute(
        'content',
        themeMode === 'system' ? 'light dark' : resolvedTheme
      );
    }
  }, [resolvedTheme, themeMode]);

  const setThemeMode = useCallback(
    (mode: ThemeMode) => {
      try {
        if (mode === 'system') {
          localStorage.removeItem('color-scheme');
        } else {
          localStorage.setItem('color-scheme', mode);
        }
      } catch {}
      setThemeModeState(mode);
    },
    []
  );

  // Two-state toggle para el navbar según modern-web-guidance
  const toggleQuickTheme = useCallback(() => {
    const currentSys: 'light' | 'dark' = systemPrefersDark ? 'dark' : 'light';
    const target: 'light' | 'dark' = resolvedTheme === 'dark' ? 'light' : 'dark';
    if (target === currentSys) {
      setThemeMode('system');
    } else {
      setThemeMode(target);
    }
  }, [resolvedTheme, systemPrefersDark, setThemeMode]);

  // Estado del Tema Personal por Usuario
  const [userThemePreference, setUserThemePreference] = useState<UserThemePreference | null>(null);

  useEffect(() => {
    if (user?.id) {
      try {
        const saved = localStorage.getItem(`roma_user_theme_${user.id}`);
        if (saved) {
          setUserThemePreference(JSON.parse(saved));
          return;
        }
      } catch {}
      if (user.themePreference) {
        setUserThemePreference(user.themePreference);
        try {
          localStorage.setItem(`roma_user_theme_${user.id}`, JSON.stringify(user.themePreference));
        } catch {}
        return;
      }
    }
    setUserThemePreference(null);
  }, [user?.id, user?.themePreference]);

  // Inyección dinámica de variables CSS, tipografía, favicon y título del Tenant
  const [liveCustomizationPreview, setLiveCustomizationPreview] = useState<Tenant['customization'] | null>(null);

  const applyLiveCustomizationPreview = useCallback(
    (cust: Tenant['customization'], prefOverride?: UserThemePreference | null) => {
      setLiveCustomizationPreview(cust);
      const root = document.documentElement;
      const pref = prefOverride !== undefined ? prefOverride : userThemePreference;

      const ltPrimary = pref?.lightPalette?.primary || cust.lightPalette.primary;
      const ltSecondary = pref?.lightPalette?.secondary || cust.lightPalette.secondary;
      const ltBg = pref?.lightPalette?.background || cust.lightPalette.background;
      const ltSurface = pref?.lightPalette?.surface || cust.lightPalette.surface;
      const ltText = pref?.lightPalette?.textPrimary || cust.lightPalette.textPrimary;
      const ltMuted = pref?.lightPalette?.textMuted || cust.lightPalette.textMuted;

      const dkPrimary = pref?.darkPalette?.primary || cust.darkPalette.primary;
      const dkSecondary = pref?.darkPalette?.secondary || cust.darkPalette.secondary;
      const dkBg = pref?.darkPalette?.background || cust.darkPalette.background;
      const dkSurface = pref?.darkPalette?.surface || cust.darkPalette.surface;
      const dkText = pref?.darkPalette?.textPrimary || cust.darkPalette.textPrimary;
      const dkMuted = pref?.darkPalette?.textMuted || cust.darkPalette.textMuted;

      // Paleta Modo Claro
      root.style.setProperty('--lt-primary', ltPrimary);
      root.style.setProperty('--lt-secondary', ltSecondary);
      root.style.setProperty('--lt-bg', ltBg);
      root.style.setProperty('--lt-surface', ltSurface);
      root.style.setProperty('--lt-text', ltText);
      root.style.setProperty('--lt-muted', ltMuted);

      // Paleta Modo Oscuro
      root.style.setProperty('--dk-primary', dkPrimary);
      root.style.setProperty('--dk-secondary', dkSecondary);
      root.style.setProperty('--dk-bg', dkBg);
      root.style.setProperty('--dk-surface', dkSurface);
      root.style.setProperty('--dk-text', dkText);
      root.style.setProperty('--dk-muted', dkMuted);

      // Determinamos el modo activo real
      const isDark = resolvedTheme === 'dark';
      const activePrimary = isDark ? dkPrimary : ltPrimary;
      const activeSecondary = isDark ? dkSecondary : ltSecondary;
      const activeBg = isDark ? dkBg : ltBg;
      const activeSurface = isDark ? dkSurface : ltSurface;
      const activeText = isDark ? dkText : ltText;
      const activeMuted = isDark ? dkMuted : ltMuted;
      const activeBorder = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.09)';

      // Variables unificadas del sistema activo
      root.style.setProperty('--app-primary', activePrimary);
      root.style.setProperty('--app-secondary', activeSecondary);
      root.style.setProperty('--app-bg', activeBg);
      root.style.setProperty('--app-surface', activeSurface);
      root.style.setProperty('--app-text', activeText);
      root.style.setProperty('--app-muted', activeMuted);
      root.style.setProperty('--app-border', activeBorder);

      // Overrides dinámicos en tiempo real para las clases de Tailwind v4
      if (isDark) {
        root.style.setProperty('--color-slate-950', dkBg);
        root.style.setProperty('--color-slate-900', dkSurface);
        root.style.setProperty('--color-slate-850', dkSurface);
        root.style.setProperty(
          '--color-slate-800',
          `color-mix(in srgb, ${dkSurface} 80%, white 20%)`
        );
        root.style.setProperty('--color-indigo-600', dkPrimary);
        root.style.setProperty('--color-indigo-500', dkPrimary);
        root.style.setProperty('--color-indigo-400', dkPrimary);
      } else {
        root.style.setProperty('--color-slate-50', ltBg);
        root.style.setProperty('--color-slate-950', '#020617');
        root.style.setProperty('--color-slate-900', '#0f172a');
        root.style.setProperty('--color-slate-800', '#1e293b');
        root.style.setProperty('--color-indigo-600', ltPrimary);
        root.style.setProperty('--color-indigo-500', ltPrimary);
        root.style.setProperty('--color-indigo-400', ltPrimary);
      }

      // Tamaño y familia de tipografía global
      const typo = pref?.typographyScale || cust.typographyScale;
      root.style.setProperty(
        '--app-font-size',
        FONT_SIZE_MAP[typo] || '15px'
      );
      const fontKey = pref?.fontFamily || cust.fontFamily || 'Inter';
      root.style.setProperty(
        '--app-font-family',
        FONT_FAMILY_MAP[fontKey] || FONT_FAMILY_MAP['Inter']
      );

      // Favicon dinámico & Manifest PWA por Tenant
      const activeFavicon =
        cust.faviconUrl ||
        cust.logoPwaUrl ||
        cust.logoLightUrl ||
        cust.logoDarkUrl ||
        `/api/public/tenant-icon?tenant=${encodeURIComponent(tenant.slug)}`;

      const fav = document.getElementById('dynamic-favicon') as HTMLLinkElement | null;
      if (fav) fav.href = activeFavicon;

      let appleIcon = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
      if (!appleIcon) {
        appleIcon = document.createElement('link');
        appleIcon.rel = 'apple-touch-icon';
        document.head.appendChild(appleIcon);
      }
      appleIcon.href = activeFavicon;

      const manifest = document.getElementById('dynamic-manifest') as HTMLLinkElement | null;
      if (manifest) {
        manifest.href = `/api/public/manifest.webmanifest?tenant=${encodeURIComponent(tenant.slug)}`;
      }
    },
    [userThemePreference, resolvedTheme, tenant.slug]
  );

  useEffect(() => {
    applyLiveCustomizationPreview(tenant.customization, userThemePreference);
    document.title = `${tenant.companyInfo.commercialName || tenant.name} — Sistema SaaS`;
  }, [tenant, userThemePreference, resolvedTheme, applyLiveCustomizationPreview]);

  // Sistema de Toasts Configurables e Interactivos (Swipe, Pila 3D, Prioridades, Audio)
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isStackExpanded, setIsStackExpanded] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const toast = useCallback(
    (
      message: string,
      type: 'success' | 'error' | 'info' | 'warning' = 'success',
      optionsOrStyle?: ToastStyleVariant | ToastOptions
    ) => {
      const id = `${Date.now()}-${Math.random()}`;
      let styleOverride: ToastStyleVariant | undefined;
      let priority: ToastPriority = 'normal';
      let actions: ToastAction[] | undefined;
      let duration = 3800;
      let title: string | undefined;
      let soundTheme: ToastAudioTheme | undefined;

      if (typeof optionsOrStyle === 'string') {
        styleOverride = optionsOrStyle;
      } else if (optionsOrStyle && typeof optionsOrStyle === 'object') {
        styleOverride = optionsOrStyle.styleOverride;
        priority = optionsOrStyle.priority || 'normal';
        actions = optionsOrStyle.actions;
        title = optionsOrStyle.title;
        soundTheme = optionsOrStyle.soundTheme;
        if (optionsOrStyle.duration !== undefined) {
          duration = optionsOrStyle.duration;
        } else if (priority === 'urgent') {
          duration = 7500;
        } else if (priority === 'critical') {
          duration = 0; // 0 = fijo indefinido hasta descarte manual
        }
      }

      // Reproducción sonora sintética según tema configurado
      const activeAudioTheme = soundTheme || tenant.customization.toastAudioTheme || 'chime';
      playNotificationSound(activeAudioTheme);

      // Anuncio accesible con ariaNotify() o fallback en región aria-live
      const announcement = `${title ? `${title}. ` : ''}${message}${
        actions && actions.length > 0 ? '. Acciones disponibles.' : ''
      }`;
      try {
        if (typeof (document as any).ariaNotify === 'function') {
          (document as any).ariaNotify(announcement);
        } else {
          setLiveAnnouncement(announcement);
        }
      } catch {}

      setToasts((prev) => [
        {
          id,
          message,
          type,
          title,
          styleOverride,
          priority,
          actions,
          duration,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
    },
    [tenant.customization.toastAudioTheme]
  );

  // Sistema de Modal de Confirmación Nativo (<dialog closedby="any"> + fallback pointerdown/pointerup)
  const confirmDialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmResolverRef = useRef<((accepted: boolean) => void) | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmDialogOptions>({
    title: 'Confirmar acción',
    message: '¿Estás seguro de continuar?',
  });

  // Fallback de light-dismiss con pointerdown + pointerup fuera del bounding box para navegadores sin closedBy
  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
        confirmResolverRef.current = null;
      }
    };
    dialog.addEventListener('close', handleClose);

    let handlePointerDown: ((event: PointerEvent) => void) | null = null;
    let handlePointerUp: ((event: PointerEvent) => void) | null = null;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (event: PointerEvent) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };
      handlePointerDown = (event: PointerEvent) => {
        pressedOutside = isOutside(event);
      };
      handlePointerUp = (event: PointerEvent) => {
        if (pressedOutside && isOutside(event)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (handlePointerDown) dialog.removeEventListener('pointerdown', handlePointerDown);
      if (handlePointerUp) dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const confirmAction = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    setConfirmState(options);
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
      const dialog = confirmDialogRef.current;
      if (dialog && !dialog.open) {
        dialog.showModal();
      }
    });
  }, []);

  const handleConfirmDecision = (accepted: boolean) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(accepted);
      confirmResolverRef.current = null;
    }
    confirmDialogRef.current?.close();
  };

  // Helper de llamadas API con Token Multitenant
  const apiFetch = useCallback(
    async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
      const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
      const headers: Record<string, string> = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...((options.headers as Record<string, string>) || {}),
      };
      if (isFormData) {
        delete headers['Content-Type'];
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Error ${res.status} en la solicitud.`);
      }
      return data as T;
    },
    [token]
  );

  const refreshSession = useCallback(
    async (options?: { silent?: boolean }) => {
      const hasCachedBranding = (() => {
        try {
          return Boolean(localStorage.getItem('roma_cached_tenant_branding'));
        } catch {
          return false;
        }
      })();

      if (!options?.silent && (token || !hasCachedBranding)) {
        setIsLoading(true);
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const urlParams = new URLSearchParams(window.location.search);
        const tenantParam = urlParams.get('tenant') || undefined;

        if (!token) {
          const pub = await fetch(
            `/api/public/tenant-branding${tenantParam ? `?tenant=${tenantParam}` : ''}`,
            { signal: controller.signal }
          ).then((r) => r.json());
          if (pub?.tenant) {
            setTenant(pub.tenant);
            try {
              localStorage.setItem('roma_cached_tenant_branding', JSON.stringify(pub.tenant));
            } catch {}
          }
          if (pub?.engineInfo) setEngineInfo(pub.engineInfo);
          setUser(null);
          setRole(null);
          return;
        }

        const data = await apiFetch('/api/auth/me', { signal: controller.signal });
        setUser(data.user);
        setRole(data.role);
        setTenant(data.tenant);
        if (data.tenant) {
          try {
            localStorage.setItem('roma_cached_tenant_branding', JSON.stringify(data.tenant));
          } catch {}
        }
        if (data.attendanceCheck) setAttendanceCheck(data.attendanceCheck);
        if (data.engineInfo) setEngineInfo(data.engineInfo);
      } catch {
        localStorage.removeItem('roma_saas_token');
        setToken(null);
        setUser(null);
        setRole(null);
        setAttendanceCheck(null);
      } finally {
        clearTimeout(timeoutId);
        if (!options?.silent) {
          setIsLoading(false);
        }
      }
    },
    [token, apiFetch]
  );

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const [isSwitchingTenant, setIsSwitchingTenant] = useState<boolean>(false);
  const [tenantsList, setTenantsList] = useState<TenantSummary[]>([]);

  const loadTenantsList = useCallback(async (): Promise<TenantSummary[]> => {
    if (token && user) {
      try {
        const data = await apiFetch<{ tenants: TenantSummary[] }>('/api/auth/my-tenants');
        if (Array.isArray(data.tenants)) {
          setTenantsList(data.tenants);
          return data.tenants;
        }
      } catch {}
    }
    return [];
  }, [apiFetch, token, user]);

  useEffect(() => {
    if (token && user) {
      loadTenantsList();
    }
  }, [token, user, loadTenantsList]);

  const switchTenant = useCallback(
    async (targetTenantId: string) => {
      if (targetTenantId === tenant.id) return;
      setIsSwitchingTenant(true);
      try {
        const data = await apiFetch('/api/auth/switch-tenant', {
          method: 'POST',
          body: JSON.stringify({ targetTenantId }),
        });
        localStorage.setItem('roma_saas_token', data.token);
        setToken(data.token);
        setUser(data.user);
        setRole(data.role);
        setTenant(data.tenant);
        if (data.engineInfo) setEngineInfo(data.engineInfo);
        toast(`Espacio cambiado a "${data.tenant.name}"`);
        loadTenantsList();
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setIsSwitchingTenant(false);
      }
    },
    [tenant.id, apiFetch, toast, loadTenantsList]
  );

  const loginWithPin = async (pin: string, tenantSlug?: string, mode: 'personal' | 'cliente' = 'personal') => {
    const data = await apiFetch('/api/auth/login-pin', {
      method: 'POST',
      body: JSON.stringify({ pin, tenantSlug, mode }),
    });
    localStorage.setItem('roma_saas_token', data.token);
    setToken(data.token);
    setUser(data.user);
    setRole(data.role);
    setTenant(data.tenant);
    if (data.attendanceCheck) setAttendanceCheck(data.attendanceCheck);
    if (data.engineInfo) setEngineInfo(data.engineInfo);
    toast(`¡Bienvenido, ${data.user.name.split(' ')[0]}! Conectado a ${data.tenant.name}`);
    loadTenantsList();
  };

  const logout = useCallback((reason?: string) => {
    try {
      const currentToken = localStorage.getItem('roma_saas_token');
      if (currentToken) {
        fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        }).catch(() => {});
      }
    } catch {}
    localStorage.removeItem('roma_saas_token');
    setToken(null);
    setUser(null);
    setRole(null);
    setAttendanceCheck(null);
    setUserThemePreference(null);
    if (reason) {
      toast(reason, 'warning');
    } else {
      toast('Sesión finalizada correctamente', 'info');
    }
  }, [toast]);

  const updateCurrentUser = useCallback((updatedUser: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...updatedUser } : null));
  }, []);

  // Detección de inactividad de 30 minutos con cierre automático de sesión por seguridad
  useEffect(() => {
    if (!user || !token) return;

    const INACTIVITY_LIMIT_MS = 30 * 60 * 1000; // 30 minutos
    let lastActivityTime = Date.now();

    const recordActivity = () => {
      lastActivityTime = Date.now();
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));

    const checkInterval = setInterval(() => {
      const inactiveDuration = Date.now() - lastActivityTime;
      if (inactiveDuration >= INACTIVITY_LIMIT_MS) {
        logout('Tu sesión se cerró automáticamente por inactividad (30 min) para proteger tu cuenta.');
      }
    }, 30 * 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      clearInterval(checkInterval);
    };
  }, [user, token, logout]);

  const updateTenantState = (updatedTenant: Tenant) => {
    setTenant(updatedTenant);
    setLiveCustomizationPreview(null);
    loadTenantsList();
  };

  const saveUserThemePreference = useCallback(
    async (pref: UserThemePreference | null) => {
      if (!user) return;
      setUserThemePreference(pref);
      try {
        if (pref) {
          localStorage.setItem(`roma_user_theme_${user.id}`, JSON.stringify(pref));
        } else {
          localStorage.removeItem(`roma_user_theme_${user.id}`);
        }
      } catch {}

      applyLiveCustomizationPreview(tenant.customization, pref);

      try {
        await apiFetch('/api/users/me/theme', {
          method: 'PUT',
          body: JSON.stringify({ themePreference: pref }),
        });
        if (pref) {
          toast(`Estilo visual personal guardado para ${user.name.split(' ')[0]}`);
        } else {
          toast('Se restableció el estilo institucional del tenant.');
        }
      } catch (err) {
        toast((err as Error).message, 'error');
      }
    },
    [user, tenant.customization, applyLiveCustomizationPreview, apiFetch, toast]
  );

  const can = useCallback(
    (permission: PermissionKey): boolean => {
      if (
        role?.isSystem ||
        role?.name.toLowerCase().includes('super') ||
        role?.name.toLowerCase().includes('admin')
      ) {
        return true;
      }
      return hasPermission(role?.permissions, permission);
    },
    [role]
  );

  const canAny = useCallback(
    (permissions: PermissionKey[]): boolean => {
      if (
        role?.isSystem ||
        role?.name.toLowerCase().includes('super') ||
        role?.name.toLowerCase().includes('admin')
      ) {
        return true;
      }
      return hasAnyPermission(role?.permissions, permissions);
    },
    [role]
  );

  // ===========================================================================
  // SISTEMA DE NOTIFICACIONES MULTITENANT & PWA PUSH
  // ===========================================================================

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isPushSubscribed, setIsPushSubscribed] = useState<boolean>(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'default';
  });

  const isPushSupported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  // Convertir clave VAPID de base64 a Uint8Array
  const urlBase64ToUint8Array = (base64String: string) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };

  // Cargar estado de suscripción Push al inicio
  useEffect(() => {
    if (!isPushSupported) return;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        setIsPushSubscribed(!!sub);
      })
      .catch(() => {});
  }, [isPushSupported]);

  // Cargar notificaciones desde el backend
  const loadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ notifications: AppNotification[] }>(
        '/api/notifications?limit=50'
      );
      if (res && Array.isArray(res.notifications)) {
        setNotifications(res.notifications);
      }
    } catch (err) {
      console.warn('[Notifications] Error cargando notificaciones:', err);
    }
  }, [token, apiFetch]);

  // Marcar una notificación como leída
  const markNotificationAsRead = useCallback(
    async (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      try {
        await apiFetch(`/api/notifications/${id}/read`, { method: 'PUT' });
      } catch (err) {
        console.warn('[Notifications] Error al marcar leída:', err);
      }
    },
    [apiFetch]
  );

  // Marcar todas las notificaciones como leídas
  const markAllNotificationsAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PUT' });
      toast('Todas las notificaciones marcadas como leídas', 'success');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }, [apiFetch, toast]);

  // Eliminar una notificación
  const deleteNotification = useCallback(
    async (id: string) => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      try {
        await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
      } catch (err) {
        console.warn('[Notifications] Error eliminando notificación:', err);
      }
    },
    [apiFetch]
  );

  // Limpiar todo el historial de notificaciones
  const clearAllNotifications = useCallback(async () => {
    const confirmed = await confirmAction({
      title: '¿Limpiar todas las notificaciones?',
      message: 'Se eliminará el historial de alertas registradas en este espacio.',
      confirmText: 'Sí, limpiar todo',
      danger: true,
    });
    if (!confirmed) return;

    setNotifications([]);
    try {
      await apiFetch('/api/notifications', { method: 'DELETE' });
      toast('Historial de notificaciones limpiado', 'info');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }, [apiFetch, confirmAction, toast]);

  // Activar notificaciones push para el celular / PWA
  const enablePushNotifications = useCallback(async (): Promise<boolean> => {
    if (!isPushSupported) {
      toast(
        'Tu dispositivo o navegador no soporta notificaciones push. En iPhone, añade la web a la Pantalla de Inicio (PWA) primero.',
        'warning'
      );
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      setPushPermission(permission);

      if (permission !== 'granted') {
        toast(
          'Permiso no concedido. Ve a los ajustes del navegador y autoriza las notificaciones.',
          'warning'
        );
        return false;
      }

      const reg = await navigator.serviceWorker.ready;
      const { publicKey } = await apiFetch<{ publicKey: string }>(
        '/api/notifications/vapid-key'
      );
      if (!publicKey) {
        throw new Error('No se pudo obtener la clave VAPID pública del servidor');
      }

      const convertedKey = urlBase64ToUint8Array(publicKey);
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });

      await apiFetch('/api/notifications/push-subscribe', {
        method: 'POST',
        body: JSON.stringify({
          subscription,
          userAgent: navigator.userAgent,
        }),
      });

      setIsPushSubscribed(true);
      toast('🔔 ¡Notificaciones móviles activadas exitosamente en este celular!', 'success');

      // Enviar una prueba inmediata para verificar que suene/vibre en el celular
      setTimeout(() => {
        apiFetch('/api/notifications/test-push', { method: 'POST' }).catch(() => {});
      }, 500);

      return true;
    } catch (err: any) {
      toast('Error al activar notificaciones móviles: ' + err.message, 'error');
      return false;
    }
  }, [isPushSupported, apiFetch, toast]);

  // Desactivar notificaciones push
  const disablePushNotifications = useCallback(async (): Promise<boolean> => {
    if (!isPushSupported) return false;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await sub.unsubscribe();
        await apiFetch('/api/notifications/push-unsubscribe', {
          method: 'POST',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
      }
      setIsPushSubscribed(false);
      toast('Notificaciones push desactivadas en este dispositivo.', 'info');
      return true;
    } catch (err: any) {
      toast('Error al desactivar notificaciones: ' + err.message, 'error');
      return false;
    }
  }, [isPushSupported, apiFetch, toast]);

  // Enviar notificación de prueba al celular
  const sendTestPushNotification = useCallback(async () => {
    try {
      await apiFetch('/api/notifications/test-push', { method: 'POST' });
      toast('🚀 Notificación de prueba enviada a tu celular.', 'success');
    } catch (err: any) {
      toast('Error al enviar prueba: ' + err.message, 'error');
    }
  }, [apiFetch, toast]);

  // Conexión universal para que CUALQUIER módulo nuevo o presente dispare notificaciones
  const notifyModuleAction = useCallback(
    async (payload: {
      module: string;
      title: string;
      message: string;
      type?: NotificationType;
      entityId?: string;
      action?: string;
      link?: string;
      metadata?: Record<string, any>;
    }) => {
      try {
        const res = await apiFetch<{ notification: AppNotification }>(
          '/api/notifications/notify',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        if (res?.notification) {
          setNotifications((prev) => [res.notification, ...prev]);
          playNotificationChime();
        }
      } catch (err) {
        console.warn('[Notifications] Error notificando acción:', err);
      }
    },
    [apiFetch]
  );

  // Escucha en tiempo real (Server-Sent Events) con reconexión automática y polling de respaldo
  useEffect(() => {
    if (!token || !user) return;

    loadNotifications();

    let eventSource: EventSource | null = null;
    try {
      eventSource = new EventSource(
        `/api/notifications/stream?token=${encodeURIComponent(token)}`
      );

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'notification' && data.notification) {
            const newNotif = data.notification as AppNotification;
            setNotifications((prev) => {
              if (prev.some((n) => n.id === newNotif.id)) return prev;
              return [newNotif, ...prev];
            });

            // Reproducir sonido chime
            playNotificationChime();

            // Si fue otra persona o el sistema, mostrar Toast
            if (newNotif.actorUserId !== user.id) {
              toast(`${newNotif.title}: ${newNotif.message}`, newNotif.type);
            }
          }
        } catch (e) {}
      };
      eventSource.onerror = () => {
        // En entornos como cPanel/Passenger, reconexiones o pausas de red son normales.
        // El polling de respaldo a los 30s mantiene la sincronización activa sin romper la app.
      };
    } catch (e) {
      console.warn('[SSE] EventSource no disponible:', e);
    }

    // Polling de respaldo cada 30 segundos
    const pollInterval = setInterval(() => {
      loadNotifications();
    }, 30000);

    return () => {
      if (eventSource) {
        eventSource.close();
      }
      clearInterval(pollInterval);
    };
  }, [token, user?.id, loadNotifications, toast]);

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length;

  // Posición dinámica y responsive del contenedor de Toasts por dispositivo (PC, Tablet, Celular)
  const effectiveCust = liveCustomizationPreview || tenant.customization;

  const desktopToastPos =
    effectiveCust.toastPositions?.desktop ||
    effectiveCust.toastPosition ||
    'top-right';
  const tabletToastPos =
    effectiveCust.toastPositions?.tablet ||
    effectiveCust.toastPosition ||
    'top-center';
  const mobileToastPos =
    effectiveCust.toastPositions?.mobile ||
    'top-center';

  const getResponsiveToastClasses = (
    mobilePos: ToastPosition,
    tabletPos: ToastPosition,
    desktopPos: ToastPosition
  ): string => {
    const getMobile = (p: ToastPosition) => {
      switch (p) {
        case 'top-left':
          return 'top-[calc(4.25rem+env(safe-area-inset-top,0px))] left-3 items-start';
        case 'top-center':
          return 'top-[calc(4.25rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 items-center';
        case 'bottom-left':
          return 'bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] left-3 items-start';
        case 'bottom-center':
          return 'bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 items-center';
        case 'bottom-right':
          return 'bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] right-3 items-end';
        case 'top-right':
        default:
          return 'top-[calc(4.25rem+env(safe-area-inset-top,0px))] right-3 items-end';
      }
    };

    const getTablet = (p: ToastPosition) => {
      switch (p) {
        case 'top-left':
          return 'md:top-5 md:left-5 md:right-auto md:bottom-auto md:translate-x-0 md:items-start';
        case 'top-center':
          return 'md:top-5 md:left-1/2 md:right-auto md:bottom-auto md:-translate-x-1/2 md:items-center';
        case 'bottom-left':
          return 'md:bottom-6 md:left-5 md:top-auto md:right-auto md:translate-x-0 md:items-start';
        case 'bottom-center':
          return 'md:bottom-6 md:left-1/2 md:top-auto md:right-auto md:-translate-x-1/2 md:items-center';
        case 'bottom-right':
          return 'md:bottom-6 md:right-5 md:top-auto md:left-auto md:translate-x-0 md:items-end';
        case 'top-right':
        default:
          return 'md:top-5 md:right-5 md:left-auto md:bottom-auto md:translate-x-0 md:items-end';
      }
    };

    const getDesktop = (p: ToastPosition) => {
      switch (p) {
        case 'top-left':
          return 'lg:top-6 lg:left-6 lg:right-auto lg:bottom-auto lg:translate-x-0 lg:items-start';
        case 'top-center':
          return 'lg:top-6 lg:left-1/2 lg:right-auto lg:bottom-auto lg:-translate-x-1/2 lg:items-center';
        case 'bottom-left':
          return 'lg:bottom-6 lg:left-6 lg:top-auto lg:right-auto lg:translate-x-0 lg:items-start';
        case 'bottom-center':
          return 'lg:bottom-6 lg:left-1/2 lg:top-auto lg:right-auto lg:-translate-x-1/2 lg:items-center';
        case 'bottom-right':
          return 'lg:bottom-6 lg:right-6 lg:top-auto lg:left-auto lg:translate-x-0 lg:items-end';
        case 'top-right':
        default:
          return 'lg:top-6 lg:right-6 lg:left-auto lg:bottom-auto lg:translate-x-0 lg:items-end';
      }
    };

    return `${getMobile(mobilePos)} ${getTablet(tabletPos)} ${getDesktop(desktopPos)}`;
  };

  const toastPosClass = getResponsiveToastClasses(mobileToastPos, tabletToastPos, desktopToastPos);

  const activeModalStyle =
    confirmState.styleOverride || effectiveCust.confirmModalStyle;

  return (
    <AppContext.Provider
      value={{
        token,
        user,
        role,
        tenant,
        engineInfo,
        isLoading,
        themeMode,
        resolvedTheme,
        userThemePreference,
        setThemeMode,
        toggleQuickTheme,
        saveUserThemePreference,
        loginWithPin,
        logout,
        updateCurrentUser,
        refreshSession,
        switchTenant,
        tenantsList,
        loadTenantsList,
        isSwitchingTenant,
        updateTenantState,
        applyLiveCustomizationPreview,
        can,
        canAny,
        toast,
        showToast: toast,
        confirmAction,
        apiFetch,
        attendanceCheck,
        setAttendanceCheck,
        notifications,
        unreadNotificationsCount,
        isPushSupported,
        isPushSubscribed,
        pushPermission,
        loadNotifications,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        deleteNotification,
        clearAllNotifications,
        enablePushNotifications,
        disablePushNotifications,
        sendTestPushNotification,
        notifyModuleAction,
      }}
    >
      {children}

      {/* Región oculta de respaldo aria-live para lectores de pantalla cuando ariaNotify no existe */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* CONTENEDOR GLOBAL DE TOASTS PERSONALIZABLES POR TENANT (SWIPE, PILA 3D, DYNAMIC ISLAND, ACCIONES) */}
      <div
        role="region"
        aria-label="Notificaciones"
        className={`fixed z-[10050] flex flex-col gap-2.5 pointer-events-none w-[min(calc(100dvw-1.5rem),24rem)] sm:w-[min(calc(100dvw-2rem),26rem)] ${toastPosClass} transition-all duration-300`}
      >
        {isStackExpanded && toasts.length > 1 && (
          <div className="pointer-events-auto flex items-center justify-between px-3.5 py-1.5 rounded-full backdrop-blur-xl bg-slate-950/90 text-white text-xs font-semibold border border-white/12 shadow-lg w-full max-w-xs">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span className="roma-tabular">{toasts.length} alertas en pila</span>
            </span>
            <button
              type="button"
              onClick={() => setIsStackExpanded(false)}
              className="text-indigo-300 hover:text-white flex items-center gap-1 cursor-pointer transition"
            >
              <span>Contraer</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {toasts.map((item, index) => {
          const styleVariant = item.styleOverride || effectiveCust.toastStyle;
          const isStackedMode = effectiveCust.toastStacking !== false;

          return (
            <InteractiveToastCard
              key={item.id}
              item={item}
              styleVariant={styleVariant}
              index={index}
              total={toasts.length}
              isStackedMode={isStackedMode}
              isStackExpanded={isStackExpanded}
              onDismiss={() =>
                setToasts((prev) => prev.filter((t) => t.id !== item.id))
              }
              onToggleExpand={() => setIsStackExpanded((prev) => !prev)}
            />
          );
        })}
      </div>

      {/* MODAL DE CONFIRMACIÓN NATIVO (<dialog closedby="any">) — ESTÉTICA DESIGN.md */}
      <dialog
        ref={confirmDialogRef}
        {...({ closedby: 'any' } as any)}
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className={`m-auto p-0 border-0 outline-none bg-transparent w-[min(calc(100dvw-1.5rem),27.5rem)] max-h-[90dvh] ${
          activeModalStyle === 'compact-sheet' ? 'max-w-[380px]' : 'max-w-[440px]'
        }`}
      >
        <div
          className={`overflow-hidden transition-all ${
            activeModalStyle === 'glass-blur'
              ? 'backdrop-blur-2xl bg-slate-950/90 text-white border border-white/12 rounded-2xl shadow-2xl'
              : activeModalStyle === 'split-banner'
              ? 'roma-modal-surface tenant-text rounded-2xl'
              : activeModalStyle === 'compact-sheet'
              ? 'roma-modal-surface tenant-text rounded-2xl'
              : 'roma-modal-surface tenant-text rounded-2xl text-center'
          }`}
        >
          {activeModalStyle === 'split-banner' && (
            <div
              className={`px-6 py-4 flex items-center gap-3 text-white border-b border-white/10 ${
                confirmState.danger ? 'bg-rose-600' : 'tenant-btn-primary'
              }`}
            >
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                {confirmState.danger ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <Sparkles className="w-5 h-5" />
                )}
              </div>
              <h1 id="confirm-dialog-title" className="font-semibold text-[16px] tracking-tight text-left">
                {confirmState.title}
              </h1>
            </div>
          )}

          <div className={activeModalStyle === 'compact-sheet' ? 'p-5' : 'p-6'}>
            {activeModalStyle !== 'split-banner' && (
              <div
                className={`flex items-center gap-3.5 mb-3 ${
                  activeModalStyle === 'modern-center'
                    ? 'flex-col justify-center'
                    : 'flex-row text-left'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ring-1 ${
                    confirmState.danger
                      ? 'bg-rose-500/12 text-rose-500 ring-rose-500/25'
                      : 'bg-indigo-500/12 text-indigo-500 ring-indigo-500/25'
                  }`}
                >
                  {confirmState.danger ? (
                    <ShieldAlert className="w-5 h-5" />
                  ) : (
                    <Sparkles className="w-5 h-5" />
                  )}
                </div>
                <h1
                  id="confirm-dialog-title"
                  className="font-semibold text-[17px] tracking-tight leading-snug"
                >
                  {confirmState.title}
                </h1>
              </div>
            )}

            <p
              id="confirm-dialog-desc"
              className={`text-[13.5px] leading-relaxed ${
                activeModalStyle === 'glass-blur' ? 'text-slate-300' : 'tenant-muted'
              }`}
            >
              {confirmState.message}
            </p>
          </div>

          <div
            className={`px-6 py-3.5 border-t flex items-center gap-2.5 ${
              activeModalStyle === 'glass-blur'
                ? 'border-white/10 bg-white/[0.03]'
                : 'tenant-border bg-slate-500/[0.035]'
            } ${
              activeModalStyle === 'modern-center'
                ? 'justify-center'
                : 'justify-end'
            }`}
          >
            <button
              type="button"
              autoFocus={Boolean(confirmState.danger)}
              onClick={() => handleConfirmDecision(false)}
              className={`h-9 px-4 rounded-xl text-[13px] font-semibold border transition active:scale-[0.98] cursor-pointer tenant-ring ${
                activeModalStyle === 'glass-blur'
                  ? 'border-white/15 text-slate-200 hover:bg-white/10'
                  : 'tenant-border tenant-text hover:bg-slate-500/10'
              }`}
            >
              {confirmState.cancelText || 'Cancelar'}
            </button>
            <button
              type="button"
              autoFocus={!confirmState.danger}
              onClick={() => handleConfirmDecision(true)}
              className={`h-9 px-4 rounded-xl text-[13px] font-semibold text-white transition active:scale-[0.98] cursor-pointer tenant-ring ${
                confirmState.danger
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-xs'
                  : 'tenant-btn-primary'
              }`}
            >
              {confirmState.confirmText || 'Confirmar'}
            </button>
          </div>
        </div>
      </dialog>
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de <AppProvider>');
  return ctx;
}

/**
 * Componente declarativo global para proteger secciones o botones según permisos granulares
 */
export const PermissionGate: React.FC<{
  permission: PermissionKey;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}> = ({ permission, fallback = null, children }) => {
  const { can } = useApp();
  if (!can(permission)) return <>{fallback}</>;
  return <>{children}</>;
};

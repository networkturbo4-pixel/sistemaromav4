import React from 'react';

interface EqualizerBarsProps {
  isPlaying: boolean;
  className?: string;
  barClassName?: string;
}

/**
 * Barras de ecualizador estilo OpenTune usando exclusivamente transform: scaleY
 * para mantenerse en el hilo de composición (GPU) sin causar reflow.
 */
export const EqualizerBars: React.FC<EqualizerBarsProps> = ({
  isPlaying,
  className = 'h-3.5 gap-[2.5px]',
  barClassName = 'bg-white',
}) => {
  return (
    <span
      className={`inline-flex items-end ${className} ${isPlaying ? 'opentune-eq-playing' : ''}`}
      aria-hidden="true"
    >
      <span className={`w-[2.5px] h-full rounded-full opentune-eq-bar opentune-eq-bar-1 ${barClassName}`} />
      <span className={`w-[2.5px] h-full rounded-full opentune-eq-bar opentune-eq-bar-2 ${barClassName}`} />
      <span className={`w-[2.5px] h-full rounded-full opentune-eq-bar opentune-eq-bar-3 ${barClassName}`} />
    </span>
  );
};

interface OpenTuneScrubberProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
  isPlaying?: boolean;
  ariaLabel?: string;
  tone?: 'dark' | 'adaptive';
}

/**
 * Barra de progreso expresiva estilo OpenTune (Material 3):
 * - Track con onda suave cuando está reproduciendo
 * - Thumb táctil tipo cápsula que responde al hover/focus
 * - Input range nativo encima para accesibilidad total con teclado y touch
 */
export const OpenTuneScrubber: React.FC<OpenTuneScrubberProps> = ({
  value,
  max,
  onChange,
  isPlaying = false,
  ariaLabel = 'Progreso de reproducción',
  tone = 'dark',
}) => {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, (value / safeMax) * 100));

  const trackBg =
    tone === 'dark'
      ? 'bg-white/15'
      : 'bg-slate-200/90 dark:bg-white/15';

  const fillBg =
    tone === 'dark'
      ? 'bg-gradient-to-r from-rose-400 via-pink-400 to-white'
      : 'bg-gradient-to-r from-rose-500 to-pink-500 dark:from-rose-400 dark:to-pink-400';

  const thumbBg =
    tone === 'dark'
      ? 'bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]'
      : 'bg-rose-600 dark:bg-white shadow-md';

  return (
    <div className="relative w-full h-5 flex items-center group select-none">
      {/* Track base */}
      <div className={`relative w-full h-1.5 group-hover:h-2 rounded-full overflow-hidden transition-[height] duration-150 ${trackBg}`}>
        {/* Progreso relleno */}
        <div
          className={`relative h-full rounded-full overflow-hidden ${fillBg}`}
          style={{ width: `${pct}%` }}
        >
          {isPlaying && pct > 1 && (
            <div
              className="opentune-wave-active absolute inset-y-0 left-0 w-[calc(100%+24px)] opacity-45"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, transparent 0px, transparent 8px, rgba(255,255,255,0.65) 12px, transparent 16px, transparent 24px)',
              }}
            />
          )}
        </div>
      </div>

      {/* Thumb tipo cápsula vertical Material 3 Expressive */}
      <div
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-3.5 group-hover:w-3 group-hover:h-4 rounded-full transition-[width,height] duration-150 ${thumbBg}`}
        style={{ left: `${pct}%` }}
      />

      {/* Input range nativo accesible */}
      <input
        type="range"
        min={0}
        max={safeMax}
        value={Math.min(value, safeMax)}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

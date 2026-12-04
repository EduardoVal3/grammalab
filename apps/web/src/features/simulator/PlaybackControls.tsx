export type PlaybackSpeed = 0.5 | 1 | 1.5 | 2;

export const SPEED_DELAY_MS: Record<PlaybackSpeed, number> = {
  0.5: 1350,
  1: 820,
  1.5: 500,
  2: 280,
};

interface PlaybackControlsProps {
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  speed: PlaybackSpeed;
  onStepChange: (nextStep: number) => void;
  onTogglePlay: () => void;
  onReset: () => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 1, 1.5, 2];

export default function PlaybackControls({
  stepIndex,
  totalSteps,
  isPlaying,
  speed,
  onStepChange,
  onTogglePlay,
  onReset,
  onSpeedChange,
}: PlaybackControlsProps) {
  const maxStep = Math.max(0, totalSteps - 1);
  const canStepBack = stepIndex > 0;
  const canStepForward = stepIndex < maxStep;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            disabled={!canStepBack && !isPlaying}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Reiniciar simulación"
            title="Reiniciar al paso 0"
          >
            ↺ Reiniciar
          </button>

          <button
            type="button"
            onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
            disabled={!canStepBack}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Paso anterior"
          >
            ← Anterior
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={maxStep === 0}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-45 ${
              isPlaying
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
            aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir paso a paso'}
          >
            {isPlaying ? '⏸ Pausar' : stepIndex >= maxStep && maxStep > 0 ? '▶ Repetir' : '▶ Reproducir'}
          </button>

          <button
            type="button"
            onClick={() => onStepChange(Math.min(maxStep, stepIndex + 1))}
            disabled={!canStepForward}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Paso siguiente"
          >
            Siguiente →
          </button>

          <button
            type="button"
            onClick={() => onStepChange(maxStep)}
            disabled={!canStepForward}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Ir al último paso"
            title="Ir al paso final"
          >
            Final ⇥
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-500">Velocidad:</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs" role="group" aria-label="Velocidad de reproducción">
              {SPEED_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onSpeedChange(option)}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    speed === option
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option}×
                </button>
              ))}
            </div>
          </div>

          <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-700">
            Paso {stepIndex} / {maxStep}
          </span>
        </div>
      </div>

      {maxStep > 0 && (
        <div className="mt-3 flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={maxStep}
            value={stepIndex}
            onChange={(e) => onStepChange(Number(e.target.value))}
            aria-label="Línea de tiempo de pasos de simulación"
            className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
          />
        </div>
      )}
    </div>
  );
}

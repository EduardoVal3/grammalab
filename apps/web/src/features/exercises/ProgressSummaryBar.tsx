import { useState } from 'react';
import {
  EXERCISE_DIFFICULTY_LABELS,
  EXERCISE_MODE_LABELS,
  type ExerciseDifficulty,
  type ExerciseMode,
  type ExerciseProgressResponse,
} from './exerciseService';

interface ProgressSummaryBarProps {
  progress: ExerciseProgressResponse;
  source: 'server' | 'local';
  isAuthenticated: boolean;
  loading: boolean;
  onRequestAuth?: () => void;
}

const MODES: ExerciseMode[] = ['MEMBERSHIP', 'CLASSIFICATION', 'CORRECTION'];
const DIFFICULTIES: ExerciseDifficulty[] = ['BASIC', 'INTERMEDIATE', 'CHALLENGE'];

export default function ProgressSummaryBar({
  progress,
  source,
  isAuthenticated,
  loading,
  onRequestAuth,
}: ProgressSummaryBarProps) {
  const [showHistory, setShowHistory] = useState(false);

  return (
    <section
      aria-label="Tablero de progreso y racha"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-slate-900">Tu progreso</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              isAuthenticated
                ? 'bg-emerald-100 text-emerald-800'
                : source === 'local'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {isAuthenticated
              ? 'Sincronizado en PostgreSQL'
              : source === 'local'
                ? 'Invitado · respaldo local'
                : 'Modo invitado · sesión activa'}
          </span>
          {!isAuthenticated && onRequestAuth && (
            <button
              type="button"
              onClick={onRequestAuth}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Inicia sesión para guardar en tu cuenta
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {loading && (
            <span className="text-xs text-slate-400">Actualizando...</span>
          )}
          {progress.recentAttempts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              {showHistory
                ? 'Ocultar historial'
                : `Ver historial (${progress.recentAttempts.length})`}
            </button>
          )}
        </div>
      </div>

      {/* KPIs principales */}
      <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Precisión
          </span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono text-xl font-bold text-slate-900">
              {progress.accuracy}%
            </span>
            <span className="text-xs text-slate-500">
              ({progress.correctAttempts}/{progress.totalAttempts})
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
            Racha actual
          </span>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="font-mono text-xl font-bold text-indigo-900">
              {progress.currentStreak}
            </span>
            <span className="text-xs text-indigo-700/80">
              Mejor: {progress.bestStreak}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            Ejercicios resueltos
          </span>
          <div className="mt-0.5 font-mono text-xl font-bold text-emerald-900">
            {progress.completedExerciseIds.length}
          </div>
        </div>

        {/* Desglose por modalidad */}
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Por modalidad
          </span>
          <div className="mt-1 space-y-0.5 text-[11px] text-slate-700">
            {MODES.map((mode) => {
              const bucket = progress.byMode[mode];
              return (
                <div key={mode} className="flex items-center justify-between">
                  <span>{EXERCISE_MODE_LABELS[mode]}</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {bucket.correct}/{bucket.total}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desglose por dificultad */}
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Por dificultad
          </span>
          <div className="mt-1 space-y-0.5 text-[11px] text-slate-700">
            {DIFFICULTIES.map((diff) => {
              const bucket = progress.byDifficulty[diff];
              return (
                <div key={diff} className="flex items-center justify-between">
                  <span>{EXERCISE_DIFFICULTY_LABELS[diff]}</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {bucket.correct}/{bucket.total}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Historial colapsable de intentos recientes */}
      {showHistory && progress.recentAttempts.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3.5 py-2">Resultado</th>
                <th className="px-3.5 py-2">Modalidad</th>
                <th className="px-3.5 py-2">Dificultad</th>
                <th className="px-3.5 py-2">Consigna</th>
                <th className="px-3.5 py-2">Pistas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {progress.recentAttempts.slice(0, 10).map((item) => (
                <tr key={item.id} className="bg-white">
                  <td className="whitespace-nowrap px-3.5 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.isCorrect
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {item.isCorrect ? '✓ Acierto' : '✕ Error'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 text-slate-700">
                    {item.mode ? EXERCISE_MODE_LABELS[item.mode] : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 text-slate-700">
                    {item.difficulty
                      ? EXERCISE_DIFFICULTY_LABELS[item.difficulty]
                      : '—'}
                  </td>
                  <td className="max-w-xs truncate px-3.5 py-2 text-slate-600">
                    {item.prompt ?? item.exerciseId}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 font-mono text-slate-500">
                    {item.hintsUsed}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

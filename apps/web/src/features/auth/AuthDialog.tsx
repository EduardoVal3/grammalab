import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { useSession } from '../../context/SessionContext';
import { CloseMarkIcon } from '../../components/ui/PaperIcons';
import { PaperButton } from '../../components/ui/PaperControls';

interface AuthDialogProps {
  open: boolean;
  initialMode: 'login' | 'register';
  onClose: () => void;
  onAuthenticated: (notice: string) => void;
}

export default function AuthDialog({
  open,
  initialMode,
  onClose,
  onAuthenticated,
}: AuthDialogProps) {
  const { login, register } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode, open]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;

    const container = dialogRef.current;
    const focusFirst = () => {
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      (focusables[0] ?? container).focus();
    };
    const frame = window.requestAnimationFrame(focusFirst);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Escribe tu nombre (al menos 2 caracteres).');
        return;
      }
      if (password.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
    } else if (password.length === 0) {
      setError('Ingresa tu contraseña para continuar.');
      return;
    }

    setSubmitting(true);
    try {
      const outcome =
        mode === 'register'
          ? await register({ name: name.trim(), email: trimmedEmail, password })
          : await login({ email: trimmedEmail, password });

      const transferText =
        outcome.migratedAttempts > 0
          ? ` Se integraron ${outcome.migratedAttempts} intento${
              outcome.migratedAttempts === 1 ? '' : 's'
            } de tu sesión de invitado.`
          : '';

      onAuthenticated(
        mode === 'register'
          ? `Cuenta creada para ${outcome.user.name}.${transferText}`
          : `Sesión iniciada como ${outcome.user.name}.${transferText}`,
      );
      setPassword('');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('No pudimos completar el acceso. Intenta nuevamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--ink-charcoal)]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="surface-pulp relative w-full max-w-md rounded-[1px] p-6 outline-none sm:p-7"
      >
        <span aria-hidden="true" className="slot-notch-top" />
        <div className="flex items-start justify-between gap-4 border-b border-[var(--kraft-rule)] pb-4">
          <div>
            <h2
              id="auth-dialog-title"
              className="type-display text-3xl text-[var(--ink-charcoal)]"
            >
              {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta de estudiante'}
            </h2>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              {mode === 'login'
                ? 'Conserva tus gramáticas propias y tu historial de ejercicios.'
                : 'Si ya practicaste como invitado, tu progreso se transferirá automáticamente.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de acceso"
            className="surface-pulp-tab cursor-pointer rounded-[1px] p-1.5 text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
          >
            <CloseMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div
          className="mt-4 grid grid-cols-2 border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] p-1"
          role="tablist"
          aria-label="Tipo de acceso"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`cursor-pointer py-2 text-sm font-semibold transition ${
              mode === 'login'
                ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_3px_rgba(34,24,13,0.18)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
            }`}
          >
            Ingresar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`cursor-pointer py-2 text-sm font-semibold transition ${
              mode === 'register'
                ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_3px_rgba(34,24,13,0.18)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
            }`}
          >
            Registrarse
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-sm font-semibold text-[var(--ink-charcoal)]"
              >
                Nombre completo
              </label>
              <input
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Ana Morales"
                className="mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-sm text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] placeholder:text-[var(--ink-subtle)]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-semibold text-[var(--ink-charcoal)]"
            >
              Correo electrónico
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="estudiante@correo.edu"
              className="mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-sm text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-semibold text-[var(--ink-charcoal)]"
            >
              Contraseña
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : 'Tu contraseña'}
              className="mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-sm text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[1px] border border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] px-3.5 py-2.5 text-sm font-medium text-[var(--crimson-deep)]"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer text-sm font-medium text-[var(--ink-muted)] underline hover:text-[var(--ink-charcoal)]"
            >
              Seguir como invitado
            </button>
            <PaperButton type="submit" variant="primary" withRivet disabled={submitting}>
              {submitting
                ? 'Procesando...'
                : mode === 'login'
                  ? 'Entrar al laboratorio'
                  : 'Crear mi cuenta'}
            </PaperButton>
          </div>
        </form>
      </div>
    </div>
  );
}

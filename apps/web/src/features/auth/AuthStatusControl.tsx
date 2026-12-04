import { useSession } from '../../context/SessionContext';

interface AuthStatusControlProps {
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export default function AuthStatusControl({
  onOpenAuth,
}: AuthStatusControlProps) {
  const { user, isAuthenticated, logout } = useSession();

  if (isAuthenticated && user) {
    return (
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-sm text-indigo-800"
          title={user.email}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="max-w-[130px] truncate font-medium">{user.name}</span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
          title="Volver a modo invitado"
        >
          Salir
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 sm:inline-flex">
        Modo invitado
      </span>

      <button
        type="button"
        onClick={() => onOpenAuth('login')}
        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
      >
        Iniciar sesión
      </button>
    </div>
  );
}

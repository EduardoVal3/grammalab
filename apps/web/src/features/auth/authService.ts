import { ApiError, apiRequest } from '../../api/client';
import type { SessionUser } from '../../context/SessionContext';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  user: SessionUser;
}

export interface AuthActionResult extends AuthResponse {
  mode: 'api' | 'local-stub';
}

// TODO(integracion): eliminar el fallback local cuando Subfase 1.4 (/api/auth/*)
// esté fusionada en desarrollo y disponible en la API.
const DEMO_USERS_STORAGE_KEY = 'grammalab.demoAuthUsers';

interface DemoStoredUser extends SessionUser {
  passwordDigest: string;
}

function isAuthEndpointUnavailable(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 404;
  }
  return true;
}

// simplificacion: resumen determinista local solo para el stub temporal de Subfase 2.4;
// suficiente hasta integrar Subfase 1.4, luego se reemplaza por bcrypt en NestJS.
function demoPasswordDigest(email: string, password: string): string {
  const input = `${email.toLowerCase()}:${password}`;
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return `demo_${hash.toString(16)}`;
}

function readDemoUsers(): DemoStoredUser[] {
  const raw = localStorage.getItem(DEMO_USERS_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as DemoStoredUser[]) : [];
  } catch {
    return [];
  }
}

function writeDemoUsers(users: DemoStoredUser[]): void {
  localStorage.setItem(DEMO_USERS_STORAGE_KEY, JSON.stringify(users));
}

function registerLocalStub(payload: RegisterPayload): AuthActionResult {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const users = readDemoUsers();

  if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new ApiError('Ya existe una cuenta registrada con ese correo.', 409);
  }

  const newUser: DemoStoredUser = {
    id: crypto.randomUUID(),
    name: payload.name.trim(),
    email: normalizedEmail,
    passwordDigest: demoPasswordDigest(normalizedEmail, payload.password),
  };

  writeDemoUsers([...users, newUser]);

  const user: SessionUser = {
    id: newUser.id,
    name: newUser.name,
    email: newUser.email,
  };

  return {
    accessToken: `demo-token.${newUser.id}`,
    user,
    mode: 'local-stub',
  };
}

function loginLocalStub(payload: LoginPayload): AuthActionResult {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const users = readDemoUsers();
  const found = users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (
    !found ||
    found.passwordDigest !== demoPasswordDigest(normalizedEmail, payload.password)
  ) {
    throw new ApiError('Correo o contraseña incorrectos.', 401);
  }

  return {
    accessToken: `demo-token.${found.id}`,
    user: {
      id: found.id,
      name: found.name,
      email: found.email,
    },
    mode: 'local-stub',
  };
}

export async function registerUser(
  payload: RegisterPayload
): Promise<AuthActionResult> {
  try {
    const response = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: payload.name.trim(),
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      }),
    });

    return { ...response, mode: 'api' };
  } catch (error) {
    if (isAuthEndpointUnavailable(error)) {
      return registerLocalStub(payload);
    }
    throw error;
  }
}

export async function loginUser(
  payload: LoginPayload
): Promise<AuthActionResult> {
  try {
    const response = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
      }),
    });

    return { ...response, mode: 'api' };
  } catch (error) {
    if (isAuthEndpointUnavailable(error)) {
      return loginLocalStub(payload);
    }
    throw error;
  }
}

export async function fetchCurrentUser(): Promise<SessionUser> {
  return apiRequest<SessionUser>('/auth/me');
}

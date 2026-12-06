import { apiRequest, getOrCreateSessionKey } from '../../api/client';

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthSuccessResponse {
  user: AuthUserProfile;
  accessToken: string;
  migratedAttempts?: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
}

export function loginRequest(credentials: LoginCredentials): Promise<AuthSuccessResponse> {
  return apiRequest<AuthSuccessResponse>('/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: {
      email: credentials.email.trim(),
      password: credentials.password,
      sessionKey: getOrCreateSessionKey(),
    },
  });
}

export function registerRequest(
  credentials: RegisterCredentials,
): Promise<AuthSuccessResponse> {
  return apiRequest<AuthSuccessResponse>('/auth/register', {
    method: 'POST',
    skipAuth: true,
    body: {
      name: credentials.name.trim(),
      email: credentials.email.trim(),
      password: credentials.password,
      sessionKey: getOrCreateSessionKey(),
    },
  });
}

export function fetchCurrentUser(): Promise<AuthUserProfile> {
  return apiRequest<AuthUserProfile>('/auth/me', {
    method: 'GET',
  });
}

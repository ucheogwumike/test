import apiClient from './client';
import { USE_DUMMY_AUTH } from '../constants';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface VerifyEmailPayload {
  email: string;
  code: string;
}

export interface GoogleSignInPayload {
  idToken: string;
}

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export interface RegisterResponse {
  message: string;
  email: string;
}

// ─── Dummy helpers ────────────────────────────────────────────────────────────
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const DUMMY_AUTH: AuthResponse = {
  token: 'dummy-token-abc123',
  refreshToken: 'dummy-refresh-xyz789',
  user: { id: 'user-1', name: 'Test User', email: 'test@example.com' },
};

// ─── Auth API ─────────────────────────────────────────────────────────────────
export const authApi = {
  login: async (payload: LoginPayload): Promise<{ data: AuthResponse }> => {
    if (USE_DUMMY_AUTH) {
      await delay(900);
      return { data: { ...DUMMY_AUTH, user: { ...DUMMY_AUTH.user, email: payload.email } } };
    }
    return apiClient.post<AuthResponse>('/auth/login', payload);
  },

  register: async (payload: RegisterPayload): Promise<{ data: RegisterResponse }> => {
    if (USE_DUMMY_AUTH) {
      await delay(900);
      return { data: { message: 'Verification code sent', email: payload.email } };
    }
    return apiClient.post<RegisterResponse>('/auth/register', payload);
  },

  verifyEmail: async (payload: VerifyEmailPayload): Promise<{ data: AuthResponse }> => {
    if (USE_DUMMY_AUTH) {
      await delay(800);
      if (payload.code !== '123456') {
        throw { response: { data: { message: 'Invalid code. Use 123456 to test.' } } };
      }
      return { data: { ...DUMMY_AUTH, user: { ...DUMMY_AUTH.user, email: payload.email } } };
    }
    return apiClient.post<AuthResponse>('/auth/verify-email', payload);
  },

  resendCode: async (email: string): Promise<{ data: { message: string } }> => {
    if (USE_DUMMY_AUTH) {
      await delay(600);
      return { data: { message: 'Code resent' } };
    }
    return apiClient.post('/auth/resend-code', { email });
  },

  // ── OAuth ───────────────────────────────────────────────────────────────────
  // Wire up expo-auth-session (or @react-native-google-signin/google-signin)
  // to get the idToken, then pass it here.
  googleSignIn: async (payload: GoogleSignInPayload): Promise<{ data: AuthResponse }> => {
    if (USE_DUMMY_AUTH) {
      await delay(900);
      return { data: { ...DUMMY_AUTH, user: { ...DUMMY_AUTH.user, name: 'Google User', email: 'google@example.com' } } };
    }
    return apiClient.post<AuthResponse>('/auth/google', payload);
  },

  forgotPassword: async (email: string): Promise<{ data: { message: string } }> => {
    if (USE_DUMMY_AUTH) {
      await delay(800);
      return { data: { message: 'Reset link sent' } };
    }
    return apiClient.post('/auth/forgot-password', { email });
  },

  logout: () => apiClient.post('/auth/logout'),

  refreshToken: (refreshToken: string) =>
    apiClient.post<{ token: string }>('/auth/refresh', { refreshToken }),

  getMe: () => apiClient.get<AuthResponse['user']>('/auth/me'),
};

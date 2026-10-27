import apiClient from './client';
import type { ApiEnvelope, LoginData, RegisterData, VerifyData } from '../types/api';

// Kept for a possible future native Sign in with Apple flow (expo-apple-authentication) —
// currently disabled in favor of the browser-bridge flow below, which matches Google's
// pattern and works on Android too. See oauthApi.connectApple (commented out) and
// loginWithApple in authSlice.ts.
// export interface ConnectApplePayload {
//   identity_token: string;
//   nonce?: string;
//   first_name?: string;
//   last_name?: string;
// }

export interface LoginPayload {
  email: string;
  password: string;
  remember_me?: boolean;
}

export interface RegisterPayload {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  role?: 'guest' | 'user' | 'admin';
}

export interface ResetPasswordPayload {
  token: string;
  user_id: string;
  new_password: string;
}

export const oauthApi = {
  getGoogleAuthUrl: () =>
    apiClient.get<ApiEnvelope<{ auth_url: string; state: string }>>(
      '/api/auth/v2/connect/google',
      // { params: { redirect_uri: redirectUri } },
    ),

  // Same broker pattern as Google: returns a URL to open in a browser session.
  // .../apple/authentication is only where Apple itself posts its result to
  // our backend — the backend's own redirect back to the client always lands
  // on .../auth/bridge (same as Google), never on /apple/authentication.
  getAppleAuthUrl: () =>
    apiClient.get<ApiEnvelope<{ auth_url: string; state: string }>>(
      '/api/auth/v2/connect/apple',
    ),

  // connectApple: (payload: ConnectApplePayload) =>
  //   apiClient.post<ApiEnvelope<LoginData>>('/api/auth/v2/connect/apple', payload),
};

console.log(apiClient.defaults.baseURL, apiClient.defaults.headers);

export const authApi = {
  login: (payload: LoginPayload) =>
    apiClient.post<ApiEnvelope<LoginData>>('/api/auth/v2/login', payload),

  register: (payload: RegisterPayload) =>
    apiClient.post<ApiEnvelope<RegisterData>>('/api/auth/v2/register', {
      role: 'user',
      ...payload,
    }),

  verifyCode: (code: string, verificationToken: string) =>
    apiClient.post<ApiEnvelope<VerifyData>>(
      '/api/auth/v2/verify/user/authentication/code',
      { code },
      { headers: { Authorization: `Bearer ${verificationToken}` } },
    ),

  logout: (token: string) =>
    apiClient.post<ApiEnvelope>(
      '/api/auth/v2/logout',
      {},
      { headers: { Authorization: `Bearer ${token}` } },
    ),

  resendVerificationCode: (verificationToken: string) =>
    apiClient.post<ApiEnvelope>(
      '/api/auth/v2/verify/user/authentication/code/resend',
      {},
      { headers: { Authorization: `Bearer ${verificationToken}` } },
    ),

  forgotPassword: (email: string) =>
    apiClient.post<ApiEnvelope>('/api/auth/v2/forgot-password', { email }),

  resetPassword: (payload: ResetPasswordPayload) =>
    apiClient.post<ApiEnvelope>('/api/auth/v2/reset-password', payload),
};

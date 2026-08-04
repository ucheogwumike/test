import axios from 'axios';
import { API_BASE_URL, API_KEY } from '../constants';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 65000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'x-api-key': API_KEY,
  },
});

apiClient.interceptors.request.use(
  (config) => config,
  (error) => Promise.reject(error),
);

// Set once from store setup (see src/store/index.ts) — kept out of this module
// to avoid a client.ts <-> store <-> authSlice <-> api/*.ts import cycle.
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Expired/invalid token — sign the user out instead of letting every screen
    // surface its own generic "could not do X" error for the same root cause.
    if (error.response?.status === 401) onUnauthorized?.();
    return Promise.reject(error);
  },
);

export default apiClient;

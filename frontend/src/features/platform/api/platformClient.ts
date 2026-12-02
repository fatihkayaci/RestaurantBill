import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/lib/apiBase';
import type { AdminMe, SessionResponse } from './types';

// Platform paneli istemcisi. Restoran istemcisinden (lib/axiosInstance) tamamen ayrı: kendi örneği, kendi
// interceptor'ları. Access token yalnızca bu modülün belleğinde durur (localStorage yok); sayfa yenilenince
// httpOnly refresh çereziyle (/api/platform/auth/refresh) geri alınır.

export const PLATFORM_LOGIN_PATH = '/platform/login';

export const platformApi = axios.create({
    baseURL: `${API_BASE_URL}/api/platform`,
    timeout: 15000,
    withCredentials: true,
    headers: { 'Content-Type': 'application/json' },
});

let accessToken: string | null = null;

// Oturum değişimini (refresh ile yenilendi, düştü) dinleyenler: PlatformAuthProvider.
type SessionListener = (admin: AdminMe | null) => void;
const listeners = new Set<SessionListener>();

export function subscribePlatformSession(listener: SessionListener): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function emit(admin: AdminMe | null) {
    listeners.forEach(listener => listener(admin));
}

export function setPlatformSession(session: SessionResponse | null) {
    accessToken = session?.accessToken ?? null;
    emit(session?.admin ?? null);
}

export function hasPlatformToken() {
    return accessToken !== null;
}

// Eşzamanlı 401'lerin hepsi tek refresh'i bekler: refresh token her yenilemede döndürüldüğü (rotation) için
// paralel iki refresh birbirini geçersiz kılardı.
let refreshPromise: Promise<SessionResponse | null> | null = null;

// Sekmeler arası kilit: aynı tarayıcıda iki sekme aynı anda yenilerse ikincisi eski (döndürülmüş) çerezi gönderir ve
// sunucu bunu çalıntı token sayıp oturumu kapatır. Kilit sırayı tek tek yaptırır; sıradaki sekme yeni çerezi gönderir.
const REFRESH_LOCK = 'rb-platform-refresh';

function postRefresh() {
    return axios.post<SessionResponse>(`${API_BASE_URL}/api/platform/auth/refresh`, null, { withCredentials: true, timeout: 15000 });
}

async function lockedRefresh() {
    if (typeof navigator === 'undefined' || !navigator.locks) return postRefresh();
    return navigator.locks.request(REFRESH_LOCK, () => postRefresh());
}

export function refreshPlatformSession(): Promise<SessionResponse | null> {
    if (!refreshPromise) {
        refreshPromise = lockedRefresh()
            .then(response => {
                setPlatformSession(response.data);
                return response.data;
            })
            .catch(() => {
                setPlatformSession(null);
                return null;
            })
            .finally(() => { refreshPromise = null; });
    }
    return refreshPromise;
}

function goToLogin() {
    if (window.location.pathname !== PLATFORM_LOGIN_PATH) {
        const from = `${window.location.pathname}${window.location.search}`;
        window.location.assign(`${PLATFORM_LOGIN_PATH}?returnTo=${encodeURIComponent(from)}`);
    }
}

// Giriş adımlarının 401'i "oturum düştü" değil, "bilgi hatalı / süre doldu" demek: refresh denenmez.
const NO_REFRESH_PATHS = ['/auth/login', '/auth/2fa/', '/auth/refresh', '/auth/logout'];

interface RetryableConfig extends InternalAxiosRequestConfig {
    _retry?: boolean;
}

platformApi.interceptors.request.use(config => {
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
});

platformApi.interceptors.response.use(
    response => response,
    async (error: AxiosError) => {
        const original = error.config as RetryableConfig | undefined;
        const url = original?.url ?? '';
        if (error.response?.status !== 401 || !original || NO_REFRESH_PATHS.some(p => url.startsWith(p))) {
            return Promise.reject(error);
        }
        if (original._retry) {
            setPlatformSession(null);
            goToLogin();
            return Promise.reject(error);
        }
        original._retry = true;

        const session = await refreshPlatformSession();
        if (!session) {
            goToLogin();
            return Promise.reject(error);
        }
        original.headers.Authorization = `Bearer ${session.accessToken}`;
        return platformApi(original);
    },
);

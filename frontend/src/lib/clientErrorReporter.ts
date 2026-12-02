import { isAxiosError, isCancel } from 'axios';
import { API_BASE_URL } from './apiBase';

// Tarayıcıda yakalanmayan hataları arka uca bildirir (POST /api/client-errors, anonim; platform panelinde
// "Tarayıcı" kaynaklı hata olarak görünür). Restoran istemcisinin interceptor'larından bağımsız: sade fetch.
// - Aynı hata (mesaj + stack karması) oturum içinde bir kez gönderilir.
// - Dakikada en fazla MAX_PER_MINUTE gönderim.
// - Ağ/iptal hataları ve tarayıcı eklentisi kaynaklı gürültü gönderilmez.
// - Gönderim hatası sessizce yutulur (bildirici hiçbir zaman kendi hatasını üretmez).

const ENDPOINT = `${API_BASE_URL}/api/client-errors`;
const MAX_PER_MINUTE = 5;
const MAX_MESSAGE = 1000;
const MAX_STACK = 8000;

const sentKeys = new Set<string>();
let sentTimes: number[] = [];

const NOISE_PATTERNS = [
    /ResizeObserver loop/i,
    /^Script error\.?$/i, // başka kökenli betik: ayrıntı yok, işe yaramaz
    /Network Error/i,
    /Failed to fetch$/i,
    /NetworkError when attempting to fetch/i,
    /Load failed$/i,
    /The operation was aborted/i,
    /AbortError/i,
    /Request aborted/i,
    /timeout of \d+ms exceeded/i,
    /^canceled$/i,
    /Non-Error promise rejection captured/i,
];

const EXTENSION_SOURCES = /(chrome|moz|safari(-web)?|ms-browser)-extension:\/\//i;

function hash(text: string): string {
    // FNV-1a 32 bit: tekilleştirme anahtarı için yeterli.
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16);
}

function isNoise(error: unknown, message: string, stack?: string, filename?: string): boolean {
    // axios hataları (ağ, iptal, zaman aşımı, 4xx/5xx yanıtları) gönderilmez: sunucu tarafı hatalar arka uçta zaten kaydediliyor.
    if (isAxiosError(error) || isCancel(error)) return true;
    if (error instanceof DOMException && error.name === 'AbortError') return true;
    if (!message.trim()) return true;
    if (NOISE_PATTERNS.some(p => p.test(message))) return true;
    if ((filename && EXTENSION_SOURCES.test(filename)) || (stack && EXTENSION_SOURCES.test(stack))) return true;
    return false;
}

function toMessage(error: unknown): { message: string; stack?: string } {
    if (error instanceof Error) return { message: `${error.name && error.name !== 'Error' ? `${error.name}: ` : ''}${error.message}`, stack: error.stack };
    if (typeof error === 'string') return { message: error };
    try {
        return { message: JSON.stringify(error) ?? String(error) };
    } catch {
        return { message: String(error) };
    }
}

function withinRateLimit(now: number): boolean {
    sentTimes = sentTimes.filter(t => now - t < 60000);
    if (sentTimes.length >= MAX_PER_MINUTE) return false;
    sentTimes.push(now);
    return true;
}

// Restoran oturumu varsa token eklenir: arka uç hatayı restorana bağlayabilsin. Platform panelinde eklenmez.
function authHeader(): Record<string, string> {
    if (window.location.pathname.startsWith('/platform')) return {};
    try {
        const token = localStorage.getItem('token');
        return token ? { Authorization: `Bearer ${token}` } : {};
    } catch {
        return {};
    }
}

export function reportClientError(error: unknown, extra?: { componentStack?: string; filename?: string }) {
    try {
        const { message, stack } = toMessage(error);
        if (isNoise(error, message, stack, extra?.filename)) return;

        const key = hash(`${message}\n${stack ?? ''}`);
        if (sentKeys.has(key)) return;
        const now = Date.now();
        if (!withinRateLimit(now)) return;
        sentKeys.add(key);

        const body = {
            message: message.slice(0, MAX_MESSAGE),
            stack: stack?.slice(0, MAX_STACK),
            componentStack: extra?.componentStack?.slice(0, MAX_STACK),
            url: window.location.href,
            userAgent: navigator.userAgent,
        };

        fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeader() },
            body: JSON.stringify(body),
            keepalive: true,
        }).catch(() => {});
    } catch {
        // Bildirici asla hata fırlatmaz.
    }
}

let installed = false;

/** window.onerror + unhandledrejection dinleyicilerini bir kez kurar (main.tsx). */
export function installClientErrorReporting() {
    if (installed || typeof window === 'undefined') return;
    installed = true;

    window.addEventListener('error', event => {
        // Kaynak yükleme hataları (img/script 404) ErrorEvent değildir; yalnızca betik hataları.
        if (!(event instanceof ErrorEvent)) return;
        reportClientError(event.error ?? event.message, { filename: event.filename });
    });

    window.addEventListener('unhandledrejection', event => {
        reportClientError(event.reason);
    });
}

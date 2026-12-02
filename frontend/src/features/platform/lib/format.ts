// Platform paneli biçimlendirme yardımcıları. Sunucu UTC döner; gösterim her zaman Europe/Istanbul.

export const TZ = 'Europe/Istanbul';
const LOCALE = 'tr-TR';

const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const dateTimeSecFmt = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const dateFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const hourFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const shortDayFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: 'UTC', day: '2-digit', month: 'short' });
// en-CA biçimi YYYY-MM-DD verir: <input type="date"> değeri için.
const isoDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const relFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });

const valid = (iso: string | null | undefined): iso is string => !!iso && !Number.isNaN(new Date(iso).getTime());

export const fmtDateTime = (iso: string | null | undefined, fallback = '—') =>
    valid(iso) ? dateTimeFmt.format(new Date(iso)) : fallback;
export const fmtDateTimeSec = (iso: string | null | undefined, fallback = '—') =>
    valid(iso) ? dateTimeSecFmt.format(new Date(iso)) : fallback;
export const fmtDate = (iso: string | null | undefined, fallback = '—') =>
    valid(iso) ? dateFmt.format(new Date(iso)) : fallback;
export const fmtHour = (iso: string) => (valid(iso) ? hourFmt.format(new Date(iso)) : '');
/** "YYYY-MM-DD" gün anahtarı (saat dilimsiz) → "02 Ara". */
export const fmtDayKey = (day: string) => {
    const d = new Date(`${day}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? day : shortDayFmt.format(d);
};

/** "3 dk önce", "dün", "2 gün sonra". */
export function fmtRelative(iso: string | null | undefined, now = Date.now(), fallback = '—'): string {
    if (!valid(iso)) return fallback;
    const diffSec = Math.round((new Date(iso).getTime() - now) / 1000);
    const abs = Math.abs(diffSec);
    if (abs < 45) return 'az önce';
    if (abs < 3600) return relFmt.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return relFmt.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 86400 * 30) return relFmt.format(Math.round(diffSec / 86400), 'day');
    if (abs < 86400 * 365) return relFmt.format(Math.round(diffSec / (86400 * 30)), 'month');
    return relFmt.format(Math.round(diffSec / (86400 * 365)), 'year');
}

/** Kalan gün (bugün = 0, geçmiş negatif), İstanbul takvim günü üzerinden. */
export function daysUntil(iso: string, now = new Date()): number {
    const target = new Date(`${toDateInput(iso)}T00:00:00Z`).getTime();
    const today = new Date(`${toDateInput(now.toISOString())}T00:00:00Z`).getTime();
    return Math.round((target - today) / 86400000);
}

/** ISO zamanı İstanbul takvim gününe çevirir: "YYYY-MM-DD" (tarih seçici değeri). */
export const toDateInput = (iso: string) => isoDayFmt.format(new Date(iso));
export const todayInput = () => isoDayFmt.format(new Date());

// İstanbul 2016'dan beri sabit UTC+3 (yaz saati yok).
/** "YYYY-MM-DD" → o günün İstanbul'daki başlangıcı (UTC ISO). */
export const dayStartIso = (day: string) => new Date(`${day}T00:00:00+03:00`).toISOString();
/** "YYYY-MM-DD" → o günün İstanbul'daki sonu (23:59:59, UTC ISO). Üyelik bitişi gün sonuna kadar geçerli. */
export const dayEndIso = (day: string) => new Date(`${day}T23:59:59+03:00`).toISOString();

/** "YYYY-MM-DD" + n ay (ay sonu taşmasında ayın son günü). */
export function addMonthsToDay(day: string, months: number): string {
    const [y, m, d] = day.split('-').map(Number);
    const target = new Date(Date.UTC(y, m - 1 + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(d, lastDay));
    return target.toISOString().slice(0, 10);
}

export function addDaysToDay(day: string, days: number): string {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

/** 93784 sn → "1 g 2 sa 3 dk". */
export function fmtUptime(seconds: number): string {
    const s = Math.max(0, Math.floor(seconds));
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const minutes = Math.floor((s % 3600) / 60);
    if (days > 0) return `${days} g ${hours} sa`;
    if (hours > 0) return `${hours} sa ${minutes} dk`;
    return `${minutes} dk`;
}

const NBSP = String.fromCharCode(0xa0); // tutar ile ₺ arasında bölünmez boşluk
export const fmtNumber =(n: number) => n.toLocaleString(LOCALE);
export const fmtMs = (ms: number) => `${Math.round(ms).toLocaleString(LOCALE)} ms`;
export const fmtMoney = (n: number) => `${n.toLocaleString(LOCALE, { maximumFractionDigits: 0 })}${NBSP}₺`;

/** Uzun metni tek satıra indirip kısaltır. */
export function truncate(text: string, max = 120): string {
    const single = text.replace(/\s+/g, ' ').trim();
    return single.length > max ? `${single.slice(0, max - 1)}…` : single;
}

/** Tarayıcı kimliğinden kısa ad: "Chrome · Windows". */
export function describeUserAgent(ua: string | null | undefined): string {
    if (!ua) return 'Bilinmeyen cihaz';
    const browser = /Edg\//.test(ua) ? 'Edge'
        : /OPR\/|Opera/.test(ua) ? 'Opera'
        : /Firefox\//.test(ua) ? 'Firefox'
        : /Chrome\//.test(ua) ? 'Chrome'
        : /Safari\//.test(ua) ? 'Safari'
        : 'Tarayıcı';
    const os = /Windows/.test(ua) ? 'Windows'
        : /iPhone|iPad/.test(ua) ? 'iOS'
        : /Android/.test(ua) ? 'Android'
        : /Mac OS X/.test(ua) ? 'macOS'
        : /Linux/.test(ua) ? 'Linux'
        : null;
    return os ? `${browser} · ${os}` : browser;
}

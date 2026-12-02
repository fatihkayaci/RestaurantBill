// Tutarları Türkçe biçimde iki ondalıkla yazar: 1234.5 → "1.234,50". Para birimi işaretini çağıran ekler.
export function formatAmount(value: number): string {
    return value.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Fiyat ve özet tutarlar için: tam sayıyı kuruşsuz (1.120), küsuratlıyı iki haneyle (35,50) yazar.
export function formatPrice(value: number): string {
    const fractionDigits = Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2;
    return value.toLocaleString('tr-TR', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
}

// Yüzde değişim: +12.5 → "+%12,5". null, önceki dönemde veri olmadığı için hesaplanamayan değişimdir.
export function formatPercentChange(value: number): string {
    const sign = value > 0 ? '+' : value < 0 ? '−' : '';
    return `${sign}%${Math.abs(value).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
}

// Para gösterimi, uygulamanın tek kuralı: tutar önce, simge sonra ("1.250 ₺"). Türkçede tutar "1.250 TL" diye yazılır,
// ₺ simgesi TL'nin yerini alır; müşteri sitesi de bu sırayı kullanıyor. Arada bölünmez boşluk var, satır sonunda
// simge tek başına alt satıra düşmez. Elle yazılan JSX'te de aynı sıra kullanılır: {formatPrice(x)} ₺.
const TL = ' ₺';

// Para: "1.234 ₺" (küsurat varsa en fazla 3 hane, toLocaleString varsayılanı). Kopyaları buraya toplandı.
export function formatTL(amount: number): string {
    return `${amount.toLocaleString('tr-TR')}${TL}`;
}

// Para, sabit ondalıkla: formatCurrency(1234.5) → "1.235 ₺", formatCurrency(1234.5, 2) → "1.234,50 ₺".
export function formatCurrency(value: number, decimals = 0): string {
    return `${value.toLocaleString('tr-TR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${TL}`;
}

// Geçen süre, tek biçim: 7 dk → "7 dk", 65 dk → "1 sa 5 dk", 1 günü aşınca "2 gün 3 sa" (dakika düşer).
// Eskiden 13.000 dk "216 sa 40 dk" görünüyordu; uzun açık masa / geciken sipariş artık okunur.
export function formatMinutes(totalMinutes: number): string {
    const minutes = Math.max(0, Math.floor(totalMinutes));
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const rest = minutes % 60;
    if (days > 0) return hours > 0 ? `${days} gün ${hours} sa` : `${days} gün`;
    return hours > 0 ? `${hours} sa ${rest} dk` : `${rest} dk`;
}

// Bir ISO zamandan şimdiye kadar geçen süre: formatElapsed(order.createdAt, now) → "1 sa 5 dk".
export function formatElapsed(since: string, now: number = Date.now()): string {
    return formatMinutes((now - new Date(since).getTime()) / 60000);
}

// Hazırlanma süresi geri sayımı: kalemin hedef anına kalan (ya da geçen) dakika. Süresi yoksa null.
export function prepCountdown(createdAt: string, prepMinutes: number | null | undefined, now: number = Date.now()):
    { overdue: boolean; minutes: number } | null {
    if (prepMinutes == null) return null;
    const dueAt = new Date(createdAt).getTime() + prepMinutes * 60000;
    const diffMinutes = (dueAt - now) / 60000;
    return diffMinutes > 0
        ? { overdue: false, minutes: Math.ceil(diffMinutes) }
        : { overdue: true, minutes: Math.floor(-diffMinutes) };
}

// Sayı (adet, yorum sayısı, puan): formatNumber(1284) → "1.284", formatNumber(4.7, 1) → "4,7" (ondalık sabit).
export function formatNumber(value: number, fractionDigits = 0): string {
    return value.toLocaleString('tr-TR', { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
}

// ---- Tarih ve saat: uygulamanın tek Türkçe biçimi (DESIGN.md "Biçimler"). Elle toLocaleDateString yazmayın.
// Saat dilimi tarayıcınınki (restoran cihazları Türkiye saatinde). Girdi ISO metni, Date ya da zaman damgası olabilir.
type DateInput = string | number | Date;
// "2026-11-14" gibi yalnız tarih: yerel gece yarısı sayılır (new Date("2026-11-14") UTC okur, batı saat dilimlerinde bir gün kayar).
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const toDate = (value: DateInput) => {
    if (value instanceof Date) return value;
    const m = typeof value === 'string' ? DATE_ONLY.exec(value) : null;
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
};

const DATE = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const DATE_LONG = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const DATE_SHORT = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' });
const DATE_WEEKDAY = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const DAY_SHORT = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: 'short' });
const WEEKDAY = new Intl.DateTimeFormat('tr-TR', { weekday: 'long' });
const TIME = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const DAY_MONTH = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' });
const DAY_MONTH_NUMERIC = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit' });
const MONTH = new Intl.DateTimeFormat('tr-TR', { month: 'long' });
const MONTH_SHORT = new Intl.DateTimeFormat('tr-TR', { month: 'short' });
const WEEKDAY_SHORT = new Intl.DateTimeFormat('tr-TR', { weekday: 'short' });

/** Tablo ve formlarda: "02.12.2026". */
export function formatDate(value: DateInput): string {
    return DATE.format(toDate(value));
}

/** Başlık ve metin içinde: "2 Aralık 2026". */
export function formatDateLong(value: DateInput): string {
    return DATE_LONG.format(toDate(value));
}

/** Yakın günler, rezervasyon ve vardiya listeleri: "2 Ara Çar". */
export function formatDateShort(value: DateInput): string {
    return DATE_SHORT.format(toDate(value));
}

/** Gün adıyla uzun tarih (rezervasyon günleri, paylaşım metni): "14 Kasım Cumartesi". */
export function formatDateWeekday(value: DateInput): string {
    return DATE_WEEKDAY.format(toDate(value));
}

/** Grafik ekseni, dar sütun: "02 Ara". */
export function formatDayShort(value: DateInput): string {
    return DAY_SHORT.format(toDate(value));
}

/** Yalnız gün adı: "Salı". */
export function formatWeekday(value: DateInput): string {
    return WEEKDAY.format(toDate(value));
}

/** Yılsız gün ve ay: "14 Kasım"; `{ numeric: true }` ile bildirim ve dar alan için "20.11". */
export function formatDayMonth(value: DateInput, options: { numeric?: boolean } = {}): string {
    return (options.numeric ? DAY_MONTH_NUMERIC : DAY_MONTH).format(toDate(value));
}

/** Yalnız ay adı (takvim başlığı, tarih kartı): "Kasım". */
export function formatMonth(value: DateInput): string {
    return MONTH.format(toDate(value));
}

/** Kısa ay adı (dar gün çipi): "Ara". */
export function formatMonthShort(value: DateInput): string {
    return MONTH_SHORT.format(toDate(value));
}

/** Kısa gün adı (gün çipi): "Çar". */
export function formatWeekdayShort(value: DateInput): string {
    return WEEKDAY_SHORT.format(toDate(value));
}

/** Saat: "14:05". */
export function formatTime(value: DateInput): string {
    return TIME.format(toDate(value));
}

/** Tarih + saat: "02.12.2026 14:05". */
export function formatDateTime(value: DateInput): string {
    return `${formatDate(value)} ${formatTime(value)}`;
}

// ---- Tutar ayrıştırma: kullanıcının yazdığı Türkçe tutarı sayıya çevirir (sayım, bakiye, kasa hareketi).
// Kabul: "1250", "1250,50", "1.250,50", "1.250" (binlik nokta), "1250.5" (nokta ondalık), "1 250,50", ",5".
// Kural: virgül varsa ondalık odur, noktalar binlik ayırıcıdır. Virgül yoksa nokta yalnız "1.250", "12.500.000"
// gibi üçlü gruplarda binlik sayılır (baştaki hane 0 değilse; "0.500" = 0,5); aksi halde ondalıktır ("1250.5", "1.25").
// Negatif, birden çok virgül, harf ya da boş metin → null. Sonuç kuruşa yuvarlanır.
export function parseAmount(text: string): number | null {
    const raw = text.replace(/\s/g, '');
    if (raw === '') return null;
    let normalized: string;
    if (raw.includes(',')) {
        if (raw.indexOf(',') !== raw.lastIndexOf(',')) return null;
        normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
        normalized = /^[1-9]\d{0,2}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw;
    }
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(normalized)) return null;
    const value = Number(normalized);
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

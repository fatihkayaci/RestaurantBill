import type { ErrorSource, MembershipState, MembershipStatus } from '../api/types';

// Ekran etiketleri ve rozet renkleri (rb-* token'ları; açık/koyu temada aynı sınıflar).

export const SOURCE_LABELS: Record<ErrorSource, string> = {
    backend: 'Sunucu',
    frontend: 'Tarayıcı',
    job: 'Arka plan işi',
};

export const SOURCE_STYLE: Record<ErrorSource, string> = {
    backend: 'bg-rb-accent-bg text-rb-accent',
    frontend: 'bg-rb-purple-bg text-rb-purple',
    job: 'bg-rb-neutral-bg text-rb-neutral',
};

export const MEMBERSHIP_STATE_LABELS: Record<MembershipState, string> = {
    active: 'Aktif',
    expiring: 'Bitmek üzere',
    expired: 'Süresi doldu',
    none: 'Üyelik yok',
};

export const MEMBERSHIP_STATE_STYLE: Record<MembershipState, string> = {
    active: 'bg-rb-green-bg text-rb-green',
    expiring: 'bg-rb-amber-bg text-rb-amber',
    expired: 'bg-rb-red-bg text-rb-red',
    none: 'bg-rb-neutral-bg text-rb-neutral',
};

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
    Active: 'Aktif',
    Cancelled: 'İptal edildi',
    Expired: 'Süresi doldu',
};

export const MEMBERSHIP_STATUS_STYLE: Record<MembershipStatus, string> = {
    Active: 'bg-rb-green-bg text-rb-green',
    Cancelled: 'bg-rb-neutral-bg text-rb-neutral',
    Expired: 'bg-rb-red-bg text-rb-red',
};

// Plan listesi (/membership-plans) yüklenmeden önce ya da listede yoksa.
export const PLAN_FALLBACK_LABELS: Record<string, string> = { Free: 'Ücretsiz', Basic: 'Temel', Premium: 'Premium' };

// Restoranların işlem kaydı (AuditLogCategory / AuditLogSeverity enum adları metin olarak gelir).
const ACTIVITY_CATEGORY: Record<string, { label: string; style: string }> = {
    auth: { label: 'Giriş', style: 'bg-rb-purple-bg text-rb-purple' },
    order: { label: 'Sipariş', style: 'bg-rb-accent-bg text-rb-accent' },
    payment: { label: 'Ödeme', style: 'bg-rb-green-bg text-rb-green' },
    staff: { label: 'Personel', style: 'bg-rb-amber-bg text-rb-amber' },
    product: { label: 'Ürün', style: 'bg-rb-orange-bg text-rb-orange' },
    system: { label: 'Sistem', style: 'bg-rb-neutral-bg text-rb-neutral' },
};
const ACTIVITY_SEVERITY: Record<string, { label: string; style: string }> = {
    info: { label: 'Bilgi', style: 'bg-rb-neutral-bg text-rb-neutral' },
    warning: { label: 'Uyarı', style: 'bg-rb-amber-bg text-rb-amber' },
    critical: { label: 'Kritik', style: 'bg-rb-red-bg text-rb-red' },
};
const NEUTRAL = 'bg-rb-neutral-bg text-rb-neutral';

export const activityCategory = (value: string) =>
    ACTIVITY_CATEGORY[value.toLowerCase()] ?? { label: value, style: NEUTRAL };
export const activitySeverity = (value: string) =>
    ACTIVITY_SEVERITY[value.toLowerCase()] ?? { label: value, style: NEUTRAL };

// Panel işlem kaydı eylem kodları.
const AUDIT_ACTIONS: Record<string, { label: string; style: string }> = {
    login: { label: 'Giriş yaptı', style: 'bg-rb-neutral-bg text-rb-neutral' },
    login_failed: { label: 'Hatalı giriş denemesi', style: 'bg-rb-red-bg text-rb-red' },
    'company.suspend': { label: 'Hesabı durdurdu', style: 'bg-rb-red-bg text-rb-red' },
    'company.reactivate': { label: 'Hesabı yeniden açtı', style: 'bg-rb-green-bg text-rb-green' },
    'membership.extend': { label: 'Üyeliği uzattı', style: 'bg-rb-green-bg text-rb-green' },
    'membership.create': { label: 'Üyelik başlattı', style: 'bg-rb-green-bg text-rb-green' },
    'membership.cancel': { label: 'Üyeliği iptal etti', style: 'bg-rb-amber-bg text-rb-amber' },
    'admin.create': { label: 'Yönetici ekledi', style: 'bg-rb-accent-bg text-rb-accent' },
    'admin.deactivate': { label: 'Yöneticiyi devre dışı bıraktı', style: 'bg-rb-amber-bg text-rb-amber' },
    'admin.activate': { label: 'Yöneticiyi etkinleştirdi', style: 'bg-rb-accent-bg text-rb-accent' },
    'error.resolve': { label: 'Hatayı çözüldü işaretledi', style: 'bg-rb-green-bg text-rb-green' },
    'error.reopen': { label: 'Hatayı yeniden açtı', style: 'bg-rb-amber-bg text-rb-amber' },
    'session.revoke': { label: 'Oturum kapattı', style: 'bg-rb-neutral-bg text-rb-neutral' },
    'password.change': { label: 'Şifresini değiştirdi', style: 'bg-rb-accent-bg text-rb-accent' },
};

export const auditAction = (action: string) => AUDIT_ACTIONS[action] ?? { label: action, style: NEUTRAL };

const TARGET_TYPES: Record<string, string> = {
    company: 'Müşteri', membership: 'Üyelik', admin: 'Yönetici', error: 'Hata', session: 'Oturum', branch: 'Şube',
};
export const targetTypeLabel = (type: string | null) => (type ? TARGET_TYPES[type.toLowerCase()] ?? type : null);

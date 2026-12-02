import type { LucideIcon } from 'lucide-react';
import { Activity, Bug, Gauge, House, Settings, Store } from 'lucide-react';

// Panelin bölümleri: kenar menüsü ve sayfa başlığı aynı listeden okur. Her bölümün kendi tonu var
// (index.css "html.platform-ui [data-pf-section]"): menü ikonu, sayfa başlığı rozeti, bölüm vurguları o renkte.
export type SectionKey = 'overview' | 'customers' | 'errors' | 'slow' | 'activity' | 'settings';

export interface Section {
    key: SectionKey;
    to: string;
    icon: LucideIcon;
    label: string;
    end?: boolean;
    badge?: 'openErrors';
}

export const SECTIONS: Section[] = [
    { key: 'overview', to: '/platform', icon: House, label: 'Genel bakış', end: true },
    { key: 'customers', to: '/platform/customers', icon: Store, label: 'Müşteriler' },
    { key: 'errors', to: '/platform/errors', icon: Bug, label: 'Hatalar', badge: 'openErrors' },
    { key: 'slow', to: '/platform/slow-requests', icon: Gauge, label: 'Yavaş istekler' },
    { key: 'activity', to: '/platform/activity', icon: Activity, label: 'Hareketler' },
    { key: 'settings', to: '/platform/settings', icon: Settings, label: 'Ayarlar' },
];

/** Adrese göre bölüm (alt sayfalar dahil: /platform/errors/12 → Hatalar). Eşleşme yoksa genel bakış. */
export function sectionFor(pathname: string): Section {
    const path = pathname.replace(/\/+$/, '');
    return SECTIONS.find(s => !s.end && (path === s.to || path.startsWith(`${s.to}/`))) ?? SECTIONS[0];
}

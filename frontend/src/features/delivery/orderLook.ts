import type { LucideIcon } from 'lucide-react';
import { RbBank, RbBanknote, RbCashRegister, RbCreditCard } from '@/components/icons';
import { DoorPayment, type DoorPaymentMethod } from './types';

// Paket siparişin ortak görünüm dili (personelin sipariş detayı ve kurye ekranı aynı renkleri kullanır).

/** Renk tonu: ikon kutusu ve bilgi çipi (soluk dolgu + koyu ikon/yazı, her temada okunur). */
export type Tone = 'gold' | 'orange' | 'green' | 'info' | 'purple' | 'amber' | 'neutral' | 'red';

export const ICON_BOX: Record<Tone, string> = {
    gold: 'bg-rb-gold-bg text-rb-gold',
    orange: 'bg-rb-orange-bg text-rb-orange',
    green: 'bg-rb-green-bg text-rb-green',
    info: 'bg-rb-info-bg text-rb-info',
    purple: 'bg-rb-purple-bg text-rb-purple',
    amber: 'bg-rb-amber-bg text-rb-amber',
    neutral: 'bg-rb-neutral-bg text-foreground',
    red: 'bg-rb-red-bg text-rb-red',
};

/** Sipariş adımının (durum şeridinin) tonu. */
export type BandTone = 'gold' | 'orange' | 'green' | 'info' | 'red';

/**
 * Adımın rengi. band: şeridin soluk dolgusu + kenarı; circle: dolu daire (ikon yazısı her temada ≥3:1 — açıkta beyaz,
 * koyuda koyu ikon); ring: şu anki dairenin halkası; text: büyük adım adı (okunur ton); accent: kartın sol şeridi.
 */
export const STAGE: Record<BandTone, { band: string; circle: string; ring: string; text: string; accent: string }> = {
    gold: { band: 'border-rb-gold/50 bg-rb-gold-bg', circle: 'bg-primary text-primary-foreground', ring: 'ring-rb-gold/30', text: 'text-rb-gold', accent: 'bg-rb-gold' },
    orange: { band: 'border-rb-orange/40 bg-rb-orange-bg', circle: 'bg-rb-orange text-card', ring: 'ring-rb-orange/25', text: 'text-rb-orange', accent: 'bg-rb-orange' },
    green: { band: 'border-rb-green/40 bg-rb-green-bg', circle: 'bg-rb-green-strong text-card', ring: 'ring-rb-green/25', text: 'text-rb-green', accent: 'bg-rb-green-strong' },
    info: { band: 'border-rb-info/40 bg-rb-info-bg', circle: 'bg-rb-info text-rb-info-foreground', ring: 'ring-rb-info/25', text: 'text-rb-info', accent: 'bg-rb-info' },
    red: { band: 'border-rb-red/40 bg-rb-red-bg', circle: 'bg-rb-red text-rb-red-foreground', ring: 'ring-rb-red/25', text: 'text-rb-red', accent: 'bg-rb-red' },
};

/** Ödeme yönteminin ikonu ve rengi: nakit yeşil, kart mavi, IBAN mor, restoranda (henüz seçilmedi) nötr. */
export function paymentLook(method: DoorPaymentMethod | null | undefined): { icon: LucideIcon; tone: Tone; short: string } {
    if (method == null) return { icon: RbCashRegister, tone: 'neutral', short: 'Kasada' };
    if (method === DoorPayment.Nakit) return { icon: RbBanknote, tone: 'green', short: 'Nakit' };
    if (method === DoorPayment.Iban) return { icon: RbBank, tone: 'purple', short: 'IBAN' };
    return { icon: RbCreditCard, tone: 'info', short: 'Kart' };
}

/** Yalnız yazı/ikon rengi (çip zemini olmadan satır içi kullanım). */
export const TONE_TEXT: Record<Tone, string> = {
    gold: 'text-rb-gold',
    orange: 'text-rb-orange',
    green: 'text-rb-green',
    info: 'text-rb-info',
    purple: 'text-rb-purple',
    amber: 'text-rb-amber',
    neutral: 'text-foreground',
    red: 'text-rb-red',
};

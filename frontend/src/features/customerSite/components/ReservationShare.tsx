import { Copy } from 'lucide-react';
import { RbMessageCircle } from '@/components/icons';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { formatDateWeekday } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { reservationLinkUrl, reservationShareText, whatsAppShareUrl } from '../reservationCode';
import type { StaffReservation } from '../types';

// Admin "Rezervasyonlar" ve garson "Rezervasyon" sekmesi: kısa kod (telefonda okunur) ve müşterinin rezervasyon
// bağlantısını kopyalama / WhatsApp ile gönderme. SMS yok; WhatsApp personelin kendi telefonundan açılır.

export function ReservationCodeBadge({ code, className }: { code: string; className?: string }) {
    if (!code) return null;
    return (
        <span className={cn('inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground', className)}>
            Kod
            <span className="font-mono text-label font-bold tracking-wider text-foreground">{code}</span>
        </span>
    );
}

// "2026-11-14" + "19:30" → "14 Kasım Cumartesi 19:30" (paylaşım metni).
function when(reservation: StaffReservation): string {
    return `${formatDateWeekday(reservation.date)} ${reservation.time} · ${reservation.tableName}`;
}

export function ReservationShareActions({ reservation, className }: { reservation: StaffReservation; className?: string }) {
    if (!reservation.accessToken) return null;
    const url = reservationLinkUrl(reservation.accessToken, reservation.siteSlug);
    const whatsApp = whatsAppShareUrl(reservation.contact, reservationShareText(reservation.code, url, when(reservation)));

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Rezervasyon bağlantısı kopyalandı.');
        } catch {
            toast.error('Kopyalanamadı.');
        }
    };

    // Garson ekranında da kullanılır: dokunma alanı 44 px.
    return (
        <div className={cn('grid gap-2', whatsApp ? 'grid-cols-2' : 'grid-cols-1', className)}>
            <Button variant="secondary" onClick={copy} className="h-11 px-3">
                <Copy aria-hidden="true" />
                Bağlantıyı kopyala
            </Button>
            {whatsApp && (
                <Button variant="secondary" asChild className="h-11 px-3 no-underline">
                    <a href={whatsApp} target="_blank" rel="noopener noreferrer">
                        <RbMessageCircle aria-hidden="true" />
                        WhatsApp ile gönder
                    </a>
                </Button>
            )}
        </div>
    );
}

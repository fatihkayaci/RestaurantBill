import { useRef, useState } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Copy, Download } from 'lucide-react';
import { toast } from 'sonner';
import { branchService } from '@/features/branches/api/branchService';
import { ROOT_DOMAIN } from '@/lib/tenant';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/components/ui/button';
import { Modal, ModalBody, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { Table } from '../types';

interface Props {
    table: Table;
    onClose: () => void;
}

// Masanın müşteri QR'ı: okutan kişi bu masanın menüsüne gelir ve sipariş talebi gönderebilir.
export default function TableQrModal({ table, onClose }: Props) {
    const [slug, setSlug] = useState<string | null>(null);
    const downloadRef = useRef<HTMLCanvasElement>(null);

    // Şube adresi alınamazsa "adres belirlenmemiş" denmez; hata + Tekrar dene çıkar.
    const load = useLoader(async () => {
        const branch = await branchService.getMyBranch();
        setSlug(branch.slug || null);
    });

    const url = slug ? `https://${slug}.${ROOT_DOMAIN}/masa/${table.id}` : '';

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            toast.success('Masa bağlantısı kopyalandı.');
        } catch {
            toast.error('Kopyalanamadı.');
        }
    };

    const download = () => {
        const canvas = downloadRef.current;
        if (!canvas) return;
        const link = document.createElement('a');
        link.download = `${slug}-${table.name.replace(/\s+/g, '-').toLowerCase()}-qr.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    };

    return (
        <Modal onClose={onClose}>
            <ModalPanel size="sm">
                <ModalHeader
                    title={table.name}
                    description="Müşteri bu kodu okutup menüyü görür ve sipariş gönderir."
                    onClose={onClose}
                />
                <ModalBody>
                    <QueryState
                        state={load}
                        errorTitle="QR kod hazırlanamadı"
                        isEmpty={!url}
                        empty={
                            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-body text-muted-foreground">
                                Restoran adresi henüz belirlenmemiş; QR kod için önce adresi ayarlayın.
                            </p>
                        }
                        loading={<Skeleton role="status" aria-label="Yükleniyor" className="h-58 rounded-xl" />}
                    >
                        {() => (
                            <>
                                {/* QR okunabilsin diye her temada beyaz zemin. */}
                                <div className="flex justify-center rounded-xl border border-border bg-white p-4">
                                    <QRCodeSVG value={url} size={200} role="img" aria-label={`${table.name} menü QR kodu`} />
                                </div>
                                <QRCodeCanvas ref={downloadRef} value={url} size={768} marginSize={2} className="hidden" aria-hidden="true" />
                                <p className="break-all rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground">
                                    {url.replace(/^https:\/\//, '')}
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <Button variant="secondary" size="lg" onClick={copy}>
                                        <Copy aria-hidden="true" />
                                        Bağlantıyı kopyala
                                    </Button>
                                    <Button variant="primary" size="lg" onClick={download}>
                                        <Download aria-hidden="true" />
                                        QR indir
                                    </Button>
                                </div>
                            </>
                        )}
                    </QueryState>
                </ModalBody>
            </ModalPanel>
        </Modal>
    );
}

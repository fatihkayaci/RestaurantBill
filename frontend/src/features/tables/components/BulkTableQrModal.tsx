import { useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Download } from 'lucide-react';
import { RbPrinter } from '@/components/icons';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Modal, ModalBody, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';
import { QueryState } from '@/components/ui/query-state';
import { SkeletonCards } from '@/components/ui/skeleton';
import { branchService } from '@/features/branches/api/branchService';
import type { Region } from '@/features/regions/types';
import { ROOT_DOMAIN } from '@/lib/tenant';
import { useLoader } from '@/lib/useLoader';
import { cn } from '@/lib/utils';
import type { Table } from '../types';

interface Props {
    tables: Table[];
    regions: Region[];
    onClose: () => void;
}

const QR_SIZE = 512;
const CARD_W = 600;
const CARD_H = 740;

function fileSafe(name: string) {
    return name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9çğıöşü-]/gi, '');
}

// QR'ı masa adı ve bölgesiyle birlikte tek bir beyaz karta çizer: masaya yapıştırılacak hâli.
// Renkler baskı çıktısının (PNG) renkleridir, ekran teması değil: sabit kalır.
function drawCard(qr: HTMLCanvasElement, table: Table): HTMLCanvasElement {
    const card = document.createElement('canvas');
    card.width = CARD_W;
    card.height = CARD_H;
    const ctx = card.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.drawImage(qr, (CARD_W - QR_SIZE) / 2, 40, QR_SIZE, QR_SIZE);

    ctx.fillStyle = '#1a1a1a';
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(table.name, CARD_W / 2, 620, CARD_W - 40);
    ctx.fillStyle = '#666666';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(table.regionName ? `${table.regionName} · Menü ve sipariş için okutun` : 'Menü ve sipariş için okutun', CARD_W / 2, 670, CARD_W - 40);
    return card;
}

// Masalar sayfasından açılır: masaları seç, etiketli QR'ları ZIP olarak indir ya da yazdır.
export default function BulkTableQrModal({ tables, regions, onClose }: Props) {
    const [slug, setSlug] = useState<string | null>(null);
    const [selected, setSelected] = useState<Set<string>>(() => new Set(tables.map(t => t.id)));
    const [busy, setBusy] = useState(false);
    const canvasRefs = useRef(new Map<string, HTMLCanvasElement>());

    // Şube adresi alınamazsa "adres belirlenmemiş" denmez; hata + Tekrar dene çıkar.
    const load = useLoader(async () => {
        const branch = await branchService.getMyBranch();
        setSlug(branch.slug || null);
    });

    // Bölge sırasıyla gruplanmış masalar; bölgesi silinmiş masa varsa "Diğer" altında.
    const groups = useMemo(() => {
        const known = regions
            .map(region => ({ key: region.id, name: region.name, tables: tables.filter(t => t.regionId === region.id) }))
            .filter(g => g.tables.length > 0);
        const regionIds = new Set(regions.map(r => r.id));
        const rest = tables.filter(t => !regionIds.has(t.regionId));
        return rest.length ? [...known, { key: 'other', name: 'Diğer', tables: rest }] : known;
    }, [tables, regions]);

    const urlFor = (table: Table) => `https://${slug}.${ROOT_DOMAIN}/masa/${table.id}`;
    const selectedTables = tables.filter(t => selected.has(t.id));
    const allSelected = selected.size === tables.length && tables.length > 0;

    const toggle = (ids: string[], on: boolean) => {
        setSelected(prev => {
            const next = new Set(prev);
            ids.forEach(id => (on ? next.add(id) : next.delete(id)));
            return next;
        });
    };

    const cards = () => selectedTables.flatMap(table => {
        const qr = canvasRefs.current.get(table.id);
        return qr ? [{ table, card: drawCard(qr, table) }] : [];
    });

    const downloadZip = async () => {
        if (!selectedTables.length || busy) return;
        setBusy(true);
        try {
            const { default: JSZip } = await import('jszip');
            const zip = new JSZip();
            const used = new Set<string>();
            for (const { table, card } of cards()) {
                const blob = await new Promise<Blob | null>(resolve => card.toBlob(resolve, 'image/png'));
                if (!blob) continue;
                // Aynı adlı iki masa (farklı bölgede) birbirinin üstüne yazmasın.
                let name = fileSafe(table.name) || 'masa';
                if (used.has(name)) name = `${name}-${fileSafe(table.regionName) || table.id.slice(0, 6)}`;
                used.add(name);
                zip.file(`${name}.png`, blob);
            }
            const content = await zip.generateAsync({ type: 'blob' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(content);
            link.download = `${slug}-masa-qr.zip`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
        } catch {
            toast.error('QR kodları indirilemedi.');
        } finally {
            setBusy(false);
        }
    };

    // Yazdırma sayfası: A4'e 2 sütun etiketli kart; tarayıcının yazdır penceresinden PDF de alınabilir.
    const print = () => {
        if (!selectedTables.length) return;
        const win = window.open('', '_blank');
        if (!win) {
            toast.error('Yazdırma penceresi açılamadı. Tarayıcının açılır pencere iznini kontrol edin.');
            return;
        }
        const images = cards()
            .map(({ table, card }) => `<img src="${card.toDataURL('image/png')}" alt="${table.name.replace(/"/g, '&quot;')}">`)
            .join('');
        win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Masa QR kodları</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { margin: 0; font-family: system-ui, sans-serif; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8mm; }
  img { width: 100%; border: 1px dashed #bbb; break-inside: avoid; }
</style></head><body><div class="grid">${images}</div>
<script>window.onload = () => { window.focus(); window.print(); };</script></body></html>`);
        win.document.close();
    };

    const ready = load.status === 'ready' && !!slug && tables.length > 0;

    return (
        <Modal onClose={onClose}>
            <ModalPanel size="lg">
                <ModalHeader title="Toplu QR" description="İndirmek ya da yazdırmak istediğiniz masaları seçin." onClose={onClose} />
                <ModalBody>
                    <QueryState
                        state={load}
                        errorTitle="QR kodları hazırlanamadı"
                        isEmpty={!slug || tables.length === 0}
                        empty={
                            <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-body text-muted-foreground">
                                {!slug ? 'Restoran adresi henüz belirlenmemiş; QR kod için önce adresi ayarlayın.' : 'Henüz masa yok.'}
                            </p>
                        }
                        loading={<SkeletonCards count={6} className="grid grid-cols-2 gap-2 sm:grid-cols-3" cardClassName="h-11" />}
                    >
                        {() => (
                            <>
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-label text-muted-foreground tabular-nums">{selected.size} / {tables.length} masa seçili</span>
                                    <Button variant="link" onClick={() => toggle(tables.map(t => t.id), !allSelected)}>
                                        {allSelected ? 'Seçimi temizle' : 'Tümünü seç'}
                                    </Button>
                                </div>

                                {groups.map(group => {
                                    const ids = group.tables.map(t => t.id);
                                    const groupAll = ids.every(id => selected.has(id));
                                    return (
                                        <section key={group.key} className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <h3 className="text-label font-semibold text-muted-foreground">{group.name}</h3>
                                                <Button variant="ghost" size="sm" onClick={() => toggle(ids, !groupAll)} className="text-muted-foreground">
                                                    {groupAll ? 'Bölgeyi kaldır' : 'Bölgeyi seç'}
                                                </Button>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                                {group.tables.map(table => {
                                                    const on = selected.has(table.id);
                                                    return (
                                                        // Seçim kutusu görünümlü satır: tıklanabilir yüzey (elle düğme, odak halkalı).
                                                        <button
                                                            key={table.id}
                                                            type="button"
                                                            role="checkbox"
                                                            aria-checked={on}
                                                            onClick={() => toggle([table.id], !on)}
                                                            className={cn(
                                                                'flex h-11 items-center gap-2 rounded-lg border px-3 text-left text-body font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                                                                on ? 'border-selected bg-card text-foreground' : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                                            )}
                                                        >
                                                            <span className={cn(
                                                                'flex size-4 shrink-0 items-center justify-center rounded border',
                                                                on ? 'border-selected bg-selected text-selected-foreground' : 'border-muted-foreground/50'
                                                            )}>
                                                                {on && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                                                            </span>
                                                            <span className="truncate">{table.name}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    );
                                })}

                                {/* İndirme/yazdırma için görünmeyen, baskıya uygun QR'lar */}
                                <div className="hidden" aria-hidden="true">
                                    {tables.map(table => (
                                        <QRCodeCanvas
                                            key={table.id}
                                            value={urlFor(table)}
                                            size={QR_SIZE}
                                            marginSize={2}
                                            ref={el => { if (el) canvasRefs.current.set(table.id, el); else canvasRefs.current.delete(table.id); }}
                                        />
                                    ))}
                                </div>
                            </>
                        )}
                    </QueryState>
                </ModalBody>
                {ready && (
                    <ModalFooter>
                        <Button variant="secondary" size="lg" onClick={print} disabled={!selected.size}>
                            <RbPrinter aria-hidden="true" />
                            Yazdır
                        </Button>
                        <Button variant="primary" size="lg" onClick={downloadZip} disabled={!selected.size} loading={busy}>
                            {!busy && <Download aria-hidden="true" />}
                            {busy ? 'Hazırlanıyor…' : `ZIP indir (${selected.size})`}
                        </Button>
                    </ModalFooter>
                )}
            </ModalPanel>
        </Modal>
    );
}

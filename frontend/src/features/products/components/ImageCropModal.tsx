import { useCallback, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { ZoomIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCroppedImageBlob } from '@/lib/cropImage';
import { Modal, ModalFooter, ModalHeader, ModalPanel } from '@/components/ui/modal';

interface ImageCropModalProps {
    imageSrc: string;
    aspect?: number;
    onCancel: () => void;
    onConfirm: (blob: Blob) => void | Promise<void>;
}

export default function ImageCropModal({ imageSrc, aspect = 16 / 9, onCancel, onConfirm }: ImageCropModalProps) {
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleCropComplete = useCallback((_croppedArea: Area, croppedAreaPixelsValue: Area) => {
        setCroppedAreaPixels(croppedAreaPixelsValue);
    }, []);

    const handleConfirm = async () => {
        if (!croppedAreaPixels) return;
        setIsSaving(true);
        setError(null);
        try {
            const blob = await getCroppedImageBlob(imageSrc, croppedAreaPixels);
            await onConfirm(blob);
        } catch {
            setError('Görsel kırpılamadı. Farklı bir görsel deneyin.');
            setIsSaving(false);
        }
    };

    const close = () => { if (!isSaving) onCancel(); };

    return (
        // Ürün/menü penceresinin üstünde açılır: z-60.
        <Modal onClose={close} dirty={isSaving} overlayClassName="z-60 bg-black/60">
            <ModalPanel size="lg">
                <ModalHeader
                    title="Görseli kırp"
                    description="Sürükleyerek konumlandırın, kaydırıcıyla yakınlaştırın."
                    onClose={close}
                    closeDisabled={isSaving}
                />

                <div className="relative aspect-video w-full shrink-0 bg-black">
                    <Cropper
                        image={imageSrc}
                        crop={crop}
                        zoom={zoom}
                        aspect={aspect}
                        onCropChange={setCrop}
                        onZoomChange={setZoom}
                        onCropComplete={handleCropComplete}
                    />
                </div>

                <div className="space-y-3 px-6 py-4">
                    <div className="flex items-center gap-3">
                        <ZoomIn className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <input
                            type="range"
                            min={1}
                            max={3}
                            step={0.01}
                            value={zoom}
                            onChange={e => setZoom(Number(e.target.value))}
                            aria-label="Yakınlaştır"
                            className="w-full accent-rb-gold"
                        />
                    </div>
                    {error && <p role="alert" className="text-label text-rb-red">{error}</p>}
                </div>

                <ModalFooter>
                    <Button variant="secondary" size="lg" onClick={onCancel} disabled={isSaving}>
                        İptal
                    </Button>
                    <Button variant="primary" size="lg" onClick={handleConfirm} loading={isSaving} disabled={!croppedAreaPixels}>
                        Kırp ve kaydet
                    </Button>
                </ModalFooter>
            </ModalPanel>
        </Modal>
    );
}

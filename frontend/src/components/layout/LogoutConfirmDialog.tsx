import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
}

// Çıkış tek dokunuşla olmasın: yoğun serviste yanlış dokunuş oturumu kapatıyordu.
// Son adım danger (DESIGN.md "Pencere"); düğmeler 48 px: garson/kasa/mutfak ekranlarından da açılıyor.
export default function LogoutConfirmDialog({ open, onOpenChange, onConfirm }: Props) {
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle className="text-title font-semibold">Çıkış yap</AlertDialogTitle>
                    <AlertDialogDescription className="text-body">
                        Oturumunuz kapatılacak. Çıkış yapmak istediğinizden emin misiniz?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel size="touch">Vazgeç</AlertDialogCancel>
                    <AlertDialogAction variant="danger" size="touch" onClick={onConfirm}>Çıkış yap</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

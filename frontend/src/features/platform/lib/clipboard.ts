import { toast } from 'sonner';

export async function copyText(text: string, success = 'Kopyalandı') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(success);
        return true;
    } catch {
        toast.error('Kopyalanamadı. Metni elle seçip kopyalayın.');
        return false;
    }
}

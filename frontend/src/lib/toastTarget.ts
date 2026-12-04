// Bildirimler (sonner) açık pencerenin/panelin dışında durur. Radix bunlara dokunmayı "dışarı tıklama" sayıp paneli
// kapatıyordu; bildirime dokunmak paneli kapatmasın.
export function isToastTarget(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest('[data-sonner-toaster]') !== null;
}

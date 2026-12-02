// Düzenleyicinin admin tarafı küçük sınıfları: renk ve yazı boyu ortak token'lardan (DESIGN.md), karanlık temada da okunur.
// Düğmeler ortak Button, çipler Chip; burada yalnız tekrar eden etiket/sayaç/bağlantı kalıpları var.

export const ed = {
    /** <Button variant="link"> satır içinde: 13 px, kalın. */
    link: 'text-label font-semibold',
    /** Yayınlanmamış değişiklik noktası. */
    dot: 'h-2 w-2 shrink-0 rounded-full bg-rb-amber',
    label: 'text-label font-semibold text-foreground',
    counter: 'text-xs font-semibold text-muted-foreground tabular-nums',
} as const;

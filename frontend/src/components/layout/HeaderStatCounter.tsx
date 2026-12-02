// Rol başlığındaki canlı sayaç ("Açık masa 3"). Etiket normal yazımla (büyük harf yalnız form etiketinde, DESIGN.md §8).
// Renk sınıfı (text-rb-amber, text-(--kitchen-…)) cn'den geçirilmez: tailwind-merge değişkenli rengi yazı boyu sanıp
// text-title'ı silebilir.
export default function HeaderStatCounter({ label, count, color }: { label: string; count: number; color: string }) {
    const live = count > 0;
    const dotColor = color.replace('text-', 'bg-');

    return (
        <div className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 transition-colors ${live ? 'bg-white/5' : ''}`}>
            <span className={`font-serif text-title font-bold leading-none tabular-nums ${color} ${live ? '' : 'opacity-55'}`}>{count}</span>
            <span className="flex items-center gap-1">
                <span aria-hidden="true" className={`h-1 w-1 shrink-0 rounded-full ${dotColor} ${live ? '' : 'opacity-50'}`} />
                <span className={`whitespace-nowrap text-xs font-semibold ${color} ${live ? '' : 'opacity-60'}`}>{label}</span>
            </span>
        </div>
    );
}

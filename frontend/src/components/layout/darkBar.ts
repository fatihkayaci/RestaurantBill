// Koyu yüzeyler (kenar çubuğu, üst bar: bg-sidebar) için ortak sınıflar. Düğmeler için ortak Button'un
// variant="on-dark"'ı kullanılır (yarı saydam beyaz zemin + altın odak halkası). Buradakiler onun tamamlayıcıları.

// Button dışındaki tıklanabilir öğeler (Link, menü tetiği, primary düğme) için koyu zeminde okunan altın odak halkası.
export const onDarkFocus = 'outline-none focus-visible:ring-3 focus-visible:ring-rb-gold/70';

// Koyu bardaki "kapalı / dikkat" durumundaki düğme (ses kapalı): <Button variant="on-dark" className={darkBarButtonWarning}>.
export const darkBarButtonWarning =
    'border-rb-amber/45 bg-rb-amber/15 text-rb-amber hover:bg-rb-amber/25 hover:text-rb-amber';

// Koyu açılır menü (şube seçici, hesap menüsü).
export const darkMenuContent = 'rounded-xl border border-white/10 bg-sidebar p-2 text-sidebar-foreground shadow-md ring-0';
export const darkMenuItem =
    'min-h-10 gap-2.5 rounded-lg px-2.5 text-body text-sidebar-foreground/85 focus:bg-white/10 focus:text-sidebar-foreground cursor-pointer';
export const darkMenuLabel = 'px-2.5 pb-1 pt-1.5 text-xs font-semibold text-sidebar-foreground/60';

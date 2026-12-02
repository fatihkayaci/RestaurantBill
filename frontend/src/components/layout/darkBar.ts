// Koyu yüzeyler (kenar çubuğu, üst bar: bg-sidebar) için ortak sınıflar. Ortak Button'un odak halkası (ring-ring)
// açık zemine göre ayarlı; koyu barda okunmuyor (açık temada 2,5:1). Burada altın halka kullanılır.
export const onDarkFocus = 'outline-none focus-visible:ring-3 focus-visible:ring-rb-gold/70';

// Koyu bardaki düğmelerin ortak görünümü: <Button variant="ghost" className={darkBarButton}>.
// ghost'un açık zemin üzerine gelme rengi koyu barda bej leke bırakıyordu; yerine yarı saydam beyaz.
export const darkBarButton =
    `border-white/10 bg-white/5 text-sidebar-foreground/75 hover:bg-white/10 hover:text-sidebar-foreground aria-expanded:bg-white/10 aria-expanded:text-sidebar-foreground ${onDarkFocus}`;

// Koyu bardaki "kapalı / dikkat" durumundaki düğme (ses kapalı).
export const darkBarButtonWarning =
    `border-rb-amber/45 bg-rb-amber/15 text-rb-amber hover:bg-rb-amber/25 hover:text-rb-amber ${onDarkFocus}`;

// Koyu açılır menü (şube seçici, hesap menüsü).
export const darkMenuContent = 'rounded-xl border border-white/10 bg-sidebar p-2 text-sidebar-foreground shadow-md ring-0';
export const darkMenuItem =
    'min-h-10 gap-2.5 rounded-lg px-2.5 text-body text-sidebar-foreground/85 focus:bg-white/10 focus:text-sidebar-foreground cursor-pointer';
export const darkMenuLabel = 'px-2.5 pb-1 pt-1.5 text-xs font-semibold text-sidebar-foreground/60';

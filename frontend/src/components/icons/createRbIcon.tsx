import { forwardRef, type ReactNode } from 'react';
import type { LucideIcon, LucideProps } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Sophram ikonlarının çizgi kalınlığı (tasarım 1.5; Lucide'nin varsayılanı 2). */
const RB_STROKE_WIDTH = 1.5;

/** aria-*, role ya da title verildiyse ikon erişilebilir sayılır; Lucide'deki kuralın aynısı. */
function hasA11yProp(props: Record<string, unknown>) {
    return Object.keys(props).some(key => key.startsWith('aria-') || key === 'role' || key === 'title');
}

/**
 * Sophram ikon bileşeni üretir. Arayüz lucide-react ile aynıdır (size, color, strokeWidth, absoluteStrokeWidth,
 * className, SVG props, ref); dönen bileşen `LucideIcon` tipine atanabilir, `icon: LucideIcon` alanlarında kullanılır.
 * Dolgu katmanı (`.icon-fill`) rengini --icon-fill, saydamlığını --icon-fill-opacity değişkeninden alır (index.css).
 */
export function createRbIcon(displayName: string, slug: string, body: ReactNode): LucideIcon {
    const Icon = forwardRef<SVGSVGElement, Omit<LucideProps, 'ref'>>(
        ({ color = 'currentColor', size = 24, strokeWidth = RB_STROKE_WIDTH, absoluteStrokeWidth, className, children, ...rest }, ref) => {
            const calculatedStrokeWidth = absoluteStrokeWidth
                ? (Number(strokeWidth) * 24) / Number(size)
                : strokeWidth;
            return (
                <svg
                    ref={ref}
                    xmlns="http://www.w3.org/2000/svg"
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={color}
                    strokeWidth={calculatedStrokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={cn('rb-icon', `rb-icon-${slug}`, className)}
                    {...(!children && !hasA11yProp(rest) && { 'aria-hidden': 'true' as const })}
                    {...rest}
                >
                    {body}
                    {children}
                </svg>
            );
        },
    );
    Icon.displayName = displayName;
    return Icon;
}

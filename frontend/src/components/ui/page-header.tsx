import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
    /** Sayfa başlığı = sol menüdeki ad ("Yemeklerimiz"). */
    title: ReactNode;
    /** Başlığın altında tek satır: sayı ya da kısa açıklama ("12 aktif ürün"). */
    description?: ReactNode;
    /** Sağda eylemler: en fazla bir primary düğme, yanında secondary/ghost. */
    actions?: ReactNode;
    /** Başlığın üstünde küçük üst satır (ör. geri bağlantısı, şube adı). */
    eyebrow?: ReactNode;
    className?: string;
}

// Yönetim ve sahip panelindeki her sayfanın başlığı. Tek görünüm: serif 24 px başlık, 15 px ikincil açıklama.
// Elle "<h1 className="text-2xl font-serif font-bold">" ya da text-[32px] yazmayın.
export function PageHeader({ title, description, actions, eyebrow, className }: PageHeaderProps) {
    return (
        <header className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-3', className)}>
            <div className="min-w-0">
                {eyebrow && <div className="mb-1 text-label text-muted-foreground">{eyebrow}</div>}
                <h1 className="font-serif text-heading font-bold text-foreground">{title}</h1>
                {description && <p className="mt-0.5 text-body text-muted-foreground">{description}</p>}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
    );
}

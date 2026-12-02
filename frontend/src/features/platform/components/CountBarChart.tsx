import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTooltipProps } from '@/lib/chartTheme';

// Tek seriden oluşan sayım grafiği (saatlik / günlük hata). Tek seri: lejant yok, başlık adlandırır.
// Çubuklar yukarıdan aşağı solan tek renk (varsayılan hata kırmızısı); imleç aynı rengin soluk hali.
export default function CountBarChart({ data, height = 200, seriesLabel, ariaLabel, color = 'var(--pf-chart-rose)' }: {
    data: { label: string; tooltipLabel: string; count: number }[];
    height?: number;
    seriesLabel: string;
    ariaLabel: string;
    color?: string;
}) {
    const gradientId = `pf-bar-${useId().replace(/:/g, '')}`;
    return (
        <div role="img" aria-label={ariaLabel} style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -18 }} barCategoryGap={2}>
                    <defs>
                        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.95 }} />
                            <stop offset="100%" style={{ stopColor: color, stopOpacity: 0.55 }} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                    <XAxis
                        dataKey="label"
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                        interval="preserveStartEnd"
                        minTickGap={12}
                    />
                    <YAxis
                        allowDecimals={false}
                        tickLine={false}
                        axisLine={false}
                        width={44}
                        tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                    />
                    <Tooltip
                        {...chartTooltipProps}
                        cursor={{ fill: color, fillOpacity: 0.1 }}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.tooltipLabel ?? ''}
                        formatter={value => [Number(value).toLocaleString('tr-TR'), seriesLabel]}
                    />
                    <Bar dataKey="count" fill={`url(#${gradientId})`} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

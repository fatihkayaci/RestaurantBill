import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartTooltipProps } from '@/lib/chartTheme';

// Tek seriden oluşan sayım grafiği (saatlik / günlük hata). Tek seri: lejant yok, başlık adlandırır.
export default function CountBarChart({ data, height = 200, seriesLabel, ariaLabel }: {
    data: { label: string; tooltipLabel: string; count: number }[];
    height?: number;
    seriesLabel: string;
    ariaLabel: string;
}) {
    return (
        <div role="img" aria-label={ariaLabel} style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -18 }} barCategoryGap={2}>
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
                        cursor={{ fill: 'var(--muted)', opacity: 0.8 }}
                        labelFormatter={(_, payload) => payload?.[0]?.payload?.tooltipLabel ?? ''}
                        formatter={value => [Number(value).toLocaleString('tr-TR'), seriesLabel]}
                    />
                    <Bar dataKey="count" fill="var(--rb-red)" fillOpacity={0.85} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

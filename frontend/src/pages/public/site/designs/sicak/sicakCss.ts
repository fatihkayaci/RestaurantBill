// Sıcak'a özgü küçük CSS (SitePage kökünde basılır, registry `flowCss`). Yalnız [data-site-design=sicak] altında.
// Buğu çizgileri yavaşça yükselip söner; hareket azaltmada durur.
export const SICAK_CSS = `
@keyframes rb-sc-steam {
    0%, 100% { opacity: 0.35; transform: translateY(1.5px); }
    50% { opacity: 1; transform: translateY(-1.5px); }
}
[data-site-design=sicak] .rb-sc-steam {
    animation: rb-sc-steam 3.2s ease-in-out infinite;
    transform-box: fill-box;
}
@media (prefers-reduced-motion: reduce) {
    [data-site-design=sicak] .rb-sc-steam { animation: none; }
}
`;

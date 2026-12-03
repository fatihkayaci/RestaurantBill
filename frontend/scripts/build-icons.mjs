#!/usr/bin/env node
// Sophram ikon setini (SVG) React bileşenlerine çevirir.
//
// Kullanım (frontend klasöründen):
//   node scripts/build-icons.mjs [svg-klasörü]
// Varsayılan kaynak: ../../RestaurantBill-designs/icons/svg (repo dışı tasarım klasörü; tek kaynak gen.py).
// Klasörün bir üstünde lucide-map.json varsa etiket ve Lucide karşılıkları bileşen açıklamasına yazılır.
//
// Çıktı: src/components/icons/generated/*.tsx + index.ts. Bu dosyalar elle düzenlenmez; ikon değişecekse
// tasarım klasöründe gen.py ile SVG'ler yeniden üretilir, ardından bu betik çalıştırılır.
// Betik idempotenttir: aynı girdiyle tekrar çalıştırıldığında çıktı birebir aynı kalır.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.resolve(process.argv[2] ?? path.join(frontendDir, '..', '..', 'RestaurantBill-designs', 'icons', 'svg'));
const outDir = path.join(frontendDir, 'src', 'components', 'icons', 'generated');

if (!existsSync(sourceDir)) {
    console.error(`SVG klasörü bulunamadı: ${sourceDir}`);
    process.exit(1);
}

const HEADER = '// Otomatik üretildi (scripts/build-icons.mjs) — elle düzenleme; değişiklik için betiği yeniden çalıştır.';
const ALLOWED_TAGS = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);

const toPascal = s => s.split(/[-_\s]+/).filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1)).join('');
const toCamel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

function parseAttrs(raw) {
    const attrs = [];
    for (const m of raw.matchAll(/([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g)) attrs.push([m[1], m[2]]);
    return attrs;
}

function styleToObject(style) {
    const parts = style.split(';').map(s => s.trim()).filter(Boolean).map(decl => {
        const i = decl.indexOf(':');
        const key = toCamel(decl.slice(0, i).trim());
        const value = decl.slice(i + 1).trim().replace(/'/g, "\\'");
        return `${key}: '${value}'`;
    });
    return `{{ ${parts.join(', ')} }}`;
}

function attrsToJsx(attrs) {
    return attrs.map(([name, value]) => {
        if (name === 'class') return `className="${value}"`;
        if (name === 'style') return `style=${styleToObject(value)}`;
        return `${toCamel(name)}="${value}"`;
    }).join(' ');
}

/** SVG kökünün içini JSX satırlarına çevirir (iç içe <g> desteklenir). */
function svgToJsx(svg, file) {
    const open = svg.match(/<svg\b[^>]*>/);
    const close = svg.lastIndexOf('</svg>');
    if (!open || close < 0) throw new Error(`${file}: <svg> kökü bulunamadı`);
    const inner = svg.slice(open.index + open[0].length, close);

    const lines = [];
    let depth = 0;
    const indent = () => '    '.repeat(depth + 2);
    for (const m of inner.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
        const [, closing, tag, rawAttrs, selfClosing] = m;
        if (!ALLOWED_TAGS.has(tag)) throw new Error(`${file}: desteklenmeyen öğe <${tag}>`);
        if (closing) {
            depth--;
            lines.push(`${indent()}</${tag}>`);
            continue;
        }
        const attrs = attrsToJsx(parseAttrs(rawAttrs));
        const head = attrs ? `<${tag} ${attrs}` : `<${tag}`;
        if (selfClosing) {
            lines.push(`${indent()}${head} />`);
        } else {
            lines.push(`${indent()}${head}>`);
            depth++;
        }
    }
    if (depth !== 0) throw new Error(`${file}: kapanmamış öğe`);
    return lines;
}

function loadMap() {
    const mapFile = path.join(sourceDir, '..', 'lucide-map.json');
    if (!existsSync(mapFile)) return new Map();
    const entries = JSON.parse(readFileSync(mapFile, 'utf8'));
    return new Map(entries.map(e => [path.basename(e.file, '.svg'), e]));
}

const meta = loadMap();
const files = readdirSync(sourceDir).filter(f => f.endsWith('.svg')).sort();
if (files.length === 0) {
    console.error(`SVG bulunamadı: ${sourceDir}`);
    process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const exports = [];
for (const file of files) {
    const slug = path.basename(file, '.svg');
    const name = `Rb${toPascal(slug)}`;
    const svg = readFileSync(path.join(sourceDir, file), 'utf8');
    const body = svgToJsx(svg, file);
    const info = meta.get(slug);
    const doc = info
        ? `/** ${info.label} (${info.group}). Lucide karşılığı: ${info.replaces.join(', ')}${info.note ? `. Not: ${info.note}` : ''} */`
        : `/** ${slug} */`;

    const content = [
        HEADER,
        `// Kaynak: ${file}`,
        `import { createRbIcon } from '../createRbIcon';`,
        '',
        doc,
        `export const ${name} = createRbIcon('${name}', '${slug}', (`,
        '    <>',
        ...body,
        '    </>',
        '));',
        '',
    ].join('\n');
    writeFileSync(path.join(outDir, `${slug}.tsx`), content);
    exports.push(`export { ${name} } from './${slug}';`);
}

writeFileSync(path.join(outDir, 'index.ts'), [HEADER, ...exports, ''].join('\n'));
console.log(`${files.length} ikon üretildi → ${path.relative(frontendDir, outDir)}`);

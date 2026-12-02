# Sophram tasarım dili

Personel ve yönetim ekranlarının (admin, sahip, kasa, garson, mutfak, kurye) ve giriş/tanıtım sayfalarının tek kural kitabı.
Yeni görünüm yok: mevcut marka dili (sıcak bej zemin, altın vurgu, koyu kahve yazı, DM Sans + Cormorant Garamond başlık) tutarlı hale getirildi.

**Kapsam dışı (dokunma):**
- `/platform` paneli (`pages/platform/**`, `features/platform/**`, `index.css` içindeki `html.platform-ui` bloğu). Kendi çivit dili var.
- Restoran sitesi tasarımları: `pages/public/site/designs/**`, `pages/public/site/elite/**`, `pages/public/site/sicak/**`. Kendi dilleri var.
- Müşteri tarafı (QR menü, paket sipariş, restoran sitesi) renklerini restoranın teması verir: orada `--site-*` değişkenleri kullanılır, bu dosyadaki renk rolleri değil. Yazı ölçeği, dokunma alanı, durumlar ve biçim kuralları orada da geçerli.

Kaynaklar: token'lar `src/index.css`, bileşenler `src/components/ui/`, biçimleyiciler `src/lib/format.ts`, yükleme kancası `src/lib/useLoader.ts`.

---

## 1. Renk rolleri

Açık ve koyu temada aynı sınıf yazılır; değeri tema değiştirir. Hepsi WCAG AA (normal yazı ≥ 4,5:1).

| Rol | Sınıf | Ne için | Açık / koyu kontrast |
|---|---|---|---|
| Zemin | `bg-background` | Sayfa zemini (bej) | — |
| Yüzey | `bg-card` | Kart, pencere, açılır menü, yapışık alt çubuk | — |
| Çukur yüzey | `bg-muted` | Kart içindeki ikincil kutu, görsel yer tutucu, iskelet | — |
| Form alanı | `bg-field` | Input, select, textarea zemini | — |
| Metin | `text-foreground` | Her ana yazı | 14,2 / 15,7 |
| İkincil metin | `text-muted-foreground` | Açıklama, meta, etiket, pasif çip | 6,0 / 6,0 (kartta) |
| Kenar | `border-border` | Kart, ayraç, tablo çizgisi | (dekoratif) |
| Ana vurgu | `bg-primary text-primary-foreground` ya da `<Button variant="primary">` | Ekrandaki TEK ana eylem | 8,0 |
| Vurgu yazısı / bağlantı | `text-rb-gold` | Bağlantı, "Değiştir", "Tümünü gör" | 6,1 / 7,5 |
| Seçili | `bg-selected text-selected-foreground` | Seçili çip, segment, ödeme yöntemi; seçili kartta `border-selected` | 14,2 / 15,7 |
| Tehlike | `rb-red` (`bg-rb-red-bg text-rb-red`, dolu: `bg-rb-red`) | Hata, silme, gecikme | 6,4 / 6,3 |
| Başarı | `rb-green` (dolu düğme: `bg-rb-green-strong`) | Hazır, ödendi, aktif | 5,9 / 7,8 |
| Uyarı | `rb-amber` | Yaklaşan süre, eksik bilgi, "Şu an kapalı" | 5,8 / 9,0 |
| Bilgi | `rb-info` (`bg-rb-info-bg text-rb-info`) | YALNIZ durum rozeti: "Hesap istendi" | 5,6 / 6,3 |
| Odak halkası | `ring-ring` (Button/Input içinde hazır) | Klavye odağı | 5,6 / 8,2 |

Kurallar:
- **Mavi düğme, mavi seçili çip, mavi bağlantı yok.** `rb-accent` eski addır; yeni kodda `rb-info` yazılır ve yalnız bilgi rozetinde kullanılır.
- **Altın = ana eylem.** Bir ekranda en fazla bir altın dolu düğme. Seçili durum altın değil, koyudur (`bg-selected`).
- **Siyah ana düğme yok.** Garsonda da ana eylem altındır. Koyu dolgu yalnız "seçili" demektir.
- Sabit hex (`#F5F0E8`, `bg-white dark:bg-[#26221e]`, `bg-[#FFFDF8]`) yazılmaz. Karşılığı: `bg-background`, `bg-card`, `bg-field`, `bg-muted`.
- Tailwind palet renkleri (`amber-400`, `red-500`, `blue-600`…) yazılmaz; `rb-*` rol renkleri kullanılır.
- `text-rb-text-sub` ve `text-rb-text-muted` yerine `text-muted-foreground` (aynı iş, üç ad vardı).
- Renk tek başına anlam taşımaz: durum etiketinde metin ("Gecikti"), gerekiyorsa ikon da olur.
- Koyu yüzey üstündeki yazı (kenar çubuğu, `bg-foreground`, `bg-selected`, `.rb-on-dark`) için `text-rb-*` sınıfları otomatik parlak tona döner; elle renk seçme.
- Ekrana özel paletler korunur: mutfak `--kitchen-*` (`.kitchen-screen`, `.kitchen-paper`), müşteri `--site-*`.

## 2. Seçili durum (tek görünüm)

| Ne | Bileşen | Seçili görünüm |
|---|---|---|
| Filtre çipi (Tümü, kategori, durum) | `<Chip selected>` | Koyu dolgu (`bg-selected`), açık yazı |
| Tek seçimli segment (Bugün / Hafta / Ay) | `<SegmentedControl>` | Aynı |
| Seçili kart (ödeme yöntemi, masa) | `Card selected` ya da `border-selected bg-selected` | Koyu kenar + halka ya da koyu dolgu |
| Sayfa sekmeleri (Ayarlar, Raporlar) | `Tabs` + `TabsList variant="line"` | Koyu yazı + 2 px koyu alt çizgi |
| Açık/kapalı | `Switch` | Yeşil ray |
| Çoklu işaret (alerjen) | `<Chip size="sm" selected>` + ✓ ikonu | Koyu dolgu |

Yasak: mavi dolu çip (`bg-rb-accent`), altın dolu çip, bej dolu sekme.

## 3. Yazı ölçeği

7 basamak + uzaktan okunan 2 büyük basamak. Alt sınır 12 px. `cn()` bu adların hepsini yazı boyu olarak tanır.

| Sınıf | Boyut / satır | Ne için |
|---|---|---|
| `text-xs` | 12 / 16 | Rozet, ipucu, zaman damgası, alt not |
| `text-label` | 13 / 18 | Meta bilgi, tablo başlığı, küçük düğme, alan altı ipucu/hata |
| `text-body` | 15 / 22 | Gövde metni, liste satırı, düğme, form alanı (masaüstü) |
| `text-title` | 18 / 24 | Kart başlığı, pencere başlığı, öne çıkan fiyat |
| `text-heading` | 24 / 30 | Sayfa başlığı (`font-serif font-bold`, `PageHeader` verir) |
| `text-display` | 32 / 38 | KPI sayısı, büyük toplam (`StatCard` verir) |
| `text-hero` | 40 / 44 | Kasada tahsil edilecek tutar, giriş/tanıtım bölüm başlığı |
| `text-poster` | 40→56 akışkan / 1,05, −0,015em | Tanıtım ana başlığı ve fiyatı, mutfakta "Ray boş", müşteri sayfasında ikincil kapak/rozet |
| `text-billboard` | 48→72 akışkan / 1,0, −0,02em | Müşteri kapak başlığı (paket sipariş, sipariş takibi; telefonda 48) |

**Büyük basamaklar (`poster`, `billboard`)** yalnız üç yerde: tanıtım sayfası, müşteri kapakları (QR/paket/takip/site kapak başlığı) ve uzaktan okunan mutfak ekranı. `clamp()` ile ekran genişliğine göre büyür (poster 375 px'te 40, ~1000 px'te 56; billboard 375 px'te 48, ~1000 px'te 72). **Yönetim, kasa, garson ve kurye ekranlarında yazılmaz**: oradaki en büyük boy `text-hero`. Satır yüksekliği ve harf aralığı sınıfla gelir; dar sütunda `leading-[…]` ile sıkılaştırılabilir.

Eşleme (taşırken):

| Eski | Yeni |
|---|---|
| `text-[8px]`…`text-[12px]`, `text-xs` | `text-xs` (12'nin altı yok) |
| `text-[13px]` | `text-label` |
| `text-[14px]`, `text-sm` | ana metinse `text-body`, ikincil/metaysa `text-label` |
| `text-[15px]`, `text-[16px]`, `text-base` | `text-body` (input'larda telefon için `text-base` kalabilir, `Input` hallediyor) |
| `text-[17px]`…`text-[20px]`, `text-lg`, `text-xl` | `text-title` |
| `text-[22px]`…`text-[26px]`, `text-2xl` | `text-heading` |
| `text-[28px]`…`text-[34px]`, `text-3xl` | `text-display` |
| `text-[36px]` ve üstü, `text-4xl`+ | `text-hero` (tanıtım/müşteri kapağı/mutfakta 48+ ise `text-poster` ya da `text-billboard`) |

- `text-sm` yalnız `components/ui` içindeki yoğun boyutlarda (sm düğme, tablo hücresi) kalır; ekran kodunda yazılmaz.
- Ağırlık: gövde 400, vurgu 500–600, başlık ve sayılar 700. `font-black` yok.
- Sayılar, tutarlar ve saatler `tabular-nums`.
- Serif (Cormorant Garamond) yalnız sayfa başlığı, büyük tutar ve marka anlarında.

## 4. Boşluk, köşe, gölge

**Boşluk** (Tailwind 4 px birimi): `1` 4 · `2` 8 · `3` 12 · `4` 16 · `5` 20 · `6` 24 · `8` 32.
- Sayfa bölümleri arası `space-y-5` (20). Kart içi `p-4` (yoğun liste `p-3`, geniş form `p-5`). Izgara aralığı `gap-4`. Düğme grubu `gap-2`.
- Keyfi değer (`p-[18px]`, `gap-[10px]`) yazılmaz.

**Köşe yarıçapı** (5 değer):

| Sınıf | Px | Ne için |
|---|---|---|
| `rounded-md` | 8 | Kart içindeki küçük öğe, görsel küçük resim |
| `rounded-lg` | 10 | Panel düğmesi, input, select |
| `rounded-xl` | 14 | Kart, dokunmatik düğme, uyarı kutusu, tablo kabı |
| `rounded-2xl` | 16 | Pencere (modal), alt sayfa, boş durum kartı |
| `rounded-full` | — | Rozet, çip, avatar, anahtar |

`rounded-[10px]`, `rounded-[24px]` gibi keyfi değerler yazılmaz; en yakın basamağa yuvarlanır.

**Gölge:** Kartlar gölgesizdir (kenarlık yeter). `shadow-sm`: yapışık üst/alt çubuk. `shadow-md`: açılır menü, popover. `shadow-xl`: pencere. Başka gölge (`shadow-2xl`, `shadow-[…]`) yok. İstisna: masa/sipariş "yanıp sönme" halkaları (`.table-alert-glow`, `.online-order-pulse`).

## 5. Dokunma alanı

- **Garson, kasa, mutfak, kurye ve müşteri ekranlarında her dokunulan öğe en az 44 × 44 px.** Düğme: `size="touch"` (48) ya da `touch-lg` (56); ikon düğmesi `size="icon-touch"` (44); çip `size="touch"` (44); input `size="touch"` (48).
- Yönetim paneli (masaüstü/fare): düğme en az 36 px (`default`), ikon düğmesi 36 (`icon`). Telefonda da açılan panel sayfalarında satır içi ikonlar en az 32 px.
- Bitişik dokunma hedefleri arasında en az 8 px.
- Her etkileşimli öğede görünür odak: Button/Chip/Input'ta hazır. Elle yazılan tıklanabilir yüzeyde `focus-visible:ring-3 focus-visible:ring-ring/50`. `focus:outline-none` tek başına yazılmaz.
- `div onClick` yok; tıklanan şey `<button>` ya da `<Link>`.

## 6. Bileşenler: şunu yazma → bunu kullan

### Düğme — `@/components/ui/button`

```tsx
// YAZMA
<button className="flex items-center gap-1.5 bg-rb-gold hover:opacity-90 text-rb-gold-foreground text-sm font-medium px-4 py-2 rounded-lg">+ Ürün Ekle</button>
<button className="... bg-rb-accent text-rb-accent-foreground">Ödemeyi tamamla</button>
// KULLAN
<Button variant="primary" size="lg"><Plus aria-hidden="true" />Ürün Ekle</Button>
<Button variant="primary" size="touch-lg" loading={saving}>Ödemeyi tamamla</Button>
```

| Varyant | Ne zaman |
|---|---|
| `primary` | Ekranın tek ana eylemi (Kaydet, Ekle, Ödemeyi tamamla, Mutfağa gönder) |
| `secondary` | İkincil eylem (İptal, Düzenle, Filtrele, Tekrar dene) |
| `ghost` | Araç çubuğu, ikon düğmesi, satır içi küçük eylem |
| `destructive` | Listede "Sil" gibi tehlikeli tetik (soluk kırmızı) |
| `danger` | Onay penceresindeki geri alınamaz son adım ("Sil", "Hesabı kapat") |
| `success` | "Servis edildi", "Teslim edildi" gibi onay (ödeme alma `primary`'dir) |
| `link` | Bağlantı görünümlü eylem (altın yazı). Satır içidir: `size` yükseklik/iç boşluk vermez, `h-auto p-0` yazılmaz. Dokunma alanı gerekiyorsa `className="min-h-11 px-3"` |
| `on-dark` | Koyu yüzeydeki (kenar çubuğu, üst bar, `.rb-on-dark`) ikincil düğme: yarı saydam beyaz zemin, altın odak halkası. Koyu barda ana eylem yine `primary` |

`outline`, `default`, `danger-ghost` eski varyantlardır; yeni kodda yazılmaz (platform kullanıyor, silinmedi).

Boyutlar: `sm` 32 · `default` 36 · `lg` 40 (panel formu ve sayfa başlığı) · `touch` 48 · `touch-lg` 56 · `icon` 36 · `icon-lg` 40 · `icon-touch` 44.
- Tür verilmezse `type="button"`. Form gönderen düğmeye `type="submit"` yazın.
- Beklerken `loading` verin (kilitler + döner simge). "Kaydediliyor..." metni isteğe bağlı.
- İkon-yalnız düğmede `aria-label` zorunlu.
- Elle `<button>` yalnız "tıklanabilir yüzey" için: kartın tamamı, tablo satırı, liste öğesi. Onda da `cardVariants({ interactive: true })` ya da ortak sınıf.

### Kart — `@/components/ui/card`

```tsx
// YAZMA
<div className="rounded-xl border border-border bg-card p-4">…</div>
// KULLAN
<Card>…</Card>                         // p-4, gap-3
<Card padding="lg">…</Card>            // p-5 (form kartı)
<Card padding="none" className="overflow-hidden">…</Card>  // tablo kabı
<StatCard label="Bugünkü ciro" value={formatCurrency(x)} hint="dünden +%12" icon={Wallet} tone="success" />
```
- KPI kartı her yerde `StatCard`: zemini her zaman nötr, ton yalnız ikon kutusunda. Renkli zeminli KPI (Kasalar'daki yeşil/mavi/altın) yok.
- Başlık `CardTitle` (18 px), açıklama `CardDescription` (13 px), alt eylemler `CardFooter`.

### Durum etiketi — `@/components/ui/badge`

```tsx
// YAZMA
<span className="px-2 py-0.5 rounded-full text-xs font-bold tracking-wide uppercase bg-rb-green-bg text-rb-green">Aktif</span>
// KULLAN
<Badge variant="success">Aktif</Badge>
<Badge variant="danger">Tükendi</Badge>
<Badge variant="info">Hesap istendi</Badge>
<Badge variant="warning" size="lg">Şu an kapalı</Badge>
```
Varyantlar: `neutral`, `success`, `warning`, `danger`, `info`, `brand`, `busy` (= `orange`: "Dolu" masa, turuncu), `solid` (sayaç). Büyük harf + geniş harf aralığı yazılmaz. Masa durumu: Boş `success`, Dolu `busy`, Rezerve `warning`, Hizmet dışı `neutral`.

### Çip ve segment — `@/components/ui/chip`

```tsx
// YAZMA
<button className={cn("px-4 py-1.5 rounded-full", on ? "bg-rb-accent text-rb-accent-foreground" : "border ...")}>Tümü ({n})</button>
// KULLAN
<Chip selected={on} count={n} onClick={…}>Tümü</Chip>
<SegmentedControl label="Dönem" value={range} onChange={setRange}
  options={[{ value: 'today', label: 'Bugün' }, { value: 'week', label: 'Bu hafta' }]} />
```
- Tek seçimli grup → `SegmentedControl` (radiogroup, ok tuşları). Çok seçimli ya da serbest → `Chip` (aria-pressed).
- Çipin içinde başka düğme gerekiyorsa (düzenle/sil) dış kutuya `chipVariants({ selected })` verin (örnek: `MenuPage` kategori çipleri).
- Personel ekranında `size="touch"`.

### Form — `@/components/ui/input`, `@/components/ui/field`

```tsx
// YAZMA
<label className={labelClass}>Ürün adı</label>
<input className={inputClass} value={name} onChange={…} />
{error && toast.error('Tüm alanları doldurun')}
// KULLAN
<Field label="Ürün adı" error={errors.name} hint="Menüde böyle görünür" required>
  <Input value={name} onChange={…} />
</Field>
<Field label="Kategori"><NativeSelect value={…} onChange={…}>…</NativeSelect></Field>
<Field label="Açıklama"><Textarea rows={3} … /></Field>
```
- `Field` etiketi alana bağlar (`htmlFor`), hatayı alanın altında gösterir, `aria-invalid` ve `aria-describedby` verir.
- Doğrulama yalnız toast ile yapılmaz; hata alanın altında yazılır. Toast yalnız sunucu hatası ya da başarı için.
- Kısa listelerde `NativeSelect` (telefonda sistem seçicisi); uzun/aranabilir listede `ui/select`.
- Tutar ve sayım alanları: `type="text" inputMode="decimal"` (Türkçe virgül "1250,50" çalışsın), `type="number"` değil.
- `inputClass`/`labelClass` (`lib/formStyles`) eski kalıptır; dokunduğunuz formda `Field` + `Input`'a geçin.
- Tutar alanının metni `parseAmount(text)` (`lib/format`) ile sayıya çevrilir; elle `replace(',', '.')` yazılmaz. Boş/geçersizse `null` döner, hatayı alanın altına yazın.

**Seçenek grubu — `FieldGroup`** (`@/components/ui/field`): birden çok denetim tek başlık altında (onay kutusu listesi, radyo kartları, çip seti).

```tsx
// YAZMA
<fieldset className="space-y-2"><legend className="mb-1.5 text-xs font-semibold tracking-widest uppercase text-muted-foreground">Kategoriler</legend>…</fieldset>
// KULLAN
<FieldGroup legend="Kategoriler" className="space-y-2" error={errors.categories}>…</FieldGroup>
```
- `<fieldset>` + `<legend>` verir; başlık `Field` etiketiyle aynı görünür. `hint`/`error` grubun altına yazılır ve gruba bağlanır.
- Tek denetim için `Field`, grup için `FieldGroup`. Elle stillenmiş `<legend>` yazılmaz.

**Tarih — `DateInput`** (`@/components/ui/date-input`):

```tsx
// YAZMA
<input type="date" className={inputClass} value={from} onChange={e => setFrom(e.target.value)} />
// KULLAN
<Field label="Başlangıç"><DateInput size="sm" value={from} max={to} onChange={setFrom} /></Field>
```
- Değer `YYYY-MM-DD` metni. Görünen metin Türkçe (`02.12.2026`); seçim tarayıcının kendi takvimiyle. Boyutlar `Input` ile aynı (`sm` filtre çubuğu, `default`, `touch`).

### Tablo — `@/components/ui/data-table`

Yalnız stil kabı: sıralama, sayfalama, seçim yok. Kenara dayalı durur (`Card padding="none"` ya da `ReportSection flush` içinde).

```tsx
// YAZMA
<div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b"><th className="px-4 py-2 text-xs uppercase …">Şube</th>…
// KULLAN
<DataTable className="min-w-[640px]">
  <DataTableHeader>
    <DataTableHead>Şube</DataTableHead>
    <DataTableHead className="text-right">Ciro</DataTableHead>
  </DataTableHeader>
  <tbody>
    {rows.length === 0 ? <DataTableEmptyRow colSpan={2}>Bu aralıkta satış yok.</DataTableEmptyRow> : rows.map(r => (
      <DataTableRow key={r.id}>
        <DataTableCell className="font-medium text-foreground">{r.name}</DataTableCell>
        <DataTableCell className="text-right">{formatCurrency(r.total)}</DataTableCell>
      </DataTableRow>
    ))}
  </tbody>
</DataTable>
```
- Başlık 13 px ikincil renk (büyük harf yok), gövde 15 px, `tabular-nums` hazır. İlk/son sütun kart kenarıyla hizalı.
- Sayı sütunu sağa yaslı (`text-right`, başlıkta da). Dar ekranda sıkışmasın diye tabloya `min-w-[…]` verin; kap yatay kayar.
- Satır: `variant="default"` (üstüne gelince hafif zemin), `static` (açılır ayrıntı), `total` (kalın üst çizgi, toplam satırı).
- Eylemli boş durum gerekiyorsa (`EmptyState` kartı) `ui/empty-state` `EmptyStateRow`; sakin tek satırlık not için `DataTableEmptyRow`.

### Pencere — `@/components/ui/modal`

```tsx
// YAZMA
<Modal onClose={close} overlayClassName="bg-black/40 backdrop-blur-sm">
  <div className="relative bg-white dark:bg-[#26221e] rounded-2xl shadow-xl w-full max-w-md mx-4 …">
    <div className="… border-b"><ModalTitle className="text-xl font-bold">Ürün Ekle</ModalTitle><button onClick={close}><X/></button></div>
    …
// KULLAN
<Modal onClose={close} dirty={formChanged}>
  <ModalPanel size="md">
    <ModalHeader title="Ürün Ekle" description="…" onClose={close} closeDisabled={saving} />
    <ModalBody>…</ModalBody>            {/* form ise <form className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5"> */}
    <ModalFooter>
      <Button variant="secondary" size="lg" onClick={close}>İptal</Button>
      <Button variant="primary" size="lg" loading={saving} type="submit">Kaydet</Button>
    </ModalFooter>
  </ModalPanel>
</Modal>
```
- **`dirty`**: kaydedilmemiş değişiklik varken dışarı tıklama ve Escape kapatmaz. Form pencerelerinde, ödeme panelinde, sepet/checkout'ta zorunlu. `closeOnOverlay={false}` ise her zaman dışarı tıklamayı kapatır.
- Boyut: `sm` (onay, kısa form) · `md` (varsayılan form) · `lg` · `xl` (geniş liste).
- **Sağdan açılan panel** (masa paneli, ödeme, işlem ayrıntısı): `<Modal variant="sheet" dirty={…}>` + `<ModalPanel variant="sheet" className="w-full md:w-190">`. Tam yükseklik, köşesiz, sağdan kayar; davranış (`dirty`, Escape, odak) aynı. Katman sırası/karartma gerekirse `overlayClassName="z-80 bg-black/60"`. Elle `SHEET_OVERLAY/SHEET_PANEL` sınıfı yazılmaz.
- Kapat düğmesi 44 px ve "Kapat" etiketli (ModalHeader verir).
- Onay ("Silinsin mi?") için `AlertDialog`; son eylem `<Button variant="danger">`. `window.confirm` yok.
- shadcn `Dialog` da kullanılabilir (`DialogContent dirty`); yeni kodda `Modal` tercih edilir.
- Elle `fixed inset-0` pencere yazılmaz (odak tuzağı, Escape, role="dialog" eksik kalıyor).

### Anahtar — `@/components/ui/switch`

`<Switch checked={x} onCheckedChange={setX} label="Satışta" />`. Odak halkası hazır; `buttonClassName` yalnız yerleşim için (`mt-0.5`, `min-h-11 px-2`), içine `focus-visible:…` yazılmaz.

### Onay penceresi — `@/components/ui/alert-dialog`

Başlık `text-title font-semibold`, açıklama `text-body` hazır; `AlertDialogTitle`/`AlertDialogDescription`'a boyut sınıfı yazılmaz. Son adım `AlertDialogAction variant="danger"`; personel ekranından açılıyorsa düğmeler `size="touch"`.

### Personel bildirimi — `@/lib/staffAlerts`

`notifyStaff({ id, title, tone, action })`. Tonlar: `gold` (varsayılan), `red`, `green`, `info` (hesap isteği, garson çağrısı, rezervasyon), `orange`. Görünüm `index.css` `.staff-alert`: başlık 18, metin 15, eylem düğmesi 44 px, düğme yazısı türün `-foreground` token'ı.

### Sayfa başlığı — `@/components/ui/page-header`

```tsx
// YAZMA
<div className="flex …"><div><h1 className="text-2xl font-serif font-bold">Yemeklerimiz</h1><p className="text-sm text-muted-foreground">12 aktif ürün</p></div><button …>+ Ürün Ekle</button></div>
// KULLAN
<PageHeader title="Yemeklerimiz" description="12 aktif ürün"
  actions={<Button variant="primary" size="lg"><Plus aria-hidden="true" />Ürün Ekle</Button>} />
```
- Başlık = sol menüdeki ad. `text-[32px]` başlık yok.

### Durumlar: yükleniyor / hata / boş / veri — `@/components/ui/query-state`

**Hata asla boş durum gibi görünmez.** İstek başarısızsa "Henüz yemek yok", "0 ₺", "Masa boş" yazılmaz.

```tsx
// YAZMA
useEffect(() => { service.getAll().then(setItems).catch(console.error).finally(() => setLoaded(true)); }, []);
{!loaded ? null : items.length === 0 ? <EmptyState …/> : <List/>}
// KULLAN
const load = useLoader(async () => { setItems(await service.getAll()); });   // @/lib/useLoader
<QueryState
  state={load}
  errorTitle="Menü yüklenemedi"
  isEmpty={items.length === 0}
  empty={<EmptyState icon={…} title="Henüz yemek yok" action={…} />}
  loading={<SkeletonCards count={8} className="grid … gap-4" cardClassName="h-72" />}
>
  {() => <List items={items} />}
</QueryState>
```
- `useLoader(fn, key?)`: `key` değişince (şube, tarih aralığı) yeniden yükler; `load.reload()` "Tekrar dene" ve elle yenileme için.
- Yükleniyor: sayfanın şekline benzeyen iskelet (`SkeletonCards`, `SkeletonList`, `Skeleton`). Boş ekran ya da "Yükleniyor..." yazısı değil.
- Veri ekrandayken yenileme hatası: veri kalır, üstte `InlineError` şeridi (QueryState otomatik).
- Bölüm bazında hata (ör. kasada özet kartları): o bölümde `InlineError` + `onRetry`.
- **Dokunmatik ekranda `size="touch"`**: `PageError`, `InlineError` ve `QueryState` aynı prop'u alır. Garson, kasa, kurye ve müşteri ekranında "Tekrar dene" 44–48 px olur; panelde varsayılan (PageError 40, InlineError 32 px). Yerel "dokunmatik hata şeridi" kopyası yazılmaz.
- Boş durum: `EmptyState` (eklenecek bir şey varsa eylem düğmesiyle), filtre boşsa `SearchEmptyState`.
- Veri gelmeden "0", "Tümü (0)" gibi sayılar gösterilmez; sayaçları `load.status === 'ready'` iken çizin.

## 7. Biçimler (Türkçe) — `@/lib/format`

| Ne | Fonksiyon | Örnek |
|---|---|---|
| Para (kuruşsuz) | `formatCurrency(x)` | `1.250 ₺` |
| Para (kuruşlu) | `formatCurrency(x, 2)` | `1.250,50 ₺` |
| Fiyat (küsurat varsa göster) | `` `${formatPrice(x)} ₺` `` | `35,50 ₺`, `1.120 ₺` |
| Yüzde değişim | `formatPercentChange(x)` | `+%12,5` |
| Tarih | `formatDate(d)` | `02.12.2026` |
| Uzun tarih | `formatDateLong(d)` | `2 Aralık 2026` |
| Kısa gün | `formatDateShort(d)` | `2 Ara Çar` |
| Gün adıyla tarih | `formatDateWeekday(d)` | `14 Kasım Cumartesi` |
| Grafik ekseni günü | `formatDayShort(d)` | `02 Ara` |
| Gün ve ay (yılsız) | `formatDayMonth(d)` | `14 Kasım` |
| Gün ve ay, sayısal (bildirim) | `formatDayMonth(d, { numeric: true })` | `20.11` |
| Ay adı | `formatMonth(d)` | `Kasım` |
| Kısa ay adı (gün çipi) | `formatMonthShort(d)` | `Ara` |
| Gün adı | `formatWeekday(d)` | `Salı` |
| Kısa gün adı (gün çipi) | `formatWeekdayShort(d)` | `Çar` |
| Rezervasyon özet satırı | `` `${formatWeekday(d)}, ${formatDayMonth(d)}` `` | `Cuma, 14 Kasım` |
| Sayı (adet, yorum sayısı) | `formatNumber(n)` | `1.284` |
| Puan, sabit ondalık | `formatNumber(n, 1)` | `4,7` |
| Saat | `formatTime(d)` | `14:05` |
| Tarih + saat | `formatDateTime(d)` | `02.12.2026 14:05` |
| Geçen süre | `formatMinutes(dk)`, `formatElapsed(iso)` | `7 dk`, `1 sa 5 dk`, `2 gün 3 sa` |
| Tutar okuma (girdi → sayı) | `parseAmount(text)` | `"1.250,50"` → `1250.5`, `""` → `null` |

- Para: tutar önce, simge sonra, arada bölünmez boşluk (`1.250 ₺`). `₺1.250` ya da `1250 TL` yazılmaz.
- Elle `toLocaleDateString` / `toLocaleTimeString` / `toLocaleString` / `new Intl.DateTimeFormat` yazılmaz; `formatDate(d).slice(…)` gibi kesme de yapılmaz; gereken biçim yoksa `lib/format`'a eklenmesi istenir.
- Tarih fonksiyonları ISO metni, `Date` ya da zaman damgası alır. `"2026-11-14"` gibi yalnız tarih yerel gün sayılır (elle `split('-')` + `new Date(y, m-1, d)` gerekmez).
- `<input type="date">` yerine `DateInput` (tarayıcı ABD biçimi gösterebiliyor).
- `parseAmount` kuralı: virgül varsa ondalık odur, noktalar binlik (`1.250,50`). Virgül yoksa nokta yalnız üçlü gruplarda binliktir (`1.250` → 1250, `12.500.000`); aksi halde ondalık (`1250.5`, `1.25`, `0.500` → 0,5). Boşluk yok sayılır; negatif, harf, birden çok virgül → `null`. Sonuç kuruşa yuvarlanır.
- Sayılar `tabular-nums`.

## 8. Dil ve metin

- Düğme metni fiil: "Kaydet", "Ödemeyi tamamla", "Mutfağa gönder". Ünlem yok.
- Aynı şeyin tek adı: menüdeki ad = sayfa başlığı. "Gün sonu" (Z raporu değil).
- Hata metni sakin ve yol gösterir: "Menü yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin."
- Büyük harfli etiket yalnız form etiketinde (`Field` verir); rozet ve düğmede yok.

---

## 9. Taşıma planı

Ortak temel hazır: `components/ui/*`, `lib/useLoader.ts`, `lib/format.ts`, `index.css` token'ları.

**Bitenler (2 Aralık 2026):** A2 Şube yönetimi, B Sahip ve raporlar, C Kasa, D Garson ve ortak düzeltmeler:
- `page-state` yeni ölçek/token'larda; `PageError`/`InlineError`/`QueryState` `size="touch"` (garsonun `TouchInlineError` kopyası kaldırıldı).
- `EmptyState` ölçekte; `.table-alert-glow[data-glow="bill"]` → `rb-info`.
- `lib/format`: `formatDateWeekday`, `formatDayShort`, `formatWeekday`, `parseAmount` (kasa/vardiya/kasalar ekranlarının yerel ayrıştırıcıları ve rapor/rezervasyon ekranlarındaki elle `Intl.DateTimeFormat` sabitleri kaldırıldı).
- Yeni ortak bileşenler: `DateInput` (raporlardan taşındı), `FieldGroup`, `DataTable` (raporların `thClass/tdClass/trClass` kalıbı).
- `paymentTone` `admin` tonunun kontrol ve adım boyları 44 px.

**Bitenler (2 Aralık 2026, ikinci tur):** A1 Menü ve masalar, E Mutfak, F Kurye, G Giriş ve tanıtım, H1 Müşteri: QR ve paket, H2 Müşteri: site ve rezervasyon, I Kabuk ve uyarılar. Ardından ortak son düzeltmeler:
- Yazı ölçeğine `text-poster` ve `text-billboard` (tanıtım, müşteri kapağı, mutfak); 40'a indirilen başlıklar bunlarla eski boylarına yakın döndü.
- `lib/format`: `formatDayMonth` (+ `numeric`), `formatMonth`, `formatMonthShort`, `formatWeekdayShort`, `formatNumber`.
- `Badge variant="busy"` (= `orange`), `Modal`/`ModalPanel variant="sheet"`, `Button variant="on-dark"`; `link` varyantı boyuttan bağımsız.
- `Switch` varsayılan odak halkası; `AlertDialog` başlık/açıklama ölçekte.
- `.staff-alert` düğmesi 44 px, yazılar ölçekte, renkler token; `staffAlerts` `accent` tonu → `info`.

Örnek taşınmış ekranlar: A1/A2/B/C/D/E/F/G/H1/H2/I gruplarının dosyaları.

**Sürüyor:** A3 Ayarlar ve site editörü.

### Paralel çalışma kuralları

1. **Ortak dosyalar dondurulmuş:** `src/components/ui/**`, `src/lib/**`, `src/index.css`, `DESIGN.md`. Grup agent'ları bunları değiştirmez. Eksik bir bileşen ya da varyant gerekiyorsa raporuna yazar; geçici olarak kendi grubunun içinde yerel bir bileşen yapar.
2. Her agent yalnız kendi grubunun dosyalarına dokunur. Başka grubun dosyasındaki sorunu raporuna not eder.
3. Davranış değişmez: yalnız görünüm, durum ayrımı (yükleniyor/hata/boş) ve erişilebilirlik. Menü yapısı (sol menü) değişmez.
4. Commit yok; her agent sonunda `npx tsc -p tsconfig.app.json --noEmit` ve `pnpm lint` çalıştırır.

### Gruplar ve dosya sınırları

Sayılar `grep` ile (2 Aralık 2026, `platform` ve site tasarımları hariç). `button` = elle `<button>`, `Button` = ortak bileşen, `hex` = sabit renk kodu, `px` = `text-[Npx]`, `tw` = `text-xs/sm/base/lg/xl/2xl…`, `mavi` = `rb-accent`, `köşe` = `rounded-[Npx]`.

Aşağıdaki sayılar taşıma öncesi döküm; biten gruplar yalnız kayıt için duruyor.

| Grup | Dosyalar | Dosya | button | Button | hex | px | tw | mavi | köşe | İş |
|---|---|---|---|---|---|---|---|---|---|---|
| ~~A1 Menü ve masalar~~ (bitti) | `pages/admin/MenuPage.tsx` (kalanı), `SetMenusPage.tsx`, `TablesPage.tsx`, `pages/admin/components/{MenuOrderPanel,CategoryAvailabilityModal,TableOrderPanel}.tsx`, `features/{products,categories,setMenus,stockImages,tables,orders}/**`, `components/dnd/**` | 38 | 102 | 16 | 18 | 12 | 253 | 45 | 12 | Orta |
| ~~A2 Şube yönetimi~~ (bitti) | `pages/admin/{StaffPage,CashRegistersPage,ShiftsPage,ProfilePage,ContactMessagesPage,ReservationsPage,OnlineOrdersPage,Layout}.tsx`, `pages/admin/components/{CloseShiftModal,LateCountModal,ShiftDetailModal,StartShiftModal}.tsx`, `features/{delivery,customerSite,regions,users,contactMessages}/**` | 51 | 109 | 5 | 6 | 20 | 365 | 46 | 18 | Büyük |
| **A3 Ayarlar ve site editörü** (sürüyor) | `pages/admin/SettingsPage.tsx`, `pages/admin/settings/**`, `pages/admin/site/**`, `pages/admin/components/{BlockedPhonesTab,DeliveryZonesTab,IbanSettingsCard,QrFeaturesCard}.tsx` | 28 | 120 | 4 | 183 | 51 | 239 | 5 | 33 | Büyük (hex'lerin çoğu site önizleme renkleri; önizlemede `--site-*` kalır) |
| ~~B Sahip ve raporlar~~ (bitti) | `pages/owner/**`, `pages/shared/**`, `pages/reports/**`, `features/{stats,reports,branches,auditLogs,companies,dataManagement}/**`, `components/dashboard/**` | 54 | 54 | 2 | 4 | 11 | 372 | 48 | 7 | Orta |
| ~~C Kasa~~ (bitti) | `pages/cashier/**`, `features/cashier/**` | 22 | 42 | 3 | 5 | 7 | 207 | 22 | 0 | Orta (ödeme paneli örnek olarak yapıldı) |
| ~~D Garson~~ (bitti) | `pages/waiter/**` | 28 | 66 | 0 | 9 | 81 | 120 | 16 | 10 | Orta |
| ~~E Mutfak~~ (bitti) | `pages/kitchen/**` | 6 | 7 | 0 | 11 | 0 | 37 | 2 | 0 | Küçük (`--kitchen-*` korunur) |
| ~~F Kurye~~ (bitti) | `pages/courier/**`, `features/courier/**` | 4 | 10 | 0 | 0 | 16 | 35 | 13 | 6 | Küçük |
| ~~G Giriş ve tanıtım~~ (bitti) | `pages/{LoginPage,PhoneVerificationPage,AccountClosingPage}.tsx`, `pages/landing/**`, `pages/legal/**`, `features/auth/**`, `components/layout/{PublicNav,PublicFooter,LegalPageLayout}.tsx` | 14 | 14 | 3 | 88 | 79 | 48 | 4 | 9 | Orta |
| ~~H1 Müşteri: QR ve paket~~ (bitti) | `pages/public/{qrMenu,table,delivery,components}/**`, `pages/public/{TableOrderPage,DeliveryOrderPage,DeliveryOrderRoute,DeliveryTrackingPage,ClosedRestaurantGate,NotFoundPage}.tsx`, `pages/public/{customerTheme,useTable*}.ts` | 39 | 96 | 0 | 35 | 218 | 211 | 1 | 42 | Büyük (renk `--site-*`; yazı ölçeği, 44 px, durumlar) |
| ~~H2 Müşteri: site ve rezervasyon~~ (bitti) | `pages/public/site/*` (yalnız klasörün kök dosyaları), `pages/public/Restaurant*.tsx`, `pages/public/Reservation*.tsx`, `pages/public/{reservationCalendar,reservationTone}.ts` | 41 | 55 | 0 | 534 | 233 | 224 | 16 | 118 | Büyük (hex'lerin çoğu `siteTheme.ts` palet tanımı: dokunma) |
| ~~I Kabuk ve uyarılar~~ (bitti) | `components/layout/**` (Public*/Legal* hariç), `components/{ErrorBoundary,PrivateRoute,OwnerCompanyRoute,ThemeTransition}.tsx`, `App.tsx` | 25 | 29 | 0 | 15 | 10 | 69 | 9 | 13 | Küçük–orta (menü yapısı değişmez; yalnız renk, düğme, uyarı pencereleri) |
| Dokunulmaz | `pages/platform/**`, `features/platform/**`, `pages/public/site/{designs,elite,sicak}/**` | | | | | | | | | — |
| **Toplam (taşınacak)** | | 406 | 732 | 42 | 927 | 843 | 2302 | 227 | 269 | |

Öncelik sırası: A2, C, D, B, ardından A1, G, H1, H2, E, F, I bitti. Sürüyor: A3.

### Gruplara özel notlar

- ~~A1~~ (bitti): MenuPage'de kalan: kategori/KDV satırındaki küçük düğmeler (`p-1.5` → `Button size="icon"`), satır içi `<select>` → `NativeSelect size="sm"`, ürün formu alanları → `Field` + `Input`, `MenuPage`/`CategoryAvailabilityModal` legend'leri → `FieldGroup`, "Yeni" bitiş tarihi `toLocaleDateString` → `formatDateLong`. Masalar'daki mavi seçili çip → `Chip`; `TablesPage` `clockTime` → `formatTime`.
- ~~A2~~ (bitti): `StaffPage`, `CashRegistersPage`: `loaded` + `.catch(console.error)` → `useLoader` + `QueryState`. Kasalar KPI'ları → `StatCard`. `ContactMessagesPage` `window.confirm` → `AlertDialog`. Rol adı "Admin" → "Yönetici". `OnlineOrdersBoard` rozet süresi `formatMinutes` ile (gün biçimi artık hazır).
- **A3** (sürüyor): Ayarlar sekmeleri → `Tabs variant="line"`; telefon taşması (`-mx-4 px-4 sm:-mx-6 sm:px-6`). "Gün Sonu Saati 00:00:00" → `formatTime`/`HH:mm`. Yeni kaydet çubuğu `SettingsSaveBar` (başka oturumda eklendi) korunur, özelliği değişmez; içindeki elle düğmeler ortak `Button`'a geçer. `RestaurantInfoTab.tsx` (`useEffect(() => { load(); }, [load])`) lint uyarısı `react-hooks/set-state-in-effect` düzeltilir (`useLoader`'a geçmek yeterli). `DeliveryZonesTab` tablosu → `DataTable`; `ReservationRulesForm` legend → `FieldGroup`; `editorModel.ts` ve `BlockedPhonesTab.tsx` içindeki elle tarih/saat biçimleri → `formatTime`/`formatDateShort`.
- ~~B~~ (bitti): `useReportTabData` hata durumu ekle → sekmede `QueryState` ya da `InlineError`. Tarih alanlarına "Başlangıç/Bitiş" etiketi (`Field`). Genel Bakış ve Online siparişler `text-[32px]` başlık → `PageHeader`. KPI'lar `StatCard`.
- ~~C~~ (bitti): `DashboardPage` yükleniyor iskeleti + bölüm hataları (`InlineError`). Ödeme paneli kabuğu (`DashboardPage` içindeki `fixed div`) → `Modal dirty` (bölme/indirim hazırlığı kaybolmasın). "Z Raporu" → "Gün sonu özeti". `EndShiftModal` sayım alanı `inputMode="decimal"`, kapat 44 px.
- ~~D~~ (bitti): `TableWorkspace` yükleme hatası → "Sipariş yüklenemedi · Tekrar dene" (`InlineError`/`PageError`), "Masa boş" yalnız gerçekten boşsa. Garsonun siyah ana düğmesi (`bg-foreground` ana eylem) → `Button variant="primary"`; koyu dolgu yalnız seçili için. `bg-[#F5F0E8]` → `bg-background`. `text-[Npx]` → ölçek.
- ~~E~~ (bitti): `--kitchen-*` ve `.kitchen-paper` korunur. Yalnız düğmeler `Button size="touch"`, kalan hex'ler token'a. Hata/yükleme durumlarında `size="touch"`.
- ~~F~~ (bitti): Kuryedeki mavi ana düğme/seçili → `primary` / `bg-selected`. Elle saat biçimi → `formatTime`; hata durumları `size="touch"`.
- ~~G~~ (bitti): Giriş formu doğrulaması alan altında (`Field error`). Koyu tanıtım bloklarında `.rb-on-dark` korunur.
- ~~H1/H2~~ (bitti): Renkler `--site-*` (restoran teması); `bg-rb-*`/app token'larına çevirmeyin. Odak: yazı en az 12 px, dokunma 44 px, `focus-visible`, yükleniyor/hata/boş ayrımı, dış tıklamayla kapanan dolu formlar (`Modal dirty`). Elle `toLocaleDateString/TimeString` → `formatTime`, `formatDateWeekday`, `formatWeekday` (`reservationCalendar.ts`, `ReservationFlow.tsx`, `DeliveryOrderPage`…; `siteTheme.ts` palet dosyası hariç).
- ~~I~~ (bitti): `OrderRequestAlerts` `amber-400`/`red-500` → `rb-amber`/`rb-red`. `HeaderStatCounter` etiketleri büyük harf + geniş aralık (`uppercase tracking-…`): büyük harf yalnız form etiketinde (§8), normal yazıma çevrilir. Toast düğmeleri 44 px (ortak düzeltmede yapıldı). Mobil çekmecede `inert` + Escape. Sol menü yapısına dokunma.

### Taşırken kontrol listesi (her dosya)

- [ ] Elle `<button>` → `<Button variant size>`; ikon-yalnızsa `aria-label`. Tıklanabilir kart/satır `<button>` kalabilir ama odak halkalı.
- [ ] Ekranda en fazla bir `primary`. Mavi (`rb-accent`) düğme/çip/bağlantı kalmadı; bilgi rozeti `rb-info`.
- [ ] Seçili durum: `Chip` / `SegmentedControl` / `bg-selected`.
- [ ] Sabit hex ve `bg-white dark:bg-[#…]` → `bg-card` / `bg-background` / `bg-field` / `bg-muted`. Tailwind palet renkleri → `rb-*`.
- [ ] `text-[Npx]` ve `text-sm/base/lg/xl/2xl` → ölçek (eşleme tablosu §3). 12 px altı kalmadı. `poster`/`billboard` yalnız tanıtım, müşteri kapağı, mutfak.
- [ ] `rounded-[Npx]` → `md/lg/xl/2xl/full`. Keyfi gölge → kurala uygun.
- [ ] Kart → `Card`, KPI → `StatCard`, durum → `Badge`, başlık → `PageHeader`.
- [ ] Pencere → `Modal` + `ModalPanel/Header/Body/Footer`; form penceresinde `dirty`. Onay → `AlertDialog` + `danger`. `window.confirm` ve elle `fixed inset-0` yok.
- [ ] Veri yükleyen her ekran: yükleniyor (iskelet) / hata + Tekrar dene / boş / veri ayrı. `.catch(console.error)` ile yutulan hata kalmadı; hata "0 ₺" ya da "Henüz … yok" göstermiyor.
- [ ] Form: `Field` (bağlı etiket, alan altı hata), seçenek grubu `FieldGroup`, tarih `DateInput`, tutar alanı `inputMode="decimal"` + `parseAmount`.
- [ ] Tablo → `DataTable` + `DataTableHeader/Head/Row/Cell`.
- [ ] Para/tarih/süre `lib/format` ile; elle `toLocale…` ve `new Intl.DateTimeFormat` yok.
- [ ] Dokunmatik ekranda `PageError`/`InlineError`/`QueryState` `size="touch"`.
- [ ] Personel/müşteri ekranında dokunma hedefleri ≥ 44 px.
- [ ] Açık ve koyu temada bakıldı (sağ üstteki tema anahtarı).
- [ ] `npx tsc -p tsconfig.app.json --noEmit` ve `pnpm lint` temiz.

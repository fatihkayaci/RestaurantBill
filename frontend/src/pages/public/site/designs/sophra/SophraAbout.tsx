import { Link } from 'react-router-dom';
import { canReserveOnline, type PublicSite, type SiteTeamMember } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { SitePage } from '../../SiteFrame';
import { RESERVATION_PATH, hasAboutPage, serif, sinceYear } from '../../siteParts';
import { initials } from '../../siteTheme';
import { aboutStats } from '../../aboutStats';
import { hoursLine, restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, EmptySlot, ExternalHint, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editTarget, useSiteEdit } from '../../siteEditContext';
import { TEAM_LIST, TEAM_SAMPLES, useTeam } from '../../team';
import { TeamEditorNote, TeamIntro, TeamName, TeamNote, TeamPhoto, TeamRole, TeamSample, TeamTitle } from '../../teamParts';
import type { DesignPageProps } from '../registry';
import { mobileActions } from './sophraActions';
import { ArrowGlyph, CalendarGlyph, LeafSprig, MenuGlyph, SpIcon } from './SophraIcons';
import { valueIcon } from './iconKinds';
import { SOPHRA_CSS, spButton, spCard, spEyebrow, spTitle, spWrap } from './sophraParts';
import { SophraEmpty, SophraPageHero, spHeroLead, spSectionY } from './SophraPageParts';

// Sophra · Hakkımızda. Ana sayfanın diliyle: (1) koyu sayfa kapağı ("Hikâyemiz", slogan ya da ad, giriş; kapak
// fotoğrafı). (2) Hikâye: solda hikâye fotoğrafı, sağda ad ve hikâyenin tamamı, altında ustanın sözü (tırnaklı kart).
// (3) Rakamlar: koyu bantta yalnız gerçek veriden (yıl, ürün, kapasite, Google puanı). (4) Usta kartı + "Değişmeyenlerimiz"
// (simgeli değer kartları). (5) Ekibimiz: portre kartları. (6) Yolculuğumuz: açık bantta zaman çizelgesi. (7) Koyu davet
// kartı. Verisi olmayan bölüm çizilmez; düzenleyicide alanlar ortak sayfadaki gibi yerinde yazılır.

export default function SophraAbout({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const empty = !hasAboutPage(site) && !showEmpty;
    return (
        <SitePage site={site} current="hakkimizda" mobileActions={mobileActions(site)}>
            <style>{SOPHRA_CSS}</style>
            <main className="flex flex-1 flex-col">
                <Hero site={site} />
                {empty ? <SophraEmpty label="Hakkımızda" text="Hakkımızda yazısı henüz eklenmedi." /> : (
                    <>
                        <Story site={site} />
                        <Stats site={site} />
                        <FounderAndValues site={site} />
                        <Team site={site} />
                        <Journey site={site} />
                        <Invitation site={site} />
                    </>
                )}
            </main>
        </SitePage>
    );
}

// ── 1. Kapak ────────────────────────────────────────────────────────────────────────────────────

function Hero({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    const name = restaurantName(site);
    return (
        <SophraPageHero id="sp-hk-baslik" eyebrow="Hakkımızda"
            title={<EditableText field="storyTitle" value={c.storyTitle} fallback={name} placeholder="Slogan yazın" />}
            lead={(c.tagline || edit?.showEmpty) && <EditableText as="p" field="tagline" value={c.tagline} placeholder="Kısa giriş yazın" className={spHeroLead} />}
            photo={c.aboutHeroUrl || c.coverImageUrl} target="photo:hero-hakkimizda" label="Hakkımızda kapağı"
            ownPhoto={Boolean(c.aboutHeroUrl)} emptyHint="+ Hakkımızda kapağı seç" />
    );
}

// ── 2. Hikâye ───────────────────────────────────────────────────────────────────────────────────

function Story({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const name = restaurantName(site);
    const hasStory = Boolean(c.about) || showEmpty;
    const hasQuote = Boolean(c.founderQuote) || showEmpty;
    const photo = c.aboutImageUrl || c.galleryImageUrls[0] || '';
    const withPhoto = Boolean(photo) || showEmpty;
    const place = [[site.district, site.openAddress].filter(Boolean).join(', '), hoursLine(site)].filter(Boolean).join('. ');

    return (
        <section aria-labelledby="sp-hk-hikaye" className={cn('relative overflow-hidden', spSectionY)}>
            <LeafSprig className="pointer-events-none absolute -right-8 top-6 hidden w-[200px] text-[var(--site-border-mid)] lg:block" />
            <div className={cn(spWrap, 'relative grid items-start gap-8 sm:gap-10', withPhoto && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16')}>
                {photo ? (
                    <EditableBlock target="photo:about" label="Hikâye fotoğrafı" chip="Fotoğrafı değiştir" className="rounded-[24px] lg:sticky lg:top-28">
                        <div className="relative">
                            <img src={photo} alt="" loading="lazy" className="block aspect-[4/3] w-full rounded-[24px] object-cover lg:aspect-[4/5]" />
                            {photo.includes('/shared/stock/') && <StockImageLabel className="bottom-auto right-3 top-3" />}
                        </div>
                    </EditableBlock>
                ) : <EmptySlot target="photo:about" title="+ Hikâye fotoğrafı ekle" className="aspect-[4/3]" />}

                <div className={cn('flex min-w-0 flex-col items-start gap-5', !withPhoto && 'mx-auto max-w-[760px]')}>
                    <EditableBlock target="year" label="Kuruluş yılı" className="rounded-full">
                        <p className={spEyebrow}>{c.foundedYear ? `Hikâyemiz · ${sinceYear(c.foundedYear)}` : 'Hikâyemiz'}</p>
                    </EditableBlock>
                    <h2 id="sp-hk-hikaye" className={spTitle}>{hasStory ? name : 'Bizi menümüzden tanıyın.'}</h2>
                    {hasStory ? (
                        <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                            className="m-0 max-w-[62ch] whitespace-pre-line text-[17px] leading-[1.75] text-[var(--site-sub)] sm:text-[18px]" />
                    ) : (
                        <>
                            {place && <p className="m-0 text-[17px] leading-relaxed text-[var(--site-sub)]">{place}.</p>}
                            <Link to="/menu" className={spButton.accent}><MenuGlyph className="h-[18px] w-[18px]" />Menüyü gör</Link>
                        </>
                    )}
                    {hasQuote && (
                        <figure className={cn(spCard, 'm-0 mt-3 flex w-full flex-col gap-4 p-6 sm:p-8')}>
                            <span aria-hidden="true" className={cn(serif, 'h-6 text-[64px] leading-[0.8] text-[var(--site-accent-text)]')}>“</span>
                            <blockquote className={cn(serif, 'm-0 text-balance text-[24px] leading-[1.3] sm:text-[30px]')}>
                                <EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />
                            </blockquote>
                            {(c.founderName || c.founderTitle || edit) && (
                                <figcaption className="text-[15px]">
                                    {edit ? (
                                        <>
                                            <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="font-bold" />,{' '}
                                            <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" className="text-[var(--site-sub)]" />
                                        </>
                                    ) : (
                                        <>
                                            {c.founderName && <span className="font-bold">{c.founderName}</span>}
                                            {c.founderTitle && <span className="text-[var(--site-sub)]">{c.founderName ? ', ' : ''}{c.founderTitle}</span>}
                                        </>
                                    )}
                                </figcaption>
                            )}
                        </figure>
                    )}
                </div>
            </div>
        </section>
    );
}

// ── 3. Rakamlar ─────────────────────────────────────────────────────────────────────────────────

function Stats({ site }: { site: PublicSite }) {
    const facts = aboutStats(site);
    if (facts.length === 0) return null;
    // Hücreler arası ince çizgi: zemin çizgi renginde, hücreler 1 px aralıklı. Tek kalan son hücre telefonda tam genişlik.
    const cols = ({ 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4' } as Record<number, string>)[facts.length];
    return (
        <section aria-label="Rakamlarla biz" className="pb-14 sm:pb-20">
            <div className={spWrap}>
                <dl className={cn('m-0 grid gap-px overflow-hidden rounded-[24px] bg-[var(--site-paper-line-strong)]', cols)}>
                    {facts.map((f, i) => {
                        const cell = (
                            <div className="flex h-full flex-col-reverse justify-end gap-2 px-5 py-7 sm:px-8 sm:py-9">
                                <dt className="text-[15px] text-[var(--site-on-paper-sub)]">{f.label}</dt>
                                <dd className={cn(serif, 'm-0 text-[44px] leading-none tabular-nums text-[var(--site-mustard-text)] sm:text-[56px]')}>{f.value}</dd>
                            </div>
                        );
                        return (
                            <div key={f.key} className={cn('min-w-0 bg-[var(--site-paper)] text-[var(--site-on-paper)]', facts.length === 3 && i === 2 && 'col-span-2 sm:col-span-1')}>
                                {f.wrap ? f.wrap(cell) : cell}
                            </div>
                        );
                    })}
                </dl>
            </div>
        </section>
    );
}

// ── 4. Usta + değerler ──────────────────────────────────────────────────────────────────────────

function FounderAndValues({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const showFounder = Boolean(c.founderName) || showEmpty;
    const showValues = c.values.length > 0 || showEmpty;
    if (!showFounder && !showValues) return null;
    const photoT = editTarget(edit, 'photo:founder', 'Usta portresi');
    const iconBox = 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--site-alt)] text-[var(--site-accent-text)]';

    return (
        <section aria-label="Ustamız ve değerlerimiz" className="bg-[var(--site-alt)] py-14 sm:py-20">
            <div className={cn(spWrap, 'grid items-start gap-8 lg:gap-12', showFounder && showValues && 'lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]')}>
                {showFounder && (
                    <article aria-labelledby="sp-hk-usta" className={cn(spCard, 'flex flex-col overflow-hidden')}>
                        {c.founderPhotoUrl ? (
                            <div className="relative">
                                <img src={c.founderPhotoUrl} alt={c.founderName} {...photoT} className={cn('block aspect-[4/3] w-full object-cover', photoT.className)} />
                                {c.founderPhotoUrl.includes('/shared/stock/') && <StockImageLabel className="bottom-auto right-3 top-3" />}
                            </div>
                        ) : edit ? (
                            <div className="p-5 pb-0"><EmptySlot target="photo:founder" title="+ Portre ekle" className="aspect-[4/3]" /></div>
                        ) : (
                            <div aria-hidden="true" className="flex aspect-[16/10] items-center justify-center bg-[var(--site-paper)]">
                                <span className={cn(serif, 'flex h-[120px] w-[120px] items-center justify-center rounded-full border border-[var(--site-mustard-text)] text-[52px] text-[var(--site-mustard-text)]')}>
                                    {initials(c.founderName)}
                                </span>
                            </div>
                        )}
                        <div className="flex flex-col gap-2 p-6 sm:p-7">
                            <p className={spEyebrow}>Mutfağın başında</p>
                            <EditableText as="h2" id="sp-hk-usta" field="founderName" value={c.founderName} placeholder="Ustanın adı"
                                className={cn(serif, 'm-0 break-words text-[32px] leading-[1.05] sm:text-[36px]')} />
                            {(c.founderTitle || showEmpty) && (
                                <EditableText as="p" field="founderTitle" value={c.founderTitle} placeholder="Unvanı"
                                    className="m-0 text-[16px] leading-relaxed text-[var(--site-sub)]" />
                            )}
                        </div>
                    </article>
                )}
                {showValues && (
                    <div className="flex min-w-0 flex-col gap-6">
                        <h2 id="sp-hk-degerler" className={spTitle}>Değişmeyenlerimiz</h2>
                        <ol className={cn('m-0 grid list-none gap-3 p-0 sm:grid-cols-2 sm:gap-4', !showFounder && 'lg:grid-cols-3')}>
                            {c.values.map((v, i) => (
                                <li key={i} className="min-w-0">
                                    <ListCard list="values" index={i} count={c.values.length} label="Değer" className="h-full rounded-[20px]">
                                        <div className={cn(spCard, 'flex h-full flex-col gap-4 p-5 sm:p-6')}>
                                            <div className="flex items-center justify-between gap-3">
                                                <span aria-hidden="true" className={iconBox}><SpIcon kind={valueIcon(v.title)} /></span>
                                                <span aria-hidden="true" className={cn(serif, 'text-[28px] leading-none text-[var(--site-border-mid)]')}>{String(i + 1).padStart(2, '0')}</span>
                                            </div>
                                            <div className="flex flex-col gap-1.5">
                                                <EditableText as="h3" field={`value:${i}:title`} value={v.title} placeholder="Başlık"
                                                    className={cn(serif, 'm-0 break-words text-[24px] leading-[1.15]')} />
                                                {(v.text || edit) && (
                                                    <EditableText as="p" field={`value:${i}:text`} value={v.text} placeholder="Tek cümle"
                                                        className="m-0 text-[15px] leading-relaxed text-[var(--site-sub)]" />
                                                )}
                                            </div>
                                        </div>
                                    </ListCard>
                                </li>
                            ))}
                        </ol>
                        <AddCard list="values" label="Değer ekle (ör. Taze malzeme, her sabah)" count={c.values.length} max={SITE_LIMITS.value.max} />
                    </div>
                )}
            </div>
        </section>
    );
}

// ── 5. Ekibimiz ─────────────────────────────────────────────────────────────────────────────────

function Team({ site }: { site: PublicSite }) {
    const team = useTeam(site);
    if (!team) return null;
    const { members, empty, canAdd } = team;
    return (
        <section aria-labelledby="sp-hk-ekip" className={spSectionY}>
            <div className={cn(spWrap, 'flex flex-col gap-8 sm:gap-10')}>
                <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
                    <div className="flex max-w-[640px] flex-col gap-3">
                        <p className={spEyebrow}>Ekibimiz</p>
                        <TeamTitle site={site} id="sp-hk-ekip" fallback="Sofranın arkasındakiler." className={spTitle} />
                    </div>
                    <div className="flex max-w-[420px] flex-col gap-2">
                        <TeamEditorNote team={team} />
                        <TeamIntro site={site} fallback="Mutfaktan salona, her gün sizi ağırlayanlar." className="m-0 text-[16px] leading-relaxed text-[var(--site-sub)]" />
                    </div>
                </div>
                <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
                    {members.map((m, i) => (
                        <li key={m.id} className="min-w-0">
                            <ListCard list={TEAM_LIST} index={i} count={members.length} label="Ekip üyesi" className="h-full rounded-[20px]">
                                <TeamCard member={m} />
                            </ListCard>
                        </li>
                    ))}
                    {canAdd && (
                        <li className="min-w-0">
                            <AddCard list={TEAM_LIST} label="Ekip üyesi ekle" count={members.length} max={SITE_LIMITS.teamMember.max}
                                hint={empty ? 'Ad, rol, fotoğraf' : `en fazla ${SITE_LIMITS.teamMember.max}`} className="h-full min-h-[260px]" />
                        </li>
                    )}
                    {empty && TEAM_SAMPLES.map((m, i) => (
                        <li key={m.id} className="hidden min-w-0 md:block">
                            <TeamSample index={i}><TeamCard member={m} /></TeamSample>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

function TeamCard({ member }: { member: SiteTeamMember }) {
    return (
        <div className={cn(spCard, 'flex h-full flex-col overflow-hidden')}>
            <TeamPhoto member={member} className="aspect-[4/5] rounded-none"
                initialsClassName={cn(serif, 'bg-[var(--site-alt)] text-[48px] text-[var(--site-accent-text)] sm:text-[64px]')} />
            <div className="flex min-w-0 flex-col gap-1 p-4 sm:p-5">
                <TeamName member={member} className={cn(serif, 'm-0 break-words text-[20px] leading-tight sm:text-[24px]')} />
                <TeamRole member={member} className="text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--site-accent-text)] sm:text-[13px]" />
                <TeamNote member={member} className="m-0 mt-1 text-[14px] leading-snug text-[var(--site-sub)]" />
            </div>
        </div>
    );
}

// ── 6. Yolculuğumuz ─────────────────────────────────────────────────────────────────────────────

function Journey({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const milestones = site.site.milestones;
    // Sitede en az 2 durak olunca görünür; düzenleyicide eklenebilsin diye boşken de.
    if (!(milestones.length >= 2 || (edit && (milestones.length > 0 || showEmpty)))) return null;
    return (
        <section aria-labelledby="sp-hk-yol" className={cn('bg-[var(--site-alt)]', spSectionY)}>
            <div className={cn(spWrap, 'flex flex-col gap-8 sm:gap-10')}>
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h2 id="sp-hk-yol" className={spTitle}>Yolculuğumuz</h2>
                    {edit && milestones.length < 2 && <span className="text-[14px] text-[var(--site-sub)]">En az 2 olunca görünür.</span>}
                </div>
                {/* Telefonda dikey çizgi üstünde duraklar, geniş ekranda yatay. */}
                <ol className="m-0 grid list-none grid-cols-1 gap-0 p-0 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
                    {milestones.map((m, i) => {
                        const last = i === milestones.length - 1;
                        return (
                            <li key={i} className="relative min-w-0 pb-8 pl-10 md:pb-0 md:pl-0 md:pr-6">
                                {!last && <span aria-hidden="true" className="absolute left-[7px] top-2 h-full w-px bg-[var(--site-border-mid)] md:left-0 md:top-[7px] md:h-px md:w-full" />}
                                <span aria-hidden="true" className={cn('absolute left-0 top-1 h-[15px] w-[15px] rounded-full border-2 md:top-0',
                                    last ? 'border-[var(--site-accent)] bg-[var(--site-accent)]' : 'border-[var(--site-paper)] bg-[var(--site-bg)]')} />
                                <ListCard list="milestones" index={i} count={milestones.length} label="Kilometre taşı" className="h-full rounded-none">
                                    <div className="flex flex-col gap-2 md:pt-8">
                                        <EditableText field={`milestone:${i}:year`} value={m.year ? String(m.year) : ''} placeholder="Yıl"
                                            className={cn(serif, 'text-[36px] leading-none tabular-nums text-[var(--site-accent-text)]')} />
                                        <EditableText as="p" field={`milestone:${i}:text`} value={m.text} placeholder="Ne oldu?"
                                            className="m-0 max-w-[36ch] text-[16px] leading-relaxed text-[var(--site-sub)]" />
                                    </div>
                                </ListCard>
                            </li>
                        );
                    })}
                </ol>
                {edit && milestones.length < SITE_LIMITS.milestone.max && (
                    <AddCard list="milestones" label="Kilometre taşı ekle" count={milestones.length} max={SITE_LIMITS.milestone.max} />
                )}
            </div>
        </section>
    );
}

// ── 7. Davet ────────────────────────────────────────────────────────────────────────────────────

function Invitation({ site }: { site: PublicSite }) {
    const canReserve = canReserveOnline(site);
    return (
        <ExternalHint source="reservation">
            <section aria-labelledby="sp-hk-davet" className={spSectionY}>
                <div className={spWrap}>
                    <div className="relative flex flex-col gap-6 overflow-hidden rounded-[28px] bg-[var(--site-paper)] px-6 py-10 text-[var(--site-on-paper)] sm:px-12 sm:py-14 lg:flex-row lg:items-center lg:justify-between">
                        <div className="relative flex max-w-[620px] flex-col gap-3">
                            <h2 id="sp-hk-davet" className={cn(serif, 'm-0 text-balance text-[34px] leading-[1.08] sm:text-[44px]')}>Hikâyemizin bir parçası olun.</h2>
                            <p className="m-0 text-[17px] leading-relaxed text-[var(--site-on-paper-sub)]">Sofranızı hazırlayalım; bir akşam bekleriz.</p>
                        </div>
                        <div className="relative flex flex-col gap-3 sm:flex-row">
                            {canReserve && <Link to={RESERVATION_PATH} className={spButton.light}><CalendarGlyph className="h-[18px] w-[18px]" />Rezervasyon yap</Link>}
                            <Link to="/menu" className={canReserve ? spButton.ghost : spButton.light}>Menüyü incele<ArrowGlyph /></Link>
                        </div>
                    </div>
                </div>
            </section>
        </ExternalHint>
    );
}

import type { PublicSite, SiteTeamMember } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { PageEmpty, SitePage } from '../../SiteFrame';
import { hasAboutPage, serif, sinceYear } from '../../siteParts';
import { initials, resolveFont } from '../../siteTheme';
import { aboutStats } from '../../aboutStats';
import { restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, EmptySlot, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editTarget, useSiteEdit } from '../../siteEditContext';
import type { DesignPageProps } from '../registry';
import { TEAM_LIST, TEAM_SAMPLES, isSoloLast, useTeam } from '../../team';
import { TeamEditorNote, TeamIntro, TeamName, TeamNote, TeamPhoto, TeamRole, TeamSample, TeamTitle } from '../../teamParts';
import { InviteBand, ScHeading, ScallopPlate, SteamMark, Wave } from './SicakBits';
import { nameStyle, scDark, scDisplay, scNarrow, scWrap } from './sicakUi';

// Sıcak Hakkımızda: bir ev mutfağının hikâyesi.
// (1) Kapak (şeftali, altı dalga): solda başlık (hikâye başlığı ya da ad), "… beri" ve kısa giriş; sağda dantel kenarlı
//     tabakta kapak fotoğrafı. (2) Hikâye: dar sütun, ilk satır koyu. (3) Ustanın sözü: koyu "ocak" bant (iki yanı
//     dalga), büyük alıntı. (4) Usta: dantel tabakta portre. (5) "Mutfaktakiler" (ekip): dantel tabaklı portreler.
// (6) "Mutfağımızın usulü" (değerler): kesik çizgili tarif kartları, numaralı. (7) "Defterimizden" (yıllar): kesik
//     çizgili defter satırları. (8) Rakamlar küçük tabaklarda. (9) "Sofranız hazır" bandı.

export default function SicakAbout({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    if (!hasAboutPage(site) && !showEmpty) {
        return (
            <SitePage site={site} current="hakkimizda">
                <main className="flex flex-1 flex-col">
                    <Hero site={site} />
                    <PageEmpty text="Hakkımızda yazısı henüz eklenmedi." />
                </main>
            </SitePage>
        );
    }
    return (
        <SitePage site={site} current="hakkimizda">
            <main className="flex flex-1 flex-col">
                <Hero site={site} />
                <StoryText site={site} />
                <Quote site={site} />
                <Founder site={site} />
                <Team site={site} />
                <Values site={site} />
                <Journey site={site} />
                <Facts site={site} />
                <InviteBand site={site} title="Hikâyenin devamı sofrada." />
            </main>
        </SitePage>
    );
}

function Hero({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const title = c.storyTitle || restaurantName(site);
    const photo = c.aboutHeroUrl || c.aboutImageUrl || c.coverImageUrl;
    const charWidth = resolveFont(c.font, 'sicak').charWidth.bold;
    return (
        <section aria-labelledby="sc-hk" className="bg-[var(--site-cover-bg)] text-[var(--site-on-cover)]">
            <div className={cn(scWrap, 'grid items-center gap-10 pb-10 pt-10 sm:pt-14 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:pb-14')}>
                <div className="@container flex min-w-0 flex-col items-start gap-5">
                    <p className="m-0 inline-flex items-center gap-2 text-[15px] font-bold text-[var(--site-accent-text)]">
                        <SteamMark className="h-6 w-6" />Hakkımızda
                    </p>
                    {edit ? (
                        <EditableText as="h1" id="sc-hk" field="storyTitle" value={c.storyTitle} fallback={title} placeholder="Slogan yazın"
                            className={cn(scDisplay, 'w-full text-[44px] sm:text-[64px]')} />
                    ) : (
                        // Cümle gibi uzun başlık sabit iri boyda; kısa ad kapsayıcıya sığacak kadar büyür.
                        title.split(/\s+/).length > 3
                            ? <h1 id="sc-hk" className={cn(scDisplay, 'w-full text-balance text-[40px] sm:text-[54px] lg:text-[64px]')}>{title}</h1>
                            : <h1 id="sc-hk" className={cn(scDisplay, 'w-full text-balance')} style={nameStyle(title, charWidth, { max: 88 })}>{title}</h1>
                    )}
                    {c.foundedYear && (
                        <EditableBlock target="year" label="Kuruluş yılı" className="rounded-[14px]">
                            <p className="m-0 inline-flex min-h-10 items-center rounded-[14px] bg-[var(--site-accent)] px-4 text-[16px] font-bold text-[var(--site-on-accent)]">{sinceYear(c.foundedYear)}</p>
                        </EditableBlock>
                    )}
                    {(c.tagline || showEmpty) && (
                        <EditableText as="p" field="tagline" value={c.tagline} placeholder="Kısa giriş yazın"
                            className="m-0 max-w-[44ch] text-[18px] leading-relaxed text-[var(--site-sub)] sm:text-[20px]" />
                    )}
                </div>
                <div className="mx-auto w-full max-w-[420px]">
                    <EditableBlock target="photo:hero-hakkimizda" label="Hakkımızda kapağı" chip="Fotoğrafı değiştir" className="rounded-full">
                        <ScallopPlate image={photo} stock={photo.includes('/shared/stock/')} drawing="pot" eager className="w-full -rotate-[4deg]" />
                    </EditableBlock>
                    {edit && !photo && <p className="m-0 mt-2 text-center text-[14px] font-semibold">+ Hakkımızda kapağı seç</p>}
                </div>
            </div>
            <Wave top="var(--site-cover-bg)" bottom="var(--site-bg)" />
        </section>
    );
}

function StoryText({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.about && !edit?.showEmpty) return null;
    return (
        <section aria-label="Hikâyemiz" className={cn(scNarrow, 'py-12 sm:py-16')}>
            <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                className="m-0 whitespace-pre-line text-[18px] leading-[1.85] text-[var(--site-sub)] first-line:font-semibold first-line:text-[var(--site-text)] sm:text-[19px]" />
        </section>
    );
}

function Quote({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.founderQuote && !edit?.showEmpty) return null;
    return (
        <figure className="m-0">
            <Wave top="var(--site-bg)" bottom="var(--site-paper)" />
            <div className={cn(scDark, 'px-4 py-12 sm:px-8 sm:py-16')}>
                <div className="mx-auto flex max-w-[900px] flex-col items-center gap-6 text-center">
                    <SteamMark tone="light" className="h-12 w-12" />
                    <blockquote className={cn(serif, 'm-0 text-balance text-[28px] leading-[1.25] sm:text-[40px]')}>
                        “<EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />”
                    </blockquote>
                    {(c.founderName || edit) && (
                        <figcaption className="text-[15px] text-[var(--site-on-paper-sub)]">
                            <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="font-bold text-[var(--site-on-paper)]" />
                            {(c.founderTitle || edit) && <>, <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" /></>}
                        </figcaption>
                    )}
                </div>
            </div>
            <Wave top="var(--site-paper)" bottom="var(--site-bg)" flip />
        </figure>
    );
}

function Founder({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.founderName && !edit?.showEmpty) return null;
    const photoT = editTarget(edit, 'photo:founder', 'Usta portresi');
    return (
        <section aria-labelledby="sc-usta" className={cn(scWrap, 'flex flex-col items-center gap-6 py-14 text-center sm:flex-row sm:gap-10 sm:py-20 sm:text-left')}>
            <div className="w-[220px] shrink-0 sm:w-[260px]">
                {c.founderPhotoUrl ? (
                    <span {...photoT} className={cn('block', photoT.className)}>
                        <ScallopPlate image={c.founderPhotoUrl} alt={c.founderName} stock={c.founderPhotoUrl.includes('/shared/stock/')} className="w-full" />
                    </span>
                ) : edit ? (
                    <EmptySlot target="photo:founder" title="+ Portre ekle" className="aspect-square rounded-full bg-[var(--site-card)]" />
                ) : (
                    <ScallopPlate blank className="w-full">
                        <span aria-hidden="true" className={cn(serif, 'absolute inset-0 flex items-center justify-center text-[76px] text-[var(--site-accent-text)]')}>{initials(c.founderName)}</span>
                    </ScallopPlate>
                )}
            </div>
            <div className="flex min-w-0 flex-col gap-3">
                <p className="m-0 text-[15px] font-bold text-[var(--site-accent-text)]">Mutfağın başında</p>
                <EditableText as="h2" id="sc-usta" field="founderName" value={c.founderName} placeholder="Ustanın adı"
                    className={cn(scDisplay, 'text-[40px] sm:text-[54px]')} />
                {(c.founderTitle || edit?.showEmpty) && (
                    <EditableText as="p" field="founderTitle" value={c.founderTitle} placeholder="Unvanı"
                        className="m-0 text-[18px] font-semibold text-[var(--site-sub)]" />
                )}
            </div>
        </section>
    );
}

function Team({ site }: { site: PublicSite }) {
    const team = useTeam(site);
    if (!team) return null;
    const { members, empty, canAdd } = team;
    const cells = members.length + (canAdd ? 1 : 0);
    const addHint = empty ? 'Ad, rol, fotoğraf' : `en fazla ${SITE_LIMITS.teamMember.max}`;
    return (
        <section aria-labelledby="sc-ekip" className="bg-[var(--site-alt)]">
            <Wave top="var(--site-bg)" bottom="var(--site-alt)" />
            <div className={cn(scWrap, 'flex flex-col gap-10 py-12 sm:py-16')}>
                <ScHeading id="sc-ekip" kicker="Ekibimiz" title={<TeamTitle site={site} as="span" fallback="Mutfaktakiler" accentClassName="not-italic" />}
                    note={<TeamIntro site={site} as="span" fallback="Ocağı yakan, çayı demleyen, sizi kapıda karşılayanlar." />}
                    aside={<TeamEditorNote team={team} />} />
                <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 sm:gap-x-6 md:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
                    {members.map((m, i) => (
                        <li key={m.id} className={cn('min-w-0', isSoloLast(i, cells) && 'max-md:col-span-2')}>
                            <ListCard list={TEAM_LIST} index={i} count={members.length} label="Ekip üyesi" className="h-full rounded-[24px]">
                                <SicakMember member={m} solo={isSoloLast(i, cells)} />
                            </ListCard>
                        </li>
                    ))}
                    {canAdd && (
                        <li className={cn('min-w-0', isSoloLast(members.length, cells) && 'max-md:col-span-2')}>
                            <AddCard list={TEAM_LIST} label="Ekip üyesi ekle" count={members.length} max={SITE_LIMITS.teamMember.max}
                                hint={addHint} className="h-full min-h-[220px] rounded-[24px] bg-[var(--site-card)]" />
                        </li>
                    )}
                    {empty && TEAM_SAMPLES.map((m, i) => (
                        <li key={m.id} className="hidden min-w-0 md:block">
                            <TeamSample index={i}><SicakMember member={m} solo={false} /></TeamSample>
                        </li>
                    ))}
                </ul>
            </div>
            <Wave top="var(--site-alt)" bottom="var(--site-bg)" flip />
        </section>
    );
}

function SicakMember({ member, solo }: { member: SiteTeamMember; solo: boolean }) {
    return (
        <div className="flex h-full flex-col items-center gap-2 text-center">
            <ScallopPlate blank size="sm" className={cn('mb-2', solo ? 'w-1/2 md:w-[86%]' : 'w-[86%]')}>
                <span className="absolute inset-[10%] overflow-hidden rounded-full">
                    <TeamPhoto member={member} className="h-full w-full rounded-full"
                        initialsClassName={cn(serif, 'text-[40px] text-[var(--site-accent-text)] sm:text-[54px]')} />
                </span>
            </ScallopPlate>
            <TeamName member={member} className={cn(serif, 'm-0 break-words text-[21px] leading-[1.1] sm:text-[24px]')} />
            <TeamRole member={member} className="text-[14px] font-semibold text-[var(--site-accent-text)] sm:text-[15px]" />
            <TeamNote member={member} className="m-0 text-[14px] leading-relaxed text-[var(--site-sub)] sm:text-[15px]" />
        </div>
    );
}

function Values({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const values = site.site.values;
    if (values.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="sc-usul" className={cn(scWrap, 'flex flex-col gap-10 py-14 sm:py-20')}>
            <ScHeading id="sc-usul" kicker="Tarif defteri" title="Mutfağımızın usulü" />
            <ul className="m-0 grid list-none gap-5 p-0 md:grid-cols-2">
                {values.map((v, i) => (
                    <li key={i} className="min-w-0">
                        <ListCard list="values" index={i} count={values.length} label="Değer" className="h-full rounded-[22px]">
                            <div className={cn('flex h-full items-start gap-4 rounded-[22px] border-2 border-dashed border-[color-mix(in_srgb,var(--site-accent)_45%,var(--site-card))] bg-[var(--site-card)] p-6 sm:p-7',
                                i % 2 === 0 ? 'md:-rotate-[0.6deg]' : 'md:rotate-[0.6deg]')}>
                                <span aria-hidden="true" className={cn(serif, 'flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--site-alt)] text-[22px] tabular-nums text-[var(--site-accent-text)]')}>{i + 1}</span>
                                <div className="flex min-w-0 flex-col gap-1.5">
                                    <EditableText as="h3" field={`value:${i}:title`} value={v.title} placeholder="Başlık"
                                        className={cn(serif, 'm-0 break-words text-[23px] leading-[1.15]')} />
                                    {(v.text || edit) && (
                                        <EditableText as="p" field={`value:${i}:text`} value={v.text} placeholder="Tek cümle"
                                            className="m-0 text-base leading-relaxed text-[var(--site-sub)]" />
                                    )}
                                </div>
                            </div>
                        </ListCard>
                    </li>
                ))}
            </ul>
            <AddCard list="values" label="Değer ekle" count={values.length} max={SITE_LIMITS.value.max} className="bg-[var(--site-card)]" />
        </section>
    );
}

/** "Defterimizden": kesik çizgili defter sayfası; her yıl solda vurgu renginde, yanında ne olduğu. */
function Journey({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const milestones = site.site.milestones;
    if (!(milestones.length >= 2 || (edit && (milestones.length > 0 || edit.showEmpty)))) return null;
    return (
        <section aria-labelledby="sc-yil" className={cn(scNarrow, 'flex flex-col gap-8 pb-14 sm:pb-20')}>
            <ScHeading id="sc-yil" kicker="Yıllar içinde" title="Defterimizden" note={edit && milestones.length < 2 ? 'En az 2 olunca görünür.' : undefined} />
            <ol className="m-0 flex list-none flex-col rounded-[24px] bg-[var(--site-card)] p-0 px-5 shadow-[inset_0_0_0_1px_var(--site-border)] sm:px-8">
                {milestones.map((m, i) => (
                    <li key={i} className="border-b border-dashed border-[var(--site-border-mid)] last:border-b-0">
                        <ListCard list="milestones" index={i} count={milestones.length} label="Kilometre taşı" className="rounded-[16px]">
                            <div className="flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:gap-6">
                                <EditableText field={`milestone:${i}:year`} value={m.year ? String(m.year) : ''} placeholder="Yıl"
                                    className={cn(serif, 'w-[90px] shrink-0 text-[28px] leading-none tabular-nums text-[var(--site-accent-text)]')} />
                                <EditableText as="p" field={`milestone:${i}:text`} value={m.text} placeholder="Ne oldu?"
                                    className="m-0 text-[17px] leading-relaxed" />
                            </div>
                        </ListCard>
                    </li>
                ))}
            </ol>
            {edit && <AddCard list="milestones" label="Kilometre taşı ekle" count={milestones.length} max={SITE_LIMITS.milestone.max} />}
        </section>
    );
}

/** Rakamlar küçük dantel tabaklarda. Yalnız gerçek veriden (aboutStats). */
function Facts({ site }: { site: PublicSite }) {
    const facts = aboutStats(site);
    if (facts.length === 0) return null;
    return (
        <section aria-label="Rakamlarla" className={cn(scWrap, 'pb-16 sm:pb-24')}>
            <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-8 sm:flex sm:flex-wrap sm:justify-center sm:gap-12">
                {facts.map(f => {
                    const node = (
                        <div className="flex flex-col-reverse items-center gap-3 text-center">
                            <dt className="text-[15px] font-semibold text-[var(--site-sub)]">{f.label.charAt(0).toLocaleUpperCase('tr-TR') + f.label.slice(1)}</dt>
                            <dd className="m-0">
                                <ScallopPlate blank size="sm" className="w-[132px] sm:w-[150px]">
                                    <span className={cn(serif, 'absolute inset-0 flex items-center justify-center text-[38px] leading-none tabular-nums text-[var(--site-accent-text)] sm:text-[44px]')}>{f.value}</span>
                                </ScallopPlate>
                            </dd>
                        </div>
                    );
                    return <div key={f.key}>{f.wrap ? f.wrap(node) : node}</div>;
                })}
            </dl>
        </section>
    );
}

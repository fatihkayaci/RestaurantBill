import type { PublicSite, SiteTeamMember } from '@/features/customerSite/types';
import { cn } from '@/lib/utils';
import { StockImageLabel } from '../../../components/StockImageLabel';
import { PageEmpty, SitePage } from '../../SiteFrame';
import { hasAboutPage, serif, sinceYear } from '../../siteParts';
import { initials } from '../../siteTheme';
import { aboutStats } from '../../aboutStats';
import { restaurantName } from '../../useSite';
import { AddCard, EditableBlock, EditableText, EmptySlot, ListCard } from '../../siteEdit';
import { SITE_LIMITS, editTarget, useSiteEdit } from '../../siteEditContext';
import { TEAM_LIST, TEAM_SAMPLES, isSoloLast, useTeam } from '../../team';
import { TeamEditorNote, TeamIntro, TeamName, TeamNote, TeamPhoto, TeamRole, TeamSample, TeamTitle } from '../../teamParts';
import type { DesignPageProps } from '../registry';
import { Burst, CallBento, PosterHero } from './RenkliBits';
import { RK_CYCLE, rkGap, rkLabel, rkPoster, rkRound, rkRoundSm, rkTitle, rkTone, rkToneAccent, rkToneSub, rkWrap, type RkTone } from './renkliParts';

// "Renkli ve sıcak" Hakkımızda: lokantanın duvarındaki AFİŞLER, kutu kutu.
// (1) Afiş: kapak renginde hikâye başlığı (yoksa ad), kısa giriş, kuruluş yılı patlama rozeti; Hakkımızda kapağı varsa
//     yanında blok. (2) Usta bentosu: portre bloğu (yoksa hardal zeminde baş harfler), ad + unvan bloğu (menü kutusu
//     rengi), ustanın sözü (hardal, büyük tırnak). (3) Ekip: renkli zeminli portre kartları. (4) Hikâye metni krem blokta,
//     iki sütun. (5) Rakamlar renk renk bloklarda dev sayı. (6) Değerler: etiket başlıklı renkli bloklar.
// (7) Yıllar: yıl etiketleri yan yana bilet şeridinde (telefonda alt alta). (8) Bento çağrı bandı.

export default function RenkliAbout({ site }: DesignPageProps) {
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
                <Founder site={site} />
                <StoryText site={site} />
                <Facts site={site} />
                <Team site={site} />
                <Values site={site} />
                <Journey site={site} />
                <CallBento site={site} title="Sofraya buyurun" />
            </main>
        </SitePage>
    );
}

function Hero({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const title = c.storyTitle || restaurantName(site);
    // Uzun hikâye başlığı (cümle) küçülür; kısa slogan afiş boyunda.
    const titleCls = cn(rkPoster, 'text-balance', title.length > 26 ? 'text-[42px] sm:text-[60px] lg:text-[72px]' : 'text-[52px] sm:text-[84px] lg:text-[104px]');
    return (
        <PosterHero id="rk-hk" kicker="Hakkımızda"
            heading={edit
                ? <EditableText as="h1" id="rk-hk" field="storyTitle" value={c.storyTitle} fallback={title} placeholder="Slogan yazın" className={titleCls} />
                : <h1 id="rk-hk" className={titleCls}>{title}</h1>}
            lead={(c.tagline || showEmpty) ? <EditableText as="p" field="tagline" value={c.tagline} placeholder="Kısa giriş yazın" className="m-0" /> : undefined}
            aside={c.foundedYear ? (
                <EditableBlock target="year" label="Kuruluş yılı" className="rounded-full">
                    <Burst tone="mustard" tilt={12} className="h-[100px] w-[100px] sm:h-[132px] sm:w-[132px]">
                        <span className={cn(serif, 'text-[24px] tabular-nums sm:text-[32px]')}>{c.foundedYear}</span>
                        <span className="text-[12px] font-extrabold sm:text-[14px]">{sinceYear(c.foundedYear).slice(String(c.foundedYear).length)}</span>
                    </Burst>
                </EditableBlock>
            ) : undefined}
            photo={{ url: c.aboutHeroUrl || undefined, target: 'photo:hero-hakkimizda', label: 'Hakkımızda kapağı', emptyHint: '+ Hakkımızda kapağı seç' }} />
    );
}

function Founder({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    if (!c.founderName && !c.founderQuote && !showEmpty) return null;
    const photoT = editTarget(edit, 'photo:founder', 'Usta portresi');
    const hasQuote = Boolean(c.founderQuote || showEmpty);
    return (
        <section aria-labelledby="rk-usta" className={cn(rkWrap, 'pt-10 sm:pt-14')}>
            <div className={cn('grid', rkGap, 'md:grid-cols-12')}>
                <div className="relative min-w-0 md:col-span-5 lg:col-span-4">
                    {c.founderPhotoUrl ? (
                        <div className={cn('relative h-full overflow-hidden', rkRound)}>
                            <img src={c.founderPhotoUrl} alt={c.founderName} {...photoT} className={cn('block aspect-[4/5] h-full w-full object-cover', rkRound, photoT.className)} />
                            {c.founderPhotoUrl.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                        </div>
                    ) : edit ? (
                        <EmptySlot target="photo:founder" title="+ Portre ekle" className={cn('aspect-[4/5] bg-[var(--site-card)]', rkRound)} />
                    ) : (
                        <span aria-hidden="true" className={cn(serif, 'rk-dots flex aspect-[4/5] h-full w-full items-center justify-center text-[120px] leading-none', rkRound, rkTone.mustard)}>
                            {initials(c.founderName || restaurantName(site))}
                        </span>
                    )}
                </div>
                <div className={cn('grid min-w-0', rkGap, 'md:col-span-7 lg:col-span-8', hasQuote && 'lg:grid-cols-2')}>
                    <div className={cn('rk-on-color flex flex-col justify-end gap-3 p-6 sm:p-8', rkRound, rkTone.menu)}>
                        <p className={cn('m-0', rkLabel, rkToneAccent.menu)}>Ustamız</p>
                        <EditableText as="h2" id="rk-usta" field="founderName" value={c.founderName} placeholder="Ustanın adı"
                            className={cn(rkPoster, 'text-[48px] sm:text-[64px]')} />
                        {(c.founderTitle || showEmpty) && (
                            <EditableText as="p" field="founderTitle" value={c.founderTitle} placeholder="Unvanı"
                                className={cn('m-0 text-[18px] font-bold leading-snug', rkToneSub.menu)} />
                        )}
                    </div>
                    {hasQuote && (
                        <figure className={cn('relative m-0 flex flex-col justify-center p-6 sm:p-8', rkRound, rkTone.mustard)}>
                            <span aria-hidden="true" className={cn(serif, 'absolute right-5 top-0 text-[120px] leading-none opacity-25')}>“</span>
                            <blockquote className={cn(serif, 'relative m-0 text-[28px] leading-[1.05] sm:text-[36px]')}>
                                <EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />
                            </blockquote>
                        </figure>
                    )}
                </div>
            </div>
        </section>
    );
}

function StoryText({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.about && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="rk-hikaye" className={cn(rkWrap, 'pt-10 sm:pt-14')}>
            <div className={cn('flex flex-col gap-6 p-6 sm:p-10 lg:p-14', rkRound, rkTone.card)}>
                <h2 id="rk-hikaye" className={rkTitle}>Bizim hikâyemiz</h2>
                <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                    className={cn('m-0 max-w-[68ch] whitespace-pre-line text-[18px] leading-[1.75] text-[var(--site-text)] lg:max-w-none lg:columns-2 lg:gap-14')} />
            </div>
        </section>
    );
}

/** Rakamlar: renk renk bloklarda dev sayı (yalnız gerçek veriden; aboutStats). */
function Facts({ site }: { site: PublicSite }) {
    const facts = aboutStats(site);
    if (facts.length === 0) return null;
    return (
        <section aria-label="Rakamlarla" className={cn(rkWrap, 'pt-10 sm:pt-14')}>
            <dl className={cn('m-0 grid grid-cols-2', rkGap, facts.length > 2 && 'lg:grid-cols-4')}>
                {facts.map((f, i) => {
                    const tone = RK_CYCLE[i % RK_CYCLE.length];
                    const box = (
                        <div className={cn('rk-on-color flex h-full min-h-[150px] flex-col-reverse justify-end gap-2 p-5 sm:p-6', rkRound, rkTone[tone])}>
                            <dt className={cn('text-sm font-extrabold', rkToneSub[tone])}>{f.label}</dt>
                            <dd className={cn(serif, 'm-0 text-[52px] leading-[0.9] tabular-nums sm:text-[68px]')}>{f.value}</dd>
                        </div>
                    );
                    return <div key={f.key} className="min-w-0">{f.wrap ? f.wrap(box) : box}</div>;
                })}
            </dl>
        </section>
    );
}

const TEAM_TONES: RkTone[] = ['mustard', 'menu', 'cover', 'accent'];

function Team({ site }: { site: PublicSite }) {
    const team = useTeam(site);
    if (!team) return null;
    const { members, empty, canAdd } = team;
    const cells = members.length + (canAdd ? 1 : 0);
    const addSolo = isSoloLast(members.length, cells);
    const addHint = empty ? 'Ad, rol, fotoğraf' : `en fazla ${SITE_LIMITS.teamMember.max}`;
    return (
        <section aria-labelledby="rk-ekip" className={cn(rkWrap, 'flex flex-col gap-6 pt-10 sm:pt-14')}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-2">
                    <h2 id="rk-ekip" className={rkTitle}><TeamTitle site={site} as="span" fallback="Mutfağın ekibi" accentClassName="text-[var(--site-accent-text)]" /></h2>
                    <TeamIntro site={site} fallback="Ocaktan masaya, her gün sizi karşılayanlar." className="m-0 max-w-[56ch] text-[17px] text-[var(--site-sub)]" />
                </div>
                <TeamEditorNote team={team} />
            </div>
            <ul className={cn('m-0 grid list-none grid-cols-2 p-0', rkGap, 'md:grid-cols-[repeat(auto-fill,minmax(230px,1fr))]')}>
                {members.map((m, i) => {
                    const solo = isSoloLast(i, cells);
                    return (
                        <li key={m.id} className={cn('min-w-0', solo && 'max-md:col-span-2')}>
                            <ListCard list={TEAM_LIST} index={i} count={members.length} label="Ekip üyesi" className={cn('h-full', rkRoundSm)}>
                                <Member member={m} tone={TEAM_TONES[i % TEAM_TONES.length]} solo={solo} />
                            </ListCard>
                        </li>
                    );
                })}
                {canAdd && (
                    <li className={cn('min-w-0', addSolo && 'max-md:col-span-2')}>
                        <AddCard list={TEAM_LIST} label="Ekip üyesi ekle" count={members.length} max={SITE_LIMITS.teamMember.max} hint={addHint}
                            className={cn('h-auto', rkRoundSm, addSolo ? 'aspect-[16/11] md:aspect-[4/5]' : 'aspect-[4/5]')} />
                    </li>
                )}
                {empty && TEAM_SAMPLES.map((m, i) => (
                    <li key={m.id} className="hidden min-w-0 md:block">
                        <TeamSample index={i}><Member member={m} tone={TEAM_TONES[(i + 1) % TEAM_TONES.length]} solo={false} /></TeamSample>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function Member({ member, tone, solo }: { member: SiteTeamMember; tone: RkTone; solo: boolean }) {
    return (
        <div className={cn('flex h-full flex-col gap-2 p-2 pb-4', rkRoundSm, rkTone.card)}>
            <TeamPhoto member={member} className={cn('rounded-[16px]', solo ? 'aspect-[16/11] md:aspect-[4/5]' : 'aspect-[4/5]', rkTone[tone])}
                initialsClassName={cn(serif, 'text-[56px] leading-none sm:text-[80px]')} />
            <div className="flex flex-col gap-1 px-2 pt-1">
                <TeamRole member={member} className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[var(--site-accent-text)] sm:text-[12px]" />
                <TeamName member={member} className={cn(serif, 'm-0 break-words text-[24px] leading-[0.98] sm:text-[28px]')} />
                <TeamNote member={member} className="m-0 text-[14px] font-medium leading-relaxed text-[var(--site-sub)] sm:text-[15px]" />
            </div>
        </div>
    );
}

const VALUE_TONES: RkTone[] = ['paper', 'mustard', 'menu', 'card'];

function Values({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const values = site.site.values;
    if (values.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="rk-deger" className={cn(rkWrap, 'flex flex-col gap-6 pt-10 sm:pt-14')}>
            <h2 id="rk-deger" className={rkTitle}>Mutfağın usulü</h2>
            <ul className={cn('m-0 grid list-none p-0', rkGap, 'md:grid-cols-2 lg:grid-cols-3')}>
                {values.map((v, i) => {
                    const tone = VALUE_TONES[i % VALUE_TONES.length];
                    return (
                        <li key={i} className="min-w-0">
                            <ListCard list="values" index={i} count={values.length} label="Değer" className={cn('h-full', rkRound)}>
                                <div className={cn('rk-on-color flex h-full min-h-[180px] flex-col gap-3 p-6 sm:p-7', rkRound, rkTone[tone])}>
                                    <span className={cn(serif, 'text-[40px] leading-none tabular-nums', rkToneAccent[tone])} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                                    <EditableText as="h3" field={`value:${i}:title`} value={v.title} placeholder="Başlık"
                                        className={cn(serif, 'm-0 mt-auto break-words text-[28px] leading-[0.98] sm:text-[32px]')} />
                                    {(v.text || edit) && (
                                        <EditableText as="p" field={`value:${i}:text`} value={v.text} placeholder="Tek cümle"
                                            className={cn('m-0 text-base leading-relaxed', rkToneSub[tone])} />
                                    )}
                                </div>
                            </ListCard>
                        </li>
                    );
                })}
            </ul>
            <AddCard list="values" label="Değer ekle" count={values.length} max={SITE_LIMITS.value.max} />
        </section>
    );
}

function Journey({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const milestones = site.site.milestones;
    if (!(milestones.length >= 2 || (edit && (milestones.length > 0 || edit.showEmpty)))) return null;
    return (
        <section aria-labelledby="rk-yil" className={cn(rkWrap, 'flex flex-col gap-6 pt-10 sm:pt-14')}>
            <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id="rk-yil" className={rkTitle}>Yıllar içinde</h2>
                {edit && milestones.length < 2 && <p className="m-0 text-sm text-[var(--site-sub)]">En az 2 olunca görünür.</p>}
            </div>
            <ol className={cn('m-0 grid list-none p-0', rkGap, 'sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]')}>
                {milestones.map((m, i) => (
                    <li key={i} className="min-w-0">
                        <ListCard list="milestones" index={i} count={milestones.length} label="Kilometre taşı" className={cn('h-full', rkRoundSm)}>
                            <div className={cn('flex h-full flex-col gap-3 border-t-[6px] border-dashed border-[var(--site-cover-bg)] p-5', rkRoundSm, rkTone.card)}>
                                <EditableText field={`milestone:${i}:year`} value={m.year ? String(m.year) : ''} placeholder="Yıl"
                                    className={cn(serif, 'self-start rounded-full bg-[var(--site-cover-bg)] px-4 py-1.5 text-[26px] leading-none tabular-nums text-[var(--site-on-cover)]')} />
                                <EditableText as="p" field={`milestone:${i}:text`} value={m.text} placeholder="Ne oldu?"
                                    className="m-0 text-[17px] font-medium leading-relaxed" />
                            </div>
                        </ListCard>
                    </li>
                ))}
            </ol>
            {edit && <AddCard list="milestones" label="Kilometre taşı ekle" count={milestones.length} max={SITE_LIMITS.milestone.max} />}
        </section>
    );
}

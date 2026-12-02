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
import { TEAM_LIST, TEAM_SAMPLES, useTeam } from '../../team';
import { TeamEditorNote, TeamIntro, TeamName, TeamNote, TeamPhoto, TeamRole, TeamSample, TeamTitle } from '../../teamParts';
import type { DesignPageProps } from '../registry';
import { SadeHeading, SadeInvite, SadeOpening } from './SadeBits';
import { roman, sdBody, sdColumn, sdDek, sdDisplay, sdKicker, sdLabel, sdSection, sdWrap } from './sadeParts';

// Sade Hakkımızda: bir dergi röportajı gibi okunur.
// (1) Açılış: "Hakkımızda" etiketi, dev hikâye başlığı, kuruluş yılı ve italik giriş; tek büyük fotoğraf.
// (2) Yazı: okuma sütununda büyük ilk harfli metin. (3) Ustanın sözü: sayfa genişliğinde büyük italik alıntı.
// (4) Usta: portre ve adı, yan yana (telefonda alt alta). (5) Ekip: küçük portreler, dergi alt yazısıyla.
// (6) İlkelerimiz: Romen rakamlı numaralı liste. (7) Yıllar içinde: yıl kenar notu gibi solda. (8) Rakamlar: künye
// satırı. (9) Kapanış daveti.

export default function SadeAbout({ site }: DesignPageProps) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    if (!hasAboutPage(site) && !showEmpty) {
        return (
            <SitePage site={site} current="hakkimizda">
                <main className="flex flex-1 flex-col">
                    <Opening site={site} />
                    <PageEmpty text="Hakkımızda yazısı henüz eklenmedi." />
                </main>
            </SitePage>
        );
    }
    return (
        <SitePage site={site} current="hakkimizda">
            <main className="flex flex-1 flex-col">
                <Opening site={site} />
                <StoryText site={site} />
                <Quote site={site} />
                <Founder site={site} />
                <Team site={site} />
                <Values site={site} />
                <Journey site={site} />
                <Facts site={site} />
                <SadeInvite site={site} title="Hikâyenin devamı sofrada." />
            </main>
        </SitePage>
    );
}

function Opening({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const showEmpty = Boolean(edit?.showEmpty);
    const c = site.site;
    const title = c.storyTitle || restaurantName(site);
    const image = c.aboutHeroUrl || c.coverImageUrl || undefined;
    const titleClass = cn(sdDisplay, 'max-w-[16ch] text-[56px] sm:text-[88px] md:text-[112px]');
    return (
        <SadeOpening id="sd-hk"
            kicker={c.foundedYear ? <EditableBlock target="year" label="Kuruluş yılı"><span>Hakkımızda · {sinceYear(c.foundedYear)}</span></EditableBlock> : 'Hakkımızda'}
            title={edit
                ? <EditableText as="h1" id="sd-hk" field="storyTitle" value={c.storyTitle} fallback={title} placeholder="Slogan yazın" className={titleClass} />
                : <h1 id="sd-hk" className={cn(titleClass, 'text-balance')}>{title}</h1>}
            dek={(c.tagline || showEmpty) ? (
                <EditableText as="p" field="tagline" value={c.tagline} placeholder="Kısa giriş yazın" className={cn(sdDek, 'max-w-[36ch] text-[22px] sm:text-[26px]')} />
            ) : undefined}
            image={image} target="photo:hero-hakkimizda" label="Hakkımızda kapağı" />
    );
}

function StoryText({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.about && !edit?.showEmpty) return null;
    return (
        <section aria-label="Hikâyemiz" className={cn(sdColumn, 'py-16 sm:py-24')}>
            <EditableText as="p" field="about" value={c.about} multiline placeholder="Hikâyenizi yazın: nasıl başladınız, neyi farklı yapıyorsunuz."
                className={cn(sdBody, 'whitespace-pre-line text-[18px] leading-[1.85] sm:text-[19px]',
                    c.about && 'first-letter:float-left first-letter:pr-3 first-letter:pt-2 first-letter:font-[family-name:var(--site-serif)] first-letter:text-[88px] first-letter:leading-[0.8] first-letter:text-[var(--site-text)]')} />
        </section>
    );
}

function Quote({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.founderQuote && !edit?.showEmpty) return null;
    return (
        <figure className={cn(sdWrap, 'my-0 flex flex-col gap-6 border-y border-[var(--site-border-mid)] py-16 sm:py-24')}>
            <blockquote className={cn(serif, 'm-0 max-w-[24ch] text-balance text-[36px] font-normal italic leading-[1.15] sm:text-[56px] md:text-[64px]')}>
                “<EditableText field="founderQuote" value={c.founderQuote} multiline placeholder="Ustanın tek cümlelik sözü" />”
            </blockquote>
            {(c.founderName || edit) && (
                <figcaption className={sdLabel}>
                    <EditableText field="founderName" value={c.founderName} placeholder="Ustanın adı" className="text-[var(--site-text)]" />
                    {(c.founderTitle || edit) && <> · <EditableText field="founderTitle" value={c.founderTitle} placeholder="Unvanı" /></>}
                </figcaption>
            )}
        </figure>
    );
}

function Founder({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const c = site.site;
    if (!c.founderName && !edit?.showEmpty) return null;
    const photoT = editTarget(edit, 'photo:founder', 'Usta portresi');
    return (
        <section aria-labelledby="sd-usta" className={cn(sdWrap, sdSection, 'grid items-end gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-16')}>
            <div className="relative w-full max-w-[440px]">
                {c.founderPhotoUrl ? (
                    <>
                        <img src={c.founderPhotoUrl} alt={c.founderName} {...photoT} className={cn('block aspect-[4/5] w-full object-cover', photoT.className)} />
                        {c.founderPhotoUrl.includes('/shared/stock/') && <StockImageLabel className="bottom-3 right-3" />}
                    </>
                ) : edit ? (
                    <EmptySlot target="photo:founder" title="+ Portre ekle" className="aspect-[4/5] rounded-none bg-[var(--site-card)]" />
                ) : (
                    <span aria-hidden="true" className={cn(serif, 'flex aspect-[4/5] w-full items-center justify-center border border-[var(--site-border-mid)] text-[120px] font-normal italic text-[var(--site-muted)]')}>
                        {initials(c.founderName)}
                    </span>
                )}
            </div>
            <div className="flex min-w-0 flex-col gap-4 pb-2">
                <p className={sdKicker}>Mutfağın başında</p>
                <EditableText as="h2" id="sd-usta" field="founderName" value={c.founderName} placeholder="Ustanın adı"
                    className={cn(sdDisplay, 'text-[52px] sm:text-[72px]')} />
                {(c.founderTitle || edit?.showEmpty) && (
                    <EditableText as="p" field="founderTitle" value={c.founderTitle} placeholder="Unvanı" className={cn(sdDek, 'text-[22px]')} />
                )}
            </div>
        </section>
    );
}

function Team({ site }: { site: PublicSite }) {
    const team = useTeam(site);
    if (!team) return null;
    const { members, empty, canAdd } = team;
    const addHint = empty ? 'Ad, rol, fotoğraf' : `en fazla ${SITE_LIMITS.teamMember.max}`;
    return (
        <section aria-labelledby="sd-ekip" className={cn(sdWrap, 'flex flex-col gap-12 pb-20 sm:pb-28')}>
            <div className="flex flex-col gap-3 border-t border-[var(--site-border-strong)] pt-6">
                <p className={sdKicker}>Ekip</p>
                <TeamTitle site={site} id="sd-ekip" fallback="Mutfakta ve salonda" accentClassName="italic"
                    className={cn(serif, 'm-0 text-[38px] font-normal leading-[1.02] sm:text-[52px]')} />
                <TeamIntro site={site} fallback="Her gün sofranızı hazırlayanlar." className={cn(sdDek, 'max-w-[48ch] text-[19px]')} />
                <TeamEditorNote team={team} />
            </div>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-5 gap-y-12 p-0 md:grid-cols-3 md:gap-x-8">
                {members.map((m, i) => (
                    <li key={m.id} className="min-w-0">
                        <ListCard list={TEAM_LIST} index={i} count={members.length} label="Ekip üyesi" className="h-full rounded-none">
                            <SadeMember member={m} />
                        </ListCard>
                    </li>
                ))}
                {canAdd && (
                    <li className="min-w-0">
                        <AddCard list={TEAM_LIST} label="Ekip üyesi ekle" count={members.length} max={SITE_LIMITS.teamMember.max} hint={addHint} className="aspect-[4/5] rounded-none" />
                    </li>
                )}
                {empty && TEAM_SAMPLES.map((m, i) => (
                    <li key={m.id} className="hidden min-w-0 md:block">
                        <TeamSample index={i}><SadeMember member={m} /></TeamSample>
                    </li>
                ))}
            </ul>
        </section>
    );
}

function SadeMember({ member }: { member: SiteTeamMember }) {
    return (
        <div className="flex flex-col gap-2">
            <TeamPhoto member={member} className="aspect-[4/5] border border-[var(--site-border)]"
                initialsClassName={cn(serif, 'text-[56px] font-normal italic text-[var(--site-muted)] sm:text-[72px]')} emptyClassName="rounded-none" />
            <TeamName member={member} className={cn(serif, 'm-0 mt-2 break-words text-[22px] font-normal leading-[1.1] sm:text-[26px]')} />
            <TeamRole member={member} className={cn(sdLabel, 'text-[11px]')} />
            <TeamNote member={member} className="m-0 text-[15px] leading-[1.6] text-[var(--site-sub)]" />
        </div>
    );
}

function Values({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const values = site.site.values;
    if (values.length === 0 && !edit?.showEmpty) return null;
    return (
        <section aria-labelledby="sd-ilke" className={cn(sdColumn, 'flex flex-col gap-6 pb-20 sm:pb-28')}>
            <SadeHeading id="sd-ilke" kicker="İlkelerimiz" title="Neye önem veriyoruz" />
            <ol className="m-0 flex list-none flex-col p-0">
                {values.map((v, i) => (
                    <li key={i} className="border-b border-[var(--site-border)]">
                        <ListCard list="values" index={i} count={values.length} label="Değer" className="rounded-none">
                            <div className="grid grid-cols-[44px_minmax(0,1fr)] gap-x-4 py-7">
                                <span aria-hidden="true" className="pt-2 text-[13px] font-semibold tracking-[0.12em] text-[var(--site-accent-text)]">{roman(i + 1)}</span>
                                <div className="flex min-w-0 flex-col gap-2">
                                    <EditableText as="h3" field={`value:${i}:title`} value={v.title} placeholder="Başlık"
                                        className={cn(serif, 'm-0 break-words text-[28px] font-normal leading-[1.1] sm:text-[32px]')} />
                                    {(v.text || edit) && (
                                        <EditableText as="p" field={`value:${i}:text`} value={v.text} placeholder="Tek cümle" className="m-0 text-[16px] leading-relaxed text-[var(--site-sub)]" />
                                    )}
                                </div>
                            </div>
                        </ListCard>
                    </li>
                ))}
            </ol>
            <AddCard list="values" label="Değer ekle" count={values.length} max={SITE_LIMITS.value.max} />
        </section>
    );
}

function Journey({ site }: { site: PublicSite }) {
    const edit = useSiteEdit();
    const milestones = site.site.milestones;
    if (!(milestones.length >= 2 || (edit && (milestones.length > 0 || edit.showEmpty)))) return null;
    return (
        <section aria-labelledby="sd-yil" className={cn(sdColumn, 'flex flex-col gap-6 pb-20 sm:pb-28')}>
            <SadeHeading id="sd-yil" kicker="Yıllar içinde" title="Kısa bir tarihçe" note={edit && milestones.length < 2 ? 'En az 2 olunca görünür.' : undefined} />
            <ol className="m-0 flex list-none flex-col p-0">
                {milestones.map((m, i) => (
                    <li key={i} className="border-b border-[var(--site-border)]">
                        <ListCard list="milestones" index={i} count={milestones.length} label="Kilometre taşı" className="rounded-none">
                            <div className="grid grid-cols-[76px_minmax(0,1fr)] items-baseline gap-x-5 py-5 sm:grid-cols-[104px_minmax(0,1fr)]">
                                <EditableText field={`milestone:${i}:year`} value={m.year ? String(m.year) : ''} placeholder="Yıl"
                                    className={cn(serif, 'text-[28px] font-normal italic leading-none tabular-nums text-[var(--site-accent-text)] sm:text-[34px]')} />
                                <EditableText as="p" field={`milestone:${i}:text`} value={m.text} placeholder="Ne oldu?" className="m-0 text-[17px] leading-relaxed" />
                            </div>
                        </ListCard>
                    </li>
                ))}
            </ol>
            {edit && <AddCard list="milestones" label="Kilometre taşı ekle" count={milestones.length} max={SITE_LIMITS.milestone.max} />}
        </section>
    );
}

/** Rakamlar künye gibi: büyük ince rakam, altında küçük etiket. Yalnız gerçek veriden (aboutStats). */
function Facts({ site }: { site: PublicSite }) {
    const facts = aboutStats(site);
    if (facts.length === 0) return null;
    return (
        <section aria-label="Rakamlarla" className={cn(sdWrap, 'pb-20 sm:pb-28')}>
            <dl className="m-0 grid gap-x-8 gap-y-8 border-t border-[var(--site-border-strong)] pt-8 sm:grid-cols-2 lg:grid-cols-4">
                {facts.map(f => {
                    const cell = (
                        <div className="flex flex-col-reverse gap-2">
                            <dt className={sdLabel}>{f.label}</dt>
                            <dd className={cn(serif, 'm-0 text-[48px] font-normal leading-none tabular-nums sm:text-[56px]')}>{f.value}</dd>
                        </div>
                    );
                    return <div key={f.key}>{f.wrap ? f.wrap(cell) : cell}</div>;
                })}
            </dl>
        </section>
    );
}

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Share2,
  X,
} from 'lucide-react';
import type { AppView, Category, EventSettings, PublicNominee } from '../types.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

interface ShowcaseViewProps {
  settings: EventSettings | null;
  categories: Category[];
  nominees: PublicNominee[];
  onNavigate: (view: AppView) => void;
  onSelectNomineeForVote: (nominee: PublicNominee) => void;
}

const STATUS_LABEL: Record<string, string> = {
  winner: 'IIW She Inspires Winner',
  finalist: 'Parliamentary Finalist',
  approved: 'Official Nominee',
};

export function ShowcaseView({
  settings,
  categories,
  nominees,
  onNavigate,
  onSelectNomineeForVote,
}: ShowcaseViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all');
  const [presentationIndex, setPresentationIndex] = useState<number | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [dossierNominee, setDossierNominee] = useState<PublicNominee | null>(null);

  const filteredNominees = useMemo(() => {
    if (selectedCategory === 'all') return nominees;
    return nominees.filter((n) => n.categoryId === selectedCategory);
  }, [nominees, selectedCategory]);

  const totalVotes = useMemo(
    () => nominees.reduce((sum, item) => sum + item.voteCount, 0),
    [nominees],
  );

  // Keyboard navigation in stage presentation mode
  useEffect(() => {
    if (presentationIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresentationIndex(null);
        setAutoPlay(false);
      } else if (e.key === 'ArrowRight') {
        setPresentationIndex((prev) =>
          prev === null || filteredNominees.length === 0
            ? null
            : (prev + 1) % filteredNominees.length,
        );
      } else if (e.key === 'ArrowLeft') {
        setPresentationIndex((prev) =>
          prev === null || filteredNominees.length === 0
            ? null
            : (prev - 1 + filteredNominees.length) % filteredNominees.length,
        );
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [presentationIndex, filteredNominees.length]);

  useEffect(() => {
    if (presentationIndex === null || !autoPlay || filteredNominees.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setPresentationIndex((prev) =>
        prev === null ? null : (prev + 1) % filteredNominees.length,
      );
    }, 6500);
    return () => window.clearInterval(timer);
  }, [presentationIndex, autoPlay, filteredNominees.length]);

  const activeSlide =
    presentationIndex !== null && filteredNominees[presentationIndex]
      ? filteredNominees[presentationIndex]
      : null;

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10 md:py-14">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between border border-[#C59B27]/45 bg-[#FFFDFA] p-8 md:p-12 shadow-[0_8px_36px_rgba(74,14,27,0.06)] lg:col-span-7">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#8C6A12] uppercase">
              {settings?.subtitle ??
                'Inspiring Indian Women (IIW) · International Women’s Day'}
            </p>
            <h1 className="font-editorial mt-4 text-4xl font-semibold leading-[1.08] text-[#1E1619] md:text-6xl">
              Celebrating Ordinary Women Doing Extraordinary Things
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#4A3F42]">
              Organized annually by Inspiring Indian Women (IIW) to empower and
              recognize Indian women living in the UK and around the world. Honorees
              are felicitated at the historic grand hall of the Palace of Westminster,
              hosted by Honourable MP Padmashree Mr Bob Blackman and Honourable MP Ms
              Joy Morrissey.
            </p>
          </div>

          <div className="mt-10 space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#6E6164]">
              <span>
                {settings?.ceremonyDate ??
                  'March 2027 · International Women’s Day Celebration'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {settings?.venueName ??
                  'Historic Grand Hall, Palace of Westminster'}
              </span>
              <span aria-hidden="true">·</span>
              <a
                href="https://inspiringindianwomen.org/awards/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#7A1426] hover:text-[#8C6A12]"
              >
                <span>inspiringindianwomen.org/awards</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('nominate')}
                className="bg-[#7A1426] px-6 py-3 text-sm font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Nominate Now
              </button>
              <button
                type="button"
                onClick={() => {
                  if (filteredNominees.length > 0) {
                    setPresentationIndex(0);
                  }
                }}
                disabled={filteredNominees.length === 0}
                className="inline-flex items-center gap-2 border border-[#C59B27] bg-[#F1EAE0] px-5 py-3 text-sm font-semibold text-[#4A0E1B] hover:bg-[#E8DEC9] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <Maximize2 className="h-4 w-4 text-[#8C6A12]" aria-hidden="true" />
                <span>Launch Stage Deck</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vote')}
                className="px-5 py-3 text-sm font-semibold text-[#7A1426] hover:text-[#8C6A12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Popular Choice Vote
              </button>
            </div>
          </div>
        </div>

        <div className="border border-[#C59B27]/50 bg-[#4A0E1B] shadow-[0_8px_36px_rgba(74,14,27,0.12)] lg:col-span-5">
          <div className="relative h-full min-h-[340px] overflow-hidden">
            <img
              src="/src/assets/images/iiw_westminster_gala_1797453412731.jpg"
              alt="Historic grand hall at the Palace of Westminster prepared for the IIW She Inspires Awards"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#3B0A15]/95 via-[#3B0A15]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 md:p-8">
              <p className="text-xs font-semibold tracking-widest text-[#E5C158] uppercase">
                Houses of Parliament · London
              </p>
              <p className="font-editorial mt-1 text-2xl font-medium text-[#FBF8F3]">
                Palace of Westminster Celebration
              </p>
              <p className="mt-1 text-xs text-[#F1EAE0]">
                Hosted by Hon. MP Padmashree Mr Bob Blackman &amp; Hon. MP Ms Joy Morrissey
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Operational Summary Strip */}
      <section className="mt-6 grid grid-cols-2 border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_12px_rgba(74,14,27,0.04)] md:grid-cols-4">
        <div className="border-b border-r border-[#E0D4C1] p-6 md:border-b-0">
          <p className="text-xs text-[#6E6164]">IIW Award Categories</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-[#1E1619]">
            {categories.length}
          </p>
        </div>
        <div className="border-b border-[#E0D4C1] p-6 md:border-b-0 md:border-r">
          <p className="text-xs text-[#6E6164]">Showcased Honorees</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-[#1E1619]">
            {nominees.length}
          </p>
        </div>
        <div className="border-r border-[#E0D4C1] p-6">
          <p className="text-xs text-[#6E6164]">Popular Choice Votes</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-semibold text-[#7A1426]">
            {totalVotes}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#6E6164]">Parliamentary Venue</p>
          <p className="mt-2 text-base font-semibold text-[#1E1619]">
            Palace of Westminster
          </p>
        </div>
      </section>

      {/* Official IIW Portal & Heritage Strip */}
      <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-[#C59B27]/40 bg-[#F1EAE0] px-6 py-4 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[#4A3F42]">
          <span className="font-semibold text-[#7A1426]">
            Inspiring Indian Women (IIW)
          </span>
          <span aria-hidden="true">·</span>
          <span>Empowering women in the UK &amp; globally</span>
          <span aria-hidden="true">·</span>
          <span>Two-round independent jury &amp; public Popular Choice selection</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <a
            href="https://inspiringindianwomen.org/"
            target="_blank"
            rel="noreferrer"
            className="text-[#4A3F42] hover:text-[#1E1619] whitespace-nowrap shrink-0"
          >
            IIW Home
          </a>
          <a
            href="https://inspiringindianwomen.org/awards/"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#7A1426] hover:text-[#8C6A12] whitespace-nowrap shrink-0"
          >
            Official Awards Page
          </a>
          <a
            href="https://inspiringindianwomen.org/about-us/"
            target="_blank"
            rel="noreferrer"
            className="text-[#4A3F42] hover:text-[#1E1619] whitespace-nowrap shrink-0"
          >
            About IIW
          </a>
          <a
            href="https://inspiringindianwomen.org/events/"
            target="_blank"
            rel="noreferrer"
            className="text-[#4A3F42] hover:text-[#1E1619] whitespace-nowrap shrink-0"
          >
            Events
          </a>
        </div>
      </section>

      {/* Nominee Showcase Gallery */}
      <section className="mt-14">
        <div className="flex flex-col gap-6 border-b border-[#E0D4C1] pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#8C6A12] uppercase">
              IIW She Inspires Roll of Honour
            </p>
            <h2 className="font-editorial mt-2 text-3xl font-semibold text-[#1E1619] md:text-4xl">
              Nominees &amp; Parliamentary Honorees
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#7A1426] text-[#FBF8F3]'
                  : 'border border-[#D4C5AE] bg-[#FFFDFA] text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619]'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-[#7A1426] text-[#FBF8F3]'
                    : 'border border-[#D4C5AE] bg-[#FFFDFA] text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {!settings?.showcasePublished ? (
          <div className="mt-10 border border-[#E0D4C1] bg-[#FFFDFA] p-12 text-center">
            <h3 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              Honoree Gallery Preparing for Release
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[#4A3F42]">
              The IIW She Inspires Awards roll of honour is being curated by the
              Awards Committee. Nominations remain open.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('nominate')}
              className="mt-6 bg-[#7A1426] px-5 py-2.5 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
            >
              Submit a Nomination
            </button>
          </div>
        ) : filteredNominees.length === 0 ? (
          <div className="mt-10 border border-[#E0D4C1] bg-[#FFFDFA] p-12 text-center">
            <h3 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              No Approved Nominees in This Category Yet
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[#4A3F42]">
              Nominate an inspiring woman making an extraordinary contribution in this
              category.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('nominate')}
              className="mt-6 bg-[#7A1426] px-5 py-2.5 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
            >
              Nominate Now
            </button>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {filteredNominees.map((nominee, idx) => (
              <article
                key={nominee.id}
                className="flex flex-col border border-[#E0D4C1] bg-[#FFFDFA] shadow-[0_2px_14px_rgba(74,14,27,0.05)] transition-colors hover:border-[#C59B27]"
              >
                <div className="p-5 pb-0">
                  <PortraitFrame src={nominee.portraitUrl} name={nominee.nomineeName} />
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6164]">
                      <span className="font-semibold text-[#8C6A12]">
                        {STATUS_LABEL[nominee.status] ?? 'Official Nominee'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{nominee.categoryName}</span>
                    </div>

                    <h3 className="font-editorial mt-2.5 text-2xl font-semibold text-[#1E1619]">
                      {nominee.nomineeName}
                    </h3>
                    <p className="mt-1 text-sm text-[#4A3F42]">
                      {nominee.nomineeTitle} · {nominee.nomineeOrg}
                    </p>
                    <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#6E6164]">
                      {nominee.impactSummary}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[#E0D4C1] pt-4">
                    <button
                      type="button"
                      onClick={() => setDossierNominee(nominee)}
                      className="text-xs font-semibold text-[#1E1619] hover:text-[#7A1426] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Read Story
                    </button>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => setPresentationIndex(idx)}
                        className="text-xs text-[#6E6164] hover:text-[#1E1619] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectNomineeForVote(nominee)}
                        className="text-xs font-semibold text-[#7A1426] hover:text-[#8C6A12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Vote ({nominee.voteCount})
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Nominee Dossier Modal */}
      {dossierNominee && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Story for ${dossierNominee.nomineeName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A0910]/65 p-4 backdrop-blur-sm"
        >
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-[#C59B27]/60 bg-[#FFFDFA] p-6 md:p-10 shadow-2xl">
            <button
              type="button"
              onClick={() => setDossierNominee(null)}
              aria-label="Close nominee story"
              className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center border border-[#D4C5AE] text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
              <div className="md:col-span-5">
                <PortraitFrame
                  src={dossierNominee.portraitUrl}
                  name={dossierNominee.nomineeName}
                />
              </div>
              <div className="md:col-span-7">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#8C6A12]">
                  <span className="font-semibold">
                    {STATUS_LABEL[dossierNominee.status] ?? 'Official Nominee'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{dossierNominee.categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#6E6164]">
                    {dossierNominee.referenceCode}
                  </span>
                </div>

                <h2 className="font-editorial mt-3 text-4xl font-semibold text-[#1E1619]">
                  {dossierNominee.nomineeName}
                </h2>
                <p className="mt-1 text-base text-[#4A3F42]">
                  {dossierNominee.nomineeTitle} · {dossierNominee.nomineeOrg}
                </p>

                <div className="mt-6 border-t border-[#E0D4C1] pt-5">
                  <h3 className="text-xs font-semibold tracking-wider text-[#7A1426] uppercase">
                    Inspirational Impact
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#1E1619]">
                    {dossierNominee.impactSummary}
                  </p>
                </div>

                <div className="mt-6 border-t border-[#E0D4C1] pt-5">
                  <h3 className="text-xs font-semibold tracking-wider text-[#7A1426] uppercase">
                    Key Contributions
                  </h3>
                  <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#4A3F42]">
                    {dossierNominee.keyAchievements}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E0D4C1] pt-5 text-xs text-[#6E6164]">
                  <span>
                    Nominated by {dossierNominee.nominatorName} (
                    {dossierNominee.nominatorRelation})
                  </span>
                  {dossierNominee.nomineeLinkedin && (
                    <a
                      href={dossierNominee.nomineeLinkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#7A1426] hover:text-[#8C6A12]"
                    >
                      <span>Profile / Reference</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>

                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const target = dossierNominee;
                      setDossierNominee(null);
                      onSelectNomineeForVote(target);
                    }}
                    className="inline-flex items-center gap-2 bg-[#7A1426] px-5 py-2.5 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#D8AE3B]" aria-hidden="true" />
                    <span>Vote &amp; Share Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = filteredNominees.findIndex(
                        (item) => item.id === dossierNominee.id,
                      );
                      setDossierNominee(null);
                      setPresentationIndex(idx >= 0 ? idx : 0);
                    }}
                    className="border border-[#C59B27] px-5 py-2.5 text-xs font-semibold text-[#7A1426] hover:bg-[#F1EAE0] cursor-pointer"
                  >
                    Open in Stage Deck
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Royal Burgundy Westminster Stage Presentation Deck */}
      {activeSlide && presentationIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Westminster Stage Presentation"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#3A0B15] p-6 md:p-12"
        >
          {/* Stage Header */}
          <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between border-b border-[#D4AF37]/35 pb-4">
            <div className="flex items-center gap-4">
              <span className="font-editorial text-xl font-medium text-[#E5C158]">
                {settings?.title ?? 'IIW She Inspires Awards'}
              </span>
              <span aria-hidden="true" className="text-white/25">
                /
              </span>
              <span className="text-xs tracking-widest text-[#F1EAE0]/80 uppercase">
                Palace of Westminster Showcase
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono tabular-nums text-xs text-[#F1EAE0]/80">
                {String(presentationIndex + 1).padStart(2, '0')} /{' '}
                {String(filteredNominees.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setAutoPlay((p) => !p)}
                className="inline-flex items-center gap-1.5 border border-[#D4AF37]/40 px-3 py-1.5 text-xs text-[#FBF8F3] hover:border-[#E5C158] cursor-pointer"
              >
                {autoPlay ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause Deck</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Auto-Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPresentationIndex(null);
                  setAutoPlay(false);
                }}
                className="inline-flex items-center gap-1.5 border border-[#D4AF37]/40 px-3 py-1.5 text-xs text-[#FBF8F3] hover:border-[#E5C158] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exit</span>
              </button>
            </div>
          </div>

          {/* Stage Center Content */}
          <div className="mx-auto my-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-10 py-6 lg:grid-cols-12">
            <div className="mx-auto w-full max-w-[360px] lg:col-span-5 lg:max-w-none">
              <PortraitFrame
                src={activeSlide.portraitUrl}
                name={activeSlide.nomineeName}
              />
            </div>

            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2 text-xs tracking-widest text-[#E5C158] uppercase">
                <span>{STATUS_LABEL[activeSlide.status] ?? 'Official Nominee'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSlide.categoryName}</span>
              </div>

              <h2 className="font-editorial mt-4 text-4xl font-semibold leading-[1.05] text-[#FBF8F3] md:text-6xl">
                {activeSlide.nomineeName}
              </h2>
              <p className="mt-3 text-lg text-[#F1EAE0]">
                {activeSlide.nomineeTitle} · {activeSlide.nomineeOrg}
              </p>

              <div className="mt-8 border-t border-[#D4AF37]/35 pt-6">
                <p className="text-base leading-relaxed text-[#FBF8F3] md:text-lg">
                  {activeSlide.impactSummary}
                </p>
              </div>

              <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-[#E5DCCD]">
                {activeSlide.keyAchievements}
              </div>
            </div>
          </div>

          {/* Stage Footer Controls */}
          <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between border-t border-[#D4AF37]/25 pt-4">
            <p className="hidden text-xs text-[#E5DCCD]/80 sm:block">
              Arrow keys to navigate · Space for Auto-Play · Esc to exit
            </p>
            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={() =>
                  setPresentationIndex(
                    (presentationIndex - 1 + filteredNominees.length) %
                      filteredNominees.length,
                  )
                }
                className="inline-flex items-center gap-2 border border-[#D4AF37]/40 px-4 py-2 text-xs font-medium text-[#FBF8F3] hover:border-[#E5C158] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setPresentationIndex(
                    (presentationIndex + 1) % filteredNominees.length,
                  )
                }
                className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#1E1619] hover:bg-[#E5C158] cursor-pointer"
              >
                <span>Next Honoree</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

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
  winner: 'Category Winner',
  finalist: 'Official Finalist',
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
        <div className="flex flex-col justify-between border border-[#D4AF37]/20 bg-[#111115] p-8 md:p-12 lg:col-span-7">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#D4AF37] uppercase">
              {settings?.subtitle ?? 'Annual Honors for Corporate & Executive Excellence'}
            </p>
            <h1 className="font-editorial mt-4 text-4xl font-semibold leading-[1.08] text-[#F5F2EB] md:text-6xl">
              Honoring Principled Leadership &amp; Enduring Enterprise Impact
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#A8A298]">
              Celebrating chief executives, operational architects, and board stewards
              whose discipline and vision have redefined corporate performance across
              global markets.
            </p>
          </div>

          <div className="mt-10 space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#A8A298]">
              <span>{settings?.ceremonyDate ?? 'November 19, 2026'}</span>
              <span aria-hidden="true">·</span>
              <span>{settings?.venueName ?? 'The Conservatory at Fairmont Nob Hill'}</span>
              <span aria-hidden="true">·</span>
              <span>{settings?.dressCode ?? 'Black Tie Optional'}</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('nominate')}
                className="px-6 py-3 text-sm font-semibold bg-[#D4AF37] text-[#0B0B0D] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Submit a Nomination
              </button>
              <button
                type="button"
                onClick={() => {
                  if (filteredNominees.length > 0) {
                    setPresentationIndex(0);
                  }
                }}
                disabled={filteredNominees.length === 0}
                className="inline-flex items-center gap-2 border border-[#D4AF37]/40 bg-transparent px-5 py-3 text-sm font-medium text-[#F5F2EB] hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                <span>Launch Presentation</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('vote')}
                className="px-5 py-3 text-sm font-medium text-[#D4AF37] hover:text-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Vote Popular Choice
              </button>
            </div>
          </div>
        </div>

        <div className="border border-[#D4AF37]/20 bg-[#111115] lg:col-span-5">
          <div className="relative h-full min-h-[320px] overflow-hidden">
            <img
              src="/src/assets/images/gala_hero_trophy_1797452234106.jpg"
              alt="Sculptural brushed gold laurel award trophy on dark obsidian marble pedestal"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D]/90 via-[#0B0B0D]/20 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-6 md:p-8">
              <p className="text-xs tracking-widest text-[#D4AF37] uppercase">
                2026 Laureate Exhibition
              </p>
              <p className="font-editorial mt-1 text-2xl font-medium text-[#F5F2EB]">
                The Aurelia Gold Laurel
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Operational Summary Strip */}
      <section className="mt-6 grid grid-cols-2 border border-white/10 bg-[#111115] md:grid-cols-4">
        <div className="border-b border-r border-white/10 p-6 md:border-b-0">
          <p className="text-xs text-[#A8A298]">Award Categories</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-medium text-[#F5F2EB]">
            {categories.length}
          </p>
        </div>
        <div className="border-b border-white/10 p-6 md:border-b-0 md:border-r">
          <p className="text-xs text-[#A8A298]">Showcased Nominees</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-medium text-[#F5F2EB]">
            {nominees.length}
          </p>
        </div>
        <div className="border-r border-white/10 p-6">
          <p className="text-xs text-[#A8A298]">Popular Choice Votes</p>
          <p className="font-mono tabular-nums mt-2 text-3xl font-medium text-[#D4AF37]">
            {totalVotes}
          </p>
        </div>
        <div className="p-6">
          <p className="text-xs text-[#A8A298]">Submission Window</p>
          <p className="mt-2 text-lg font-medium text-[#F5F2EB]">
            {settings?.nominationsOpen ? 'Open for 2026' : 'Closed'}
          </p>
        </div>
      </section>

      {/* Nominee Showcase Gallery */}
      <section className="mt-16">
        <div className="flex flex-col gap-6 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
              Curated Nominee Dossiers
            </p>
            <h2 className="font-editorial mt-2 text-3xl font-medium text-[#F5F2EB] md:text-4xl">
              2026 Honoree Showcase
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[#D4AF37] text-[#0B0B0D]'
                  : 'border border-white/15 bg-[#16161B] text-[#A8A298] hover:text-[#F5F2EB]'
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
                    ? 'bg-[#D4AF37] text-[#0B0B0D]'
                    : 'border border-white/15 bg-[#16161B] text-[#A8A298] hover:text-[#F5F2EB]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {!settings?.showcasePublished ? (
          <div className="mt-10 border border-white/10 bg-[#111115] p-12 text-center">
            <h3 className="font-editorial text-2xl text-[#F5F2EB]">
              Showcase Preparing for Release
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[#A8A298]">
              The 2026 nominee exhibition is currently being curated by the Awards
              Committee. Nominations remain open for submissions.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('nominate')}
              className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#D4AF37] text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
            >
              Submit a Nomination
            </button>
          </div>
        ) : filteredNominees.length === 0 ? (
          <div className="mt-10 border border-white/10 bg-[#111115] p-12 text-center">
            <h3 className="font-editorial text-2xl text-[#F5F2EB]">
              No Approved Nominees in This Category Yet
            </h3>
            <p className="mx-auto mt-3 max-w-lg text-sm text-[#A8A298]">
              Be the first to recognize an outstanding corporate leader in this
              category.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('nominate')}
              className="mt-6 px-5 py-2.5 text-xs font-semibold bg-[#D4AF37] text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
            >
              Nominate a Leader
            </button>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {filteredNominees.map((nominee, idx) => (
              <article
                key={nominee.id}
                className="flex flex-col border border-white/10 bg-[#111115] transition-colors hover:border-[#D4AF37]/40"
              >
                <div className="p-5 pb-0">
                  <PortraitFrame src={nominee.portraitUrl} name={nominee.nomineeName} />
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8A298]">
                      <span className="text-[#D4AF37]">
                        {STATUS_LABEL[nominee.status] ?? 'Official Nominee'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{nominee.categoryName}</span>
                    </div>

                    <h3 className="font-editorial mt-2.5 text-2xl font-semibold text-[#F5F2EB]">
                      {nominee.nomineeName}
                    </h3>
                    <p className="mt-1 text-sm text-[#D6D1C7]">
                      {nominee.nomineeTitle} · {nominee.nomineeOrg}
                    </p>
                    <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#A8A298]">
                      {nominee.impactSummary}
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                    <button
                      type="button"
                      onClick={() => setDossierNominee(nominee)}
                      className="text-xs font-semibold text-[#F5F2EB] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Inspect Dossier
                    </button>

                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => setPresentationIndex(idx)}
                        className="text-xs text-[#A8A298] hover:text-[#F5F2EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectNomineeForVote(nominee)}
                        className="text-xs font-semibold text-[#D4AF37] hover:text-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          aria-label={`Dossier for ${dossierNominee.nomineeName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto border border-[#D4AF37]/30 bg-[#111115] p-6 md:p-10">
            <button
              type="button"
              onClick={() => setDossierNominee(null)}
              aria-label="Close dossier"
              className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center border border-white/15 text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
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
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#D4AF37]">
                  <span>{STATUS_LABEL[dossierNominee.status] ?? 'Official Nominee'}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dossierNominee.categoryName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#A8A298]">
                    {dossierNominee.referenceCode}
                  </span>
                </div>

                <h2 className="font-editorial mt-3 text-4xl font-semibold text-[#F5F2EB]">
                  {dossierNominee.nomineeName}
                </h2>
                <p className="mt-1 text-base text-[#D6D1C7]">
                  {dossierNominee.nomineeTitle} at {dossierNominee.nomineeOrg}
                </p>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <h3 className="text-xs tracking-wider text-[#A8A298] uppercase">
                    Executive Impact Citation
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#F5F2EB]">
                    {dossierNominee.impactSummary}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <h3 className="text-xs tracking-wider text-[#A8A298] uppercase">
                    Key Measurable Achievements
                  </h3>
                  <div className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#D6D1C7]">
                    {dossierNominee.keyAchievements}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-[#A8A298]">
                  <span>
                    Nominated by {dossierNominee.nominatorName} (
                    {dossierNominee.nominatorRelation})
                  </span>
                  {dossierNominee.nomineeLinkedin && (
                    <a
                      href={dossierNominee.nomineeLinkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[#D4AF37] hover:text-[#E5C158]"
                    >
                      <span>Executive Profile</span>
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
                    className="inline-flex items-center gap-2 bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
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
                    className="border border-white/15 px-5 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
                  >
                    Open in Stage Presentation
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Stage Presentation Deck */}
      {activeSlide && presentationIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gala Stage Presentation"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-[#08080A] p-6 md:p-12"
        >
          {/* Stage Header */}
          <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between border-b border-[#D4AF37]/20 pb-4">
            <div className="flex items-center gap-4">
              <span className="font-editorial text-xl font-medium text-[#D4AF37]">
                {settings?.title ?? 'Aurelia Leadership Awards'}
              </span>
              <span aria-hidden="true" className="text-white/20">
                /
              </span>
              <span className="text-xs tracking-widest text-[#A8A298] uppercase">
                Stage Presentation
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono tabular-nums text-xs text-[#A8A298]">
                {String(presentationIndex + 1).padStart(2, '0')} /{' '}
                {String(filteredNominees.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => setAutoPlay((p) => !p)}
                className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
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
                className="inline-flex items-center gap-1.5 border border-white/15 px-3 py-1.5 text-xs text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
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
              <div className="flex flex-wrap items-center gap-2 text-xs tracking-widest text-[#D4AF37] uppercase">
                <span>{STATUS_LABEL[activeSlide.status] ?? 'Official Nominee'}</span>
                <span aria-hidden="true">·</span>
                <span>{activeSlide.categoryName}</span>
              </div>

              <h2 className="font-editorial mt-4 text-4xl font-semibold leading-[1.05] text-[#F5F2EB] md:text-6xl">
                {activeSlide.nomineeName}
              </h2>
              <p className="mt-3 text-lg text-[#D6D1C7]">
                {activeSlide.nomineeTitle} · {activeSlide.nomineeOrg}
              </p>

              <div className="mt-8 border-t border-[#D4AF37]/20 pt-6">
                <p className="text-base leading-relaxed text-[#F5F2EB] md:text-lg">
                  {activeSlide.impactSummary}
                </p>
              </div>

              <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-[#A8A298]">
                {activeSlide.keyAchievements}
              </div>
            </div>
          </div>

          {/* Stage Footer Controls */}
          <div className="mx-auto flex w-full max-w-[1320px] items-center justify-between border-t border-white/10 pt-4">
            <p className="hidden text-xs text-[#A8A298] sm:block">
              Use Arrow keys to navigate slides · Space to toggle Auto-Play · Esc to exit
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
                className="inline-flex items-center gap-2 border border-white/15 px-4 py-2 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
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
                className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
              >
                <span>Next Nominee</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

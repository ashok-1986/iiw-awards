import { useMemo, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import type { Category, EventSettings, PublicNominee } from '../types.ts';
import { generateSocialShareCardPng } from '../utils/imageUtils.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

interface PublicVotingViewProps {
  settings: EventSettings | null;
  categories: Category[];
  nominees: PublicNominee[];
  votedCategories: Record<number, number>;
  voterToken: string;
  highlightedNomineeId: number | null;
  onVoteRecorded: (categoryId: number, nominationId: number, newCount: number) => void;
}

export function PublicVotingView({
  settings,
  categories,
  nominees,
  votedCategories,
  voterToken,
  highlightedNomineeId,
  onVoteRecorded,
}: PublicVotingViewProps) {
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shareNominee, setShareNominee] = useState<PublicNominee | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const grouped = useMemo(() => {
    return categories
      .map((cat) => {
        const items = nominees
          .filter((n) => n.categoryId === cat.id)
          .sort((a, b) => b.voteCount - a.voteCount);
        const totalCatVotes = items.reduce((s, n) => s + n.voteCount, 0);
        return { category: cat, items, totalCatVotes };
      })
      .filter((group) => group.items.length > 0);
  }, [categories, nominees]);

  const votedCount = Object.keys(votedCategories).length;

  const handleCastVote = async (categoryId: number, nominationId: number) => {
    setError(null);
    setSubmittingId(nominationId);
    try {
      const res = await fetch('/api/public/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ categoryId, nominationId, voterToken }),
      });
      const payload = (await res.json()) as {
        error?: string;
        voteCount?: number;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Could not record vote.');
      }
      onVoteRecorded(categoryId, nominationId, payload.voteCount ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cast vote.');
    } finally {
      setSubmittingId(null);
    }
  };

  const getShareUrl = (nominee: PublicNominee) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#vote?nominee=${nominee.id}`;
  };

  const handleCopyShareLink = async (nominee: PublicNominee) => {
    try {
      await navigator.clipboard.writeText(getShareUrl(nominee));
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDownloadCard = async (nominee: PublicNominee) => {
    setDownloadingPng(true);
    try {
      const blob = await generateSocialShareCardPng(
        nominee,
        settings?.title ?? 'IIW She Inspires Awards',
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${nominee.nomineeName.toLowerCase().replace(/\s+/g, '-')}-popular-choice.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-12">
      {/* Header */}
      <div className="flex flex-col gap-6 border-b border-white/10 pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            IIW Most Popular Choice Ballot
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB] md:text-5xl">
            Vote for Inspiring Indian Women
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A8A298]">
            Visitors may cast one verified vote per award category. Share your
            preferred nominee’s endorsement card on social media ahead of the
            Palace of Westminster celebration.
          </p>
        </div>

        <div className="flex items-center gap-6 border border-white/10 bg-[#111115] px-5 py-3.5 shrink-0">
          <div>
            <p className="text-xs text-[#A8A298]">Your Progress</p>
            <p className="font-mono tabular-nums mt-0.5 text-lg font-medium text-[#F5F2EB]">
              {votedCount} / {grouped.length} Categories
            </p>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div>
            <p className="text-xs text-[#A8A298]">Ballot Status</p>
            <p className="mt-0.5 text-sm font-medium text-[#D4AF37]">
              {settings?.votingOpen ? 'Voting Open' : 'Voting Closed'}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {grouped.length === 0 ? (
        <div className="mt-12 border border-white/10 bg-[#111115] p-12 text-center">
          <h2 className="font-editorial text-2xl text-[#F5F2EB]">
            No Nominees Available for Voting Yet
          </h2>
          <p className="mt-2 text-sm text-[#A8A298]">
            Once the Committee approves nominations for public showcase, ballots will
            appear here by category.
          </p>
        </div>
      ) : (
        <div className="mt-10 space-y-14">
          {grouped.map(({ category, items, totalCatVotes }) => {
            const lockedNomineeId = votedCategories[category.id];
            const hasVotedInCategory = Boolean(lockedNomineeId);

            return (
              <section key={category.id} className="space-y-6">
                <div className="flex flex-col gap-2 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="font-editorial text-3xl font-medium text-[#F5F2EB]">
                      {category.name}
                    </h2>
                    <p className="mt-1 text-sm text-[#A8A298]">
                      {category.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs shrink-0">
                    <span className="font-mono tabular-nums text-[#A8A298]">
                      {totalCatVotes} Total Votes
                    </span>
                    {hasVotedInCategory && (
                      <>
                        <span aria-hidden="true" className="text-white/20">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#10B981]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ballot Recorded</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {items.map((nominee) => {
                    const isMyChoice = lockedNomineeId === nominee.id;
                    const isHighlighted = highlightedNomineeId === nominee.id;
                    const sharePct =
                      totalCatVotes > 0
                        ? Math.round((nominee.voteCount / totalCatVotes) * 100)
                        : 0;

                    return (
                      <article
                        key={nominee.id}
                        className={`flex flex-col justify-between border bg-[#111115] p-5 transition-colors ${
                          isMyChoice || isHighlighted
                            ? 'border-[#D4AF37]'
                            : 'border-white/10'
                        }`}
                      >
                        <div>
                          <div className="flex items-start gap-4">
                            <div className="w-24 shrink-0">
                              <PortraitFrame
                                src={nominee.portraitUrl}
                                name={nominee.nomineeName}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs text-[#D4AF37]">
                                {nominee.nomineeOrg}
                              </p>
                              <h3 className="font-editorial mt-1 text-2xl font-semibold text-[#F5F2EB]">
                                {nominee.nomineeName}
                              </h3>
                              <p className="mt-0.5 text-xs text-[#A8A298]">
                                {nominee.nomineeTitle}
                              </p>
                            </div>
                          </div>

                          <p className="mt-4 line-clamp-3 text-xs leading-relaxed text-[#D6D1C7]">
                            {nominee.impactSummary}
                          </p>
                        </div>

                        <div className="mt-5 space-y-4 border-t border-white/10 pt-4">
                          <div>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono tabular-nums text-[#F5F2EB]">
                                {nominee.voteCount} votes
                              </span>
                              <span className="font-mono tabular-nums text-[#A8A298]">
                                {sharePct}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full bg-[#1D1D24]">
                              <div
                                className="h-full bg-[#D4AF37] transition-all duration-300"
                                style={{ width: `${sharePct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={
                                !settings?.votingOpen ||
                                hasVotedInCategory ||
                                submittingId === nominee.id
                              }
                              onClick={() => handleCastVote(category.id, nominee.id)}
                              className={`flex-1 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                                isMyChoice
                                  ? 'border border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]'
                                  : hasVotedInCategory
                                    ? 'border border-white/10 bg-[#16161B] text-[#A8A298]/60'
                                    : 'bg-[#D4AF37] text-[#0B0B0D] hover:bg-[#E5C158]'
                              }`}
                            >
                              {isMyChoice
                                ? 'Your Vote Recorded'
                                : hasVotedInCategory
                                  ? 'Category Locked'
                                  : submittingId === nominee.id
                                    ? 'Recording...'
                                    : 'Cast Vote'}
                            </button>

                            <button
                              type="button"
                              onClick={() => setShareNominee(nominee)}
                              aria-label={`Share social card for ${nominee.nomineeName}`}
                              className="inline-flex items-center gap-1.5 border border-white/15 bg-[#16161B] px-3 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                              <span>Share Card</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Social Media Endorsement Share Card Modal */}
      {shareNominee && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Social share card for ${shareNominee.nomineeName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-2xl border border-[#D4AF37]/30 bg-[#111115] p-6 md:p-8">
            <button
              type="button"
              onClick={() => setShareNominee(null)}
              aria-label="Close share dialog"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center border border-white/15 text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-xs tracking-widest text-[#D4AF37] uppercase">
              Social Media Endorsement Card
            </p>
            <h2 className="font-editorial mt-1 text-3xl font-semibold text-[#F5F2EB]">
              Share &amp; Rally Votes
            </h2>

            {/* Live Card Preview */}
            <div className="mt-5 grid grid-cols-1 gap-5 border border-[#D4AF37]/30 bg-[#0B0B0D] p-6 sm:grid-cols-12">
              <div className="flex flex-col justify-between sm:col-span-8">
                <div>
                  <p className="text-[11px] tracking-widest text-[#D4AF37] uppercase">
                    {settings?.title ?? 'IIW She Inspires Awards'}
                  </p>
                  <p className="mt-1 text-xs text-[#A8A298]">
                    Popular Choice Nominee · {shareNominee.categoryName}
                  </p>
                  <h3 className="font-editorial mt-3 text-3xl font-semibold text-[#F5F2EB]">
                    {shareNominee.nomineeName}
                  </h3>
                  <p className="mt-1 text-xs text-[#D4AF37]">
                    {shareNominee.nomineeTitle} · {shareNominee.nomineeOrg}
                  </p>
                  <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#D6D1C7]">
                    {shareNominee.impactSummary}
                  </p>
                </div>
                <p className="mt-4 text-xs font-medium text-[#F5F2EB]">
                  Palace of Westminster · Inspiring Indian Women (IIW)
                </p>
              </div>
              <div className="sm:col-span-4">
                <PortraitFrame
                  src={shareNominee.portraitUrl}
                  name={shareNominee.nomineeName}
                />
              </div>
            </div>

            {/* Share Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleDownloadCard(shareNominee)}
                disabled={downloadingPng}
                className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2.5 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{downloadingPng ? 'Rendering PNG...' : 'Download PNG Card'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyShareLink(shareNominee)}
                className="inline-flex items-center gap-2 border border-white/15 bg-[#16161B] px-4 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
                    <span>Copy Voting Link</span>
                  </>
                )}
              </button>

              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                  getShareUrl(shareNominee),
                )}`}
                target="_blank"
                rel="noreferrer"
                className="border border-white/15 bg-[#16161B] px-4 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37]"
              >
                Post to LinkedIn
              </a>

              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                  `Support ${shareNominee.nomineeName} (${shareNominee.nomineeOrg}) in the ${shareNominee.categoryName} category at the ${settings?.title ?? 'IIW She Inspires Awards'}.`,
                )}&url=${encodeURIComponent(getShareUrl(shareNominee))}`}
                target="_blank"
                rel="noreferrer"
                className="border border-white/15 bg-[#16161B] px-4 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37]"
              >
                Share on X
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

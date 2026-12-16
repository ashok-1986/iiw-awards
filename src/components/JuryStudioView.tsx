import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Lock, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  Category,
  JuryWorkspaceNominee,
  UserSession,
} from '../types.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

interface JuryStudioViewProps {
  session: UserSession | null;
  authReady: boolean;
  onSignIn: () => void;
}

const RUBRIC_CRITERIA = [
  { key: 'vision', label: 'Inspiration & Trailblazing Spirit', weight: '25%' },
  { key: 'impact', label: 'Community & Societal Impact', weight: '35%' },
  { key: 'execution', label: 'Resilience & Dedicational Grit', weight: '20%' },
  { key: 'governance', label: 'Evidence & Authenticity', weight: '20%' },
] as const;

export function JuryStudioView({
  session,
  authReady,
  onSignIn,
}: JuryStudioViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [nominees, setNominees] = useState<JuryWorkspaceNominee[]>([]);
  const [filterMode, setFilterMode] = useState<'all' | 'unscored' | 'scored'>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Active rubric form state
  const [visionScore, setVisionScore] = useState(8);
  const [impactScore, setImpactScore] = useState(8);
  const [executionScore, setExecutionScore] = useState(8);
  const [governanceScore, setGovernanceScore] = useState(8);
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const loadWorkspace = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/jury/workspace');
      const data = (await res.json()) as {
        error?: string;
        categories?: Category[];
        nominees?: JuryWorkspaceNominee[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load jury workspace.');
      }
      setCategories(data.categories ?? []);
      const list = data.nominees ?? [];
      setNominees(list);
      if (list.length > 0 && selectedId === null) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load jury evaluations.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && session?.isJury) {
      void loadWorkspace();
    }
  }, [authReady, session?.uid, session?.isJury]);

  const filteredNominees = useMemo(() => {
    return nominees.filter((n) => {
      if (categoryFilter !== 'all' && n.categoryId !== categoryFilter) {
        return false;
      }
      if (filterMode === 'unscored' && n.myScore !== null) return false;
      if (filterMode === 'scored' && n.myScore === null) return false;
      return true;
    });
  }, [nominees, filterMode, categoryFilter]);

  const activeNominee = useMemo(() => {
    return (
      filteredNominees.find((n) => n.id === selectedId) ??
      filteredNominees[0] ??
      null
    );
  }, [filteredNominees, selectedId]);

  useEffect(() => {
    if (!activeNominee) return;
    if (activeNominee.myScore) {
      setVisionScore(activeNominee.myScore.visionScore);
      setImpactScore(activeNominee.myScore.impactScore);
      setExecutionScore(activeNominee.myScore.executionScore);
      setGovernanceScore(activeNominee.myScore.governanceScore);
      setComments(activeNominee.myScore.comments);
    } else {
      setVisionScore(8);
      setImpactScore(8);
      setExecutionScore(8);
      setGovernanceScore(8);
      setComments('');
    }
    setSaveMessage(null);
  }, [activeNominee?.id]);

  const liveWeightedScore = useMemo(() => {
    const val =
      visionScore * 0.25 +
      impactScore * 0.35 +
      executionScore * 0.2 +
      governanceScore * 0.2;
    return val.toFixed(2);
  }, [visionScore, impactScore, executionScore, governanceScore]);

  const scoredCount = useMemo(
    () => nominees.filter((n) => n.myScore !== null).length,
    [nominees],
  );

  const handleSaveScore = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeNominee) return;
    setSaving(true);
    setSaveMessage(null);
    setError(null);

    try {
      const res = await authFetch('/api/jury/scores', {
        method: 'POST',
        body: JSON.stringify({
          nominationId: activeNominee.id,
          visionScore,
          impactScore,
          executionScore,
          governanceScore,
          comments,
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        score?: JuryWorkspaceNominee['myScore'];
      };
      if (!res.ok || !payload.score) {
        throw new Error(payload.error || 'Could not save score.');
      }

      setSaveMessage('Evaluation saved to panel ledger.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save evaluation.');
    } finally {
      setSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-[1100px] px-6 py-16 text-center text-sm text-[#A8A298]">
        Verifying session...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="border border-[#D4AF37]/30 bg-[#111115] p-10 text-center">
          <Lock className="mx-auto h-9 w-9 text-[#D4AF37]" aria-hidden="true" />
          <p className="mt-4 text-xs tracking-widest text-[#D4AF37] uppercase">
            Jury Panel Sign-In
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB]">
            Jury Rating Studio
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-[#A8A298]">
            Sign in with your authorized Google account to evaluate nominees, score
            against the weighted rubric, and record confidential jury comments.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-7 bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  if (!session.isJury) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="border border-white/15 bg-[#111115] p-10 text-center">
          <ShieldAlert
            className="mx-auto h-9 w-9 text-[#F59E0B]"
            aria-hidden="true"
          />
          <h1 className="font-editorial mt-4 text-3xl font-semibold text-[#F5F2EB]">
            Jury Authorization Pending
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#A8A298]">
            You are signed in as <span className="text-[#F5F2EB]">{session.email}</span>,
            which is not currently listed on the active Jury Panel roster. An Awards
            Administrator can authorize your email in the Admin Console.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10">
      {/* Header & Progress Bar */}
      <div className="flex flex-col gap-6 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
            Confidential Deliberation Workspace
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB]">
            Jury Rating Studio
          </h1>
          <p className="mt-1 text-xs text-[#A8A298]">
            Signed in as {session.displayName || session.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="border border-white/10 bg-[#111115] px-4 py-2.5">
            <p className="text-[11px] text-[#A8A298]">Panel Progress</p>
            <p className="font-mono tabular-nums text-sm font-medium text-[#D4AF37]">
              {scoredCount} / {nominees.length} Evaluated
            </p>
          </div>
          <select
            aria-label="Filter by award category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(
                e.target.value === 'all' ? 'all' : Number(e.target.value),
              )
            }
            className="border border-white/15 bg-[#111115] px-3 py-2.5 text-xs text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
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

      {loading && nominees.length === 0 ? (
        <div className="mt-10 border border-white/10 bg-[#111115] p-12 text-center text-sm text-[#A8A298]">
          Loading nominee dossiers...
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Queue */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="grid grid-cols-3 border border-white/10 bg-[#111115] p-1">
              {(
                [
                  ['all', 'All'],
                  ['unscored', 'Unscored'],
                  ['scored', 'Scored'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterMode(id)}
                  className={`py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === id
                      ? 'bg-[#D4AF37] text-[#0B0B0D]'
                      : 'text-[#A8A298] hover:text-[#F5F2EB]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-[680px] space-y-2 overflow-y-auto pr-1">
              {filteredNominees.length === 0 ? (
                <div className="border border-white/10 bg-[#111115] p-6 text-center text-xs text-[#A8A298]">
                  No nominees match the current filter.
                </div>
              ) : (
                filteredNominees.map((nom) => {
                  const selected = activeNominee?.id === nom.id;
                  return (
                    <button
                      key={nom.id}
                      type="button"
                      onClick={() => setSelectedId(nom.id)}
                      className={`w-full border p-4 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#D4AF37] bg-[#16161B]'
                          : 'border-white/10 bg-[#111115] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-[#D4AF37]">
                          {nom.categoryName}
                        </span>
                        {nom.myScore ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#10B981] shrink-0">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            {(nom.myScore.weightedScoreX100 / 100).toFixed(2)}
                          </span>
                        ) : (
                          <span className="text-[#F59E0B] shrink-0">Needs Score</span>
                        )}
                      </div>
                      <p className="font-editorial mt-1.5 text-xl font-medium text-[#F5F2EB]">
                        {nom.nomineeName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#A8A298]">
                        {nom.nomineeTitle} · {nom.nomineeOrg}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Dossier & Evaluation Rubric */}
          <main className="lg:col-span-8">
            {!activeNominee ? (
              <div className="border border-white/10 bg-[#111115] p-12 text-center text-sm text-[#A8A298]">
                Select a nominee from the queue to review and score.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Dossier Header */}
                <div className="grid grid-cols-1 gap-6 border border-white/10 bg-[#111115] p-6 md:grid-cols-12">
                  <div className="md:col-span-4">
                    <PortraitFrame
                      src={activeNominee.portraitUrl}
                      name={activeNominee.nomineeName}
                    />
                  </div>
                  <div className="md:col-span-8">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8A298]">
                      <span className="text-[#D4AF37]">
                        {activeNominee.categoryName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeNominee.referenceCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{activeNominee.status}</span>
                    </div>

                    <h2 className="font-editorial mt-2 text-3xl font-semibold text-[#F5F2EB]">
                      {activeNominee.nomineeName}
                    </h2>
                    <p className="mt-1 text-sm text-[#D6D1C7]">
                      {activeNominee.nomineeTitle} at {activeNominee.nomineeOrg}
                    </p>

                    <div className="mt-5 border-t border-white/10 pt-4">
                      <h3 className="text-xs tracking-wider text-[#A8A298] uppercase">
                        Impact Statement
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#F5F2EB]">
                        {activeNominee.impactSummary}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-white/10 pt-4">
                      <h3 className="text-xs tracking-wider text-[#A8A298] uppercase">
                        Key Achievements
                      </h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#D6D1C7]">
                        {activeNominee.keyAchievements}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Weighted Scoring Rubric Form */}
                <form
                  onSubmit={handleSaveScore}
                  className="border border-[#D4AF37]/25 bg-[#111115] p-6 md:p-8"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <h3 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
                        Jury Evaluation Rubric
                      </h3>
                      <p className="text-xs text-[#A8A298]">
                        Rate each criterion from 1 (Foundational) to 10 (Exceptional)
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#A8A298]">Weighted Score</p>
                      <p className="font-mono tabular-nums text-3xl font-medium text-[#D4AF37]">
                        {liveWeightedScore}
                        <span className="text-sm text-[#A8A298]"> / 10</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                    {RUBRIC_CRITERIA.map((item) => {
                      const val =
                        item.key === 'vision'
                          ? visionScore
                          : item.key === 'impact'
                            ? impactScore
                            : item.key === 'execution'
                              ? executionScore
                              : governanceScore;
                      const setter =
                        item.key === 'vision'
                          ? setVisionScore
                          : item.key === 'impact'
                            ? setImpactScore
                            : item.key === 'execution'
                              ? setExecutionScore
                              : setGovernanceScore;

                      return (
                        <div
                          key={item.key}
                          className="border border-white/10 bg-[#16161B] p-4"
                        >
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-medium text-[#F5F2EB]">
                              {item.label}
                            </label>
                            <span className="font-mono text-xs text-[#A8A298]">
                              Weight {item.weight}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-3">
                            <input
                              type="range"
                              min={1}
                              max={10}
                              step={1}
                              value={val}
                              onChange={(e) => setter(Number(e.target.value))}
                              className="w-full accent-[#D4AF37]"
                            />
                            <span className="font-mono tabular-nums w-8 text-right text-lg font-medium text-[#D4AF37]">
                              {val}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-6">
                    <label
                      htmlFor="jury-comments"
                      className="block text-xs font-medium text-[#A8A298]"
                    >
                      Confidential Jury Deliberation Comments *
                    </label>
                    <textarea
                      id="jury-comments"
                      required
                      minLength={5}
                      rows={4}
                      value={comments}
                      onChange={(e) => setComments(e.target.value)}
                      placeholder="Summarize strengths, governance observations, and comparative rationale..."
                      className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-3 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  {saveMessage && (
                    <p className="mt-4 text-xs font-medium text-[#10B981]">
                      {saveMessage}
                    </p>
                  )}

                  <div className="mt-6 flex items-center justify-between gap-4">
                    <p className="text-xs text-[#A8A298]">
                      Panel Evaluations Recorded:{' '}
                      <span className="font-mono tabular-nums text-[#F5F2EB]">
                        {activeNominee.panelCount}
                      </span>
                      {activeNominee.panelAverage !== null && (
                        <>
                          {' '}
                          · Panel Avg:{' '}
                          <span className="font-mono tabular-nums text-[#D4AF37]">
                            {activeNominee.panelAverage.toFixed(2)}
                          </span>
                        </>
                      )}
                    </p>

                    <button
                      type="submit"
                      disabled={saving}
                      className="bg-[#D4AF37] px-6 py-2.5 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {saving
                        ? 'Saving Evaluation...'
                        : activeNominee.myScore
                          ? 'Update Evaluation'
                          : 'Submit Evaluation'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

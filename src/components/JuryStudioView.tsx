import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Clock, KeyRound, Lock, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { EvidenceList } from './EvidenceList.tsx';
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
  onSignOut: () => void;
  onSessionChange: (user: UserSession | null) => void;
}

const RUBRIC_CRITERIA = [
  { key: 'vision', label: 'Inspiration & Trailblazing Spirit', weight: '25%' },
  { key: 'impact', label: 'Community & Societal Impact', weight: '30%' },
  { key: 'execution', label: 'Resilience & Dedicational Grit', weight: '15%' },
  { key: 'governance', label: 'Evidence & Authenticity', weight: '15%' },
  { key: 'xFactor', label: 'X-Factor', weight: '15%' },
] as const;

export function JuryStudioView({
  session,
  authReady,
  onSignIn,
  onSignOut,
  onSessionChange,
}: JuryStudioViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [nominees, setNominees] = useState<JuryWorkspaceNominee[]>([]);
  const [nominationsStillOpen, setNominationsStillOpen] = useState(false);
  const [nominationsCloseAt, setNominationsCloseAt] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'unscored' | 'scored'>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Non-Google Access Code Sign-In state
  const [codeEmail, setCodeEmail] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [codeSigningIn, setCodeSigningIn] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Active rubric form state
  const [visionScore, setVisionScore] = useState<number | null>(null);
  const [impactScore, setImpactScore] = useState<number | null>(null);
  const [executionScore, setExecutionScore] = useState<number | null>(null);
  const [governanceScore, setGovernanceScore] = useState<number | null>(null);
  const [xFactorScore, setXFactorScore] = useState<number | null>(null);
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleAccessCodeSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setCodeSigningIn(true);
    try {
      const res = await fetch('/api/auth/jury-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: codeEmail, accessCode }),
      });
      const payload = (await res.json()) as { error?: string; user?: UserSession };
      if (!res.ok || !payload.user) {
        throw new Error(payload.error || 'Unable to sign in.');
      }
      setAccessCode('');
      onSessionChange(payload.user);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setCodeSigningIn(false);
    }
  };

  const loadWorkspace = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/jury/workspace');
      const data = (await res.json()) as {
        error?: string;
        nominationsStillOpen?: boolean;
        nominationsCloseAt?: string | null;
        categories?: Category[];
        nominees?: JuryWorkspaceNominee[];
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load jury workspace.');
      }
      setNominationsStillOpen(Boolean(data.nominationsStillOpen));
      setNominationsCloseAt(data.nominationsCloseAt ?? null);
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
      const submitted = n.myScore !== null && !n.myScore.isDraft;
      if (filterMode === 'unscored' && submitted) return false;
      if (filterMode === 'scored' && !submitted) return false;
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
      setXFactorScore(activeNominee.myScore.xFactorScore ?? null);
      setComments(activeNominee.myScore.comments);
    } else {
      setVisionScore(null);
      setImpactScore(null);
      setExecutionScore(null);
      setGovernanceScore(null);
      setXFactorScore(null);
      setComments('');
    }
    setSaveMessage(null);
  }, [activeNominee?.id]);

  // Every criterion starts blank, so a score only exists once the juror picks it.
  const liveWeightedScore = useMemo(() => {
    if (
      visionScore === null ||
      impactScore === null ||
      executionScore === null ||
      governanceScore === null ||
      xFactorScore === null
    ) {
      return null;
    }
    const val =
      visionScore * 5 +
      impactScore * 6 +
      executionScore * 3 +
      governanceScore * 3 +
      xFactorScore * 3;
    return String(val);
  }, [visionScore, impactScore, executionScore, governanceScore, xFactorScore]);

  const scoredCount = useMemo(
    () => nominees.filter((n) => n.myScore !== null && !n.myScore.isDraft).length,
    [nominees],
  );

  const saveScore = async (isDraft: boolean) => {
    if (!activeNominee || liveWeightedScore === null) return;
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
          xFactorScore,
          comments,
          isDraft,
        }),
      });
      const payload = (await res.json()) as {
        error?: string;
        score?: JuryWorkspaceNominee['myScore'];
      };
      if (!res.ok || !payload.score) {
        throw new Error(payload.error || 'Could not save score.');
      }

      setSaveMessage(
        isDraft
          ? 'Saved for later. It will not count until you submit it.'
          : 'Evaluation saved to panel ledger.',
      );
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save score.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveScore = (e: FormEvent) => {
    e.preventDefault();
    void saveScore(false);
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-[1100px] px-6 py-16 text-center text-sm text-[#6E6164]">
        Verifying Jury credentials...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-[920px] px-6 py-16">
        <div className="text-center">
          <Lock className="mx-auto h-9 w-9 text-[#7A1426]" aria-hidden="true" />
          <p className="mt-4 text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
            Confidential Jury &amp; Admin Access
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
            Jury Evaluation Studio
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#4A3F42]">
            Candidate profiles and scoring are strictly private to authorized Jury Panel
            members and IIW Administrators once nominations close.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Option 1: Google Sign-In */}
          <div className="royal-gloss-card flex flex-col justify-between border border-[#C59B27]/50 p-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#8C6A12] uppercase">
                Option 1 · Google / GSuite
              </p>
              <h2 className="font-editorial mt-2 text-2xl font-semibold text-[#1E1619]">
                Sign In with Google
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[#4A3F42]">
                Recommended for Administrators and Jury members whose authorized email
                is a Gmail or Google Workspace account.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="royal-gloss-btn-crimson mt-7 w-full px-6 py-3 text-sm font-semibold text-[#FBF8F3] cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>

          {/* Option 2: Non-Google Email + Access Code */}
          <form
            onSubmit={handleAccessCodeSignIn}
            className="royal-gloss-card border border-[#C59B27]/50 p-8"
          >
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#8C6A12] uppercase">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Option 2 · Non-Google Jury</span>
            </div>
            <h2 className="font-editorial mt-2 text-2xl font-semibold text-[#1E1619]">
              Email &amp; Access Code
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#4A3F42]">
              Use Outlook, Yahoo, iCloud, or Microsoft 365? Enter the authorized email
              and personal Access Code provided by the IIW Administrator.
            </p>

            <div className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="jury-email"
                  className="block text-xs font-semibold text-[#4A3F42]"
                >
                  Authorized Email
                </label>
                <input
                  id="jury-email"
                  type="email"
                  required
                  value={codeEmail}
                  onChange={(e) => setCodeEmail(e.target.value)}
                  placeholder="juror@outlook.com"
                  className="mt-1 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3.5 py-2.5 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="jury-access-code"
                  className="block text-xs font-semibold text-[#4A3F42]"
                >
                  Personal Access Code
                </label>
                <input
                  id="jury-access-code"
                  type="password"
                  required
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                  placeholder="IIW-XXXX-XXXX"
                  className="mt-1 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-3.5 py-2.5 font-mono text-sm tracking-wider text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                />
              </div>
            </div>

            {codeError && (
              <p
                role="alert"
                className="mt-3 border border-[#991B1B]/35 bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
              >
                {codeError}
              </p>
            )}

            <button
              type="submit"
              disabled={codeSigningIn}
              className="royal-gloss-btn-gold mt-5 w-full px-6 py-3 text-sm font-semibold text-[#1E1619] disabled:opacity-50 cursor-pointer"
            >
              {codeSigningIn ? 'Verifying...' : 'Enter Jury Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!session.isJury) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-16">
        <div className="royal-gloss-card border border-[#E0D4C1] p-10 text-center">
          <ShieldAlert className="mx-auto h-9 w-9 text-[#92400E]" aria-hidden="true" />
          <h1 className="font-editorial mt-4 text-3xl font-semibold text-[#1E1619]">
            Jury Authorization Required
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-[#4A3F42]">
            Signed in as <span className="font-medium text-[#1E1619]">{session.email}</span>. This
            account is not currently on the authorized Jury Panel roster. Contact the
            IIW Administrator to grant access.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-6 border border-[#D4C5AE] bg-[#FFFDFA] px-5 py-2.5 text-xs font-semibold text-[#1E1619] hover:border-[#7A1426] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1320px] px-6 py-10">
      <div className="flex flex-col gap-5 border-b border-[#C59B27]/40 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8C6A12] uppercase">
            Confidential Jury Panel
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
            Jury Rating Studio
          </h1>
          <p className="mt-1 text-xs text-[#6E6164]">
            Signed in as {session.email}
            {session.authMethod === 'access_code' ? ' (Access Code)' : ''} · {scoredCount} /{' '}
            {nominees.length} dossiers scored
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!nominationsStillOpen && (
            <select
              aria-label="Filter nominees by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(
                  e.target.value === 'all' ? 'all' : Number(e.target.value),
                )
              }
              className="border border-[#D4C5AE] bg-[#FFFDFA] px-3 py-2.5 text-xs text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-xs font-semibold text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619] cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 border border-[#991B1B]/40 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      {nominationsStillOpen ? (
        <div className="royal-gloss-card mx-auto mt-10 max-w-2xl border border-[#C59B27]/50 p-10 text-center">
          <Clock className="mx-auto h-9 w-9 text-[#8C6A12]" aria-hidden="true" />
          <h2 className="font-editorial mt-4 text-3xl font-semibold text-[#1E1619]">
            Nominations Are Still Open
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A3F42]">
            Your Jury access is confirmed and active. Candidate dossiers and scoring
            sheets will unlock automatically once the nomination window closes
            {nominationsCloseAt && !Number.isNaN(Date.parse(nominationsCloseAt))
              ? ` on ${new Date(nominationsCloseAt).toLocaleString('en-GB', {
                  dateStyle: 'long',
                  timeStyle: 'short',
                })}`
              : ''}.
          </p>
        </div>
      ) : loading && nominees.length === 0 ? (
        <div className="royal-gloss-card mt-10 border border-[#E0D4C1] p-12 text-center text-sm text-[#6E6164]">
          Loading nominee dossiers...
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Queue */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="grid grid-cols-3 border border-[#E0D4C1] bg-[#F1EAE0] p-1">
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
                  className={`py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === id
                      ? 'bg-[#7A1426] text-[#FBF8F3]'
                      : 'text-[#4A3F42] hover:text-[#1E1619]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-[680px] space-y-2 overflow-y-auto pr-1">
              {filteredNominees.length === 0 ? (
                <div className="border border-[#E0D4C1] bg-[#FFFDFA] p-6 text-center text-xs text-[#6E6164]">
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
                          ? 'border-[#C59B27] bg-[#FAF6EE] shadow-sm'
                          : 'border-[#E0D4C1] bg-[#FFFDFA] hover:border-[#C59B27]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-[#8C6A12]">
                          {nom.categoryName}
                        </span>
                        {nom.myScore && !nom.myScore.isDraft ? (
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-[#166534] shrink-0">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            {nom.myScore.weightedScoreX100 / 100}
                          </span>
                        ) : (
                          <span className="font-medium text-[#92400E] shrink-0">
                            {nom.myScore ? 'Draft Saved' : 'Needs Score'}
                          </span>
                        )}
                      </div>
                      <p className="font-editorial mt-1.5 text-xl font-semibold text-[#1E1619]">
                        {nom.nomineeName}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#6E6164]">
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
              <div className="border border-[#E0D4C1] bg-[#FFFDFA] p-12 text-center text-sm text-[#6E6164]">
                Select a nominee from the queue to review and score.
              </div>
            ) : (
              <div className="space-y-6">
                {/* Dossier Header */}
                <div className="grid grid-cols-1 gap-6 border border-[#E0D4C1] bg-[#FFFDFA] p-6 shadow-[0_2px_12px_rgba(74,14,27,0.04)] md:grid-cols-12">
                  <div className="md:col-span-4">
                    <PortraitFrame
                      src={activeNominee.portraitUrl}
                      name={activeNominee.nomineeName}
                    />
                  </div>
                  <div className="md:col-span-8">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6164]">
                      <span className="font-semibold text-[#8C6A12]">
                        {activeNominee.categoryName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeNominee.referenceCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{activeNominee.status}</span>
                    </div>

                    <h2 className="font-editorial mt-2 text-3xl font-semibold text-[#1E1619]">
                      {activeNominee.nomineeName}
                    </h2>
                    <p className="mt-1 text-sm text-[#4A3F42]">
                      {activeNominee.nomineeTitle} at {activeNominee.nomineeOrg}
                    </p>

                    <div className="mt-5 border-t border-[#E0D4C1] pt-4">
                      <h3 className="text-xs font-semibold tracking-wider text-[#7A1426] uppercase">
                        Impact Statement
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#1E1619]">
                        {activeNominee.impactSummary}
                      </p>
                    </div>

                    <div className="mt-5 border-t border-[#E0D4C1] pt-4">
                      <h3 className="text-xs font-semibold tracking-wider text-[#7A1426] uppercase">
                        Key Achievements
                      </h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#4A3F42]">
                        {activeNominee.keyAchievements}
                      </p>
                    </div>
                  </div>
                </div>

                <section className="border border-[#E0D4C1] bg-[#FFFDFA] p-6 shadow-[0_2px_12px_rgba(74,14,27,0.04)]">
                  <h3 className="text-xs font-semibold tracking-wider text-[#7A1426] uppercase">
                    Supporting Evidence
                  </h3>
                  <EvidenceList key={activeNominee.id} items={activeNominee.evidence} />
                </section>

                {/* Weighted Scoring Rubric Form */}
                <form
                  onSubmit={handleSaveScore}
                  className="border border-[#C59B27]/50 bg-[#FFFDFA] p-6 md:p-8 shadow-[0_2px_12px_rgba(74,14,27,0.04)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E0D4C1] pb-4">
                    <div>
                      <h3 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                        Jury Evaluation Rubric
                      </h3>
                      <p className="text-xs text-[#6E6164]">
                        Rate each criterion from 1 (Insufficient) to 5 (Exceptional)
                      </p>
                      <a
                        href="/rubric.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-block text-xs font-semibold text-[#7A1426] underline"
                      >
                        See what each score means
                      </a>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#6E6164]">Weighted Score</p>
                      <p className="font-mono tabular-nums text-3xl font-semibold text-[#7A1426]">
                        {liveWeightedScore ?? '–'}
                        <span className="text-sm text-[#6E6164]"> / 100</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                    {RUBRIC_CRITERIA.map((item) => {
                      const val =
                        item.key === 'xFactor'
                          ? xFactorScore
                          : item.key === 'vision'
                          ? visionScore
                          : item.key === 'impact'
                            ? impactScore
                            : item.key === 'execution'
                              ? executionScore
                              : governanceScore;
                      const setter =
                        item.key === 'xFactor'
                          ? setXFactorScore
                          : item.key === 'vision'
                          ? setVisionScore
                          : item.key === 'impact'
                            ? setImpactScore
                            : item.key === 'execution'
                              ? setExecutionScore
                              : setGovernanceScore;

                      return (
                        <div
                          key={item.key}
                          className="border border-[#E0D4C1] bg-[#F8F4EC] p-4"
                        >
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-[#1E1619]">
                              {item.label}
                            </label>
                            <span className="font-mono text-xs text-[#6E6164]">
                              Weight {item.weight}
                            </span>
                          </div>
                          <div
                            role="group"
                            aria-label={item.label}
                            className="mt-3 grid grid-cols-5 gap-2"
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                aria-pressed={val === n}
                                onClick={() => setter(n)}
                                className={`border py-2 font-mono tabular-nums text-base font-semibold transition-colors cursor-pointer ${
                                  val === n
                                    ? 'border-[#7A1426] bg-[#7A1426] text-[#FBF8F3]'
                                    : 'border-[#D4C5AE] bg-[#FFFDFA] text-[#7A1426] hover:border-[#7A1426]'
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-6">
                    <label
                      htmlFor="jury-comments"
                      className="block text-xs font-semibold text-[#4A3F42]"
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
                      placeholder="Summarize strengths, impact observations, and comparative rationale..."
                      className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-3 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                    />
                  </div>

                  {liveWeightedScore === null && (
                    <p className="mt-4 text-xs text-[#6E6164]">
                      Rate all five criteria to save or submit.
                    </p>
                  )}

                  {saveMessage && (
                    <p className="mt-4 text-xs font-semibold text-[#166534]">
                      {saveMessage}
                    </p>
                  )}

                  <div className="mt-6 flex items-center justify-between gap-4">
                    <p className="text-xs text-[#6E6164]">
                      Panel Evaluations Recorded:{' '}
                      <span className="font-mono tabular-nums font-medium text-[#1E1619]">
                        {activeNominee.panelCount}
                      </span>
                      {activeNominee.panelAverage !== null && (
                        <>
                          {' '}
                          · Panel Avg:{' '}
                          <span className="font-mono tabular-nums font-semibold text-[#7A1426]">
                            {activeNominee.panelAverage.toFixed(2)}
                          </span>
                        </>
                      )}
                    </p>

                    <div className="flex flex-wrap justify-end gap-3">
                    {(!activeNominee.myScore || activeNominee.myScore.isDraft) && (
                      <button
                        type="button"
                        disabled={saving || liveWeightedScore === null}
                        onClick={() => void saveScore(true)}
                        className="border border-[#7A1426] bg-[#FFFDFA] px-6 py-2.5 text-xs font-semibold text-[#7A1426] hover:bg-[#F8F4EC] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        Save and Review Later
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving || liveWeightedScore === null}
                      className="bg-[#7A1426] px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {saving
                        ? 'Saving Evaluation...'
                        : activeNominee.myScore && !activeNominee.myScore.isDraft
                          ? 'Update Evaluation'
                          : 'Submit Evaluation'}
                    </button>
                    </div>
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

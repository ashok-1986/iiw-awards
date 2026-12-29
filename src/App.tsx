import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ConsentBanner,
  type ConsentPreferences,
} from './components/ConsentBanner.tsx';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { JuryStudioView } from './components/JuryStudioView.tsx';
import { NominationFormView } from './components/NominationFormView.tsx';
import { PrivacyNoticeView } from './components/PrivacyNoticeView.tsx';
import { PublicVotingView } from './components/PublicVotingView.tsx';
import { ShowcaseView } from './components/ShowcaseView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WinnerRsvpView } from './components/WinnerRsvpView.tsx';
import { Lock } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AppView,
  Category,
  EventSettings,
  PublicNominee,
  UserSession,
} from './types.ts';

const CONSENT_STORAGE_KEY = 'iiw_gdpr_consent_v1';

function readStoredConsent(): ConsentPreferences | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentPreferences>;
    if (
      typeof parsed.preferences === 'boolean' &&
      typeof parsed.analytics === 'boolean' &&
      typeof parsed.updatedAt === 'string'
    ) {
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        necessary: true,
        preferences: parsed.preferences,
        analytics: parsed.analytics,
        status:
          parsed.status === 'accepted' ||
          parsed.status === 'rejected' ||
          parsed.status === 'custom'
            ? parsed.status
            : 'custom',
        updatedAt: parsed.updatedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function getOrCreateVoterToken(): string {
  const key = 'iiw_voter_token_v1';
  const existing = window.localStorage.getItem(key);
  if (existing && existing.length >= 12) {
    return existing;
  }
  const generated =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `v_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  window.localStorage.setItem(key, generated);
  return generated;
}

function parseHashRoute(): {
  view: AppView;
  rsvpCode?: string;
  highlightedNomineeId?: number | null;
} {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw) return { view: 'nominate' };
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  const validViews: AppView[] = [
    'showcase',
    'nominate',
    'vote',
    'jury',
    'rsvp',
    'admin',
    'privacy',
  ];
  const view = validViews.includes(pathPart as AppView)
    ? (pathPart as AppView)
    : 'nominate';
  const rsvpCode = params.get('code') || undefined;
  const nomineeParam = params.get('nominee');
  const highlightedNomineeId = nomineeParam ? Number(nomineeParam) : null;
  return { view, rsvpCode, highlightedNomineeId };
}

export default function App() {
  const initialRoute = parseHashRoute();
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [rsvpCode, setRsvpCode] = useState<string | undefined>(
    initialRoute.rsvpCode,
  );
  const [highlightedNomineeId, setHighlightedNomineeId] = useState<
    number | null
  >(initialRoute.highlightedNomineeId ?? null);

  const [voterToken] = useState<string>(() => getOrCreateVoterToken());
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [nominees, setNominees] = useState<PublicNominee[]>([]);
  const [votedCategories, setVotedCategories] = useState<Record<number, number>>(
    {},
  );
  const [evidenceEnabled, setEvidenceEnabled] = useState(false);
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<UserSession | null>(null);
  const [consent, setConsent] = useState<ConsentPreferences | null>(() =>
    readStoredConsent(),
  );
  const [consentModalOpen, setConsentModalOpen] = useState(false);

  const handleSaveConsent = (next: ConsentPreferences) => {
    setConsent(next);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadPublicData = useCallback(async () => {
    setPublicError(null);
    try {
      const res = await authFetch(
        `/api/public/bootstrap?voterToken=${encodeURIComponent(voterToken)}`,
      );
      const data = (await res.json()) as {
        error?: string;
        settings?: EventSettings | null;
        categories?: Category[];
        nominees?: PublicNominee[];
        votedCategories?: Record<number, number>;
        evidenceEnabled?: boolean;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load awards data.');
      }
      setSettings(data.settings ?? null);
      setCategories(data.categories ?? []);
      setNominees(data.nominees ?? []);
      setVotedCategories(data.votedCategories ?? {});
      setEvidenceEnabled(Boolean(data.evidenceEnabled));
    } catch (err) {
      setPublicError(
        err instanceof Error ? err.message : 'Unable to connect to awards server.',
      );
    } finally {
      setLoadingPublic(false);
    }
  }, [voterToken]);

  useEffect(() => {
    if (!authReady) return;
    void loadPublicData();
  }, [authReady, session?.uid, session?.isJury, session?.isAdmin, loadPublicData]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveView(parsed.view);
      if (parsed.rsvpCode) setRsvpCode(parsed.rsvpCode);
      if (parsed.highlightedNomineeId !== undefined) {
        setHighlightedNomineeId(parsed.highlightedNomineeId ?? null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        // Also check if a non-Google Jury member has an active HttpOnly access-code session cookie
        try {
          const cookieRes = await fetch('/api/auth/me', {
            credentials: 'include',
          });
          if (cookieRes.ok) {
            const data = (await cookieRes.json()) as { user?: UserSession };
            setSession(data.user ?? null);
          } else {
            setSession(null);
          }
        } catch {
          setSession(null);
        } finally {
          setAuthReady(true);
        }
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data = (await res.json()) as { user?: UserSession };
          setSession(data.user ?? null);
        } else {
          setSession(null);
        }
      } catch {
        setSession(null);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  const navigateTo = (view: AppView, extraHash?: string) => {
    setActiveView(view);
    window.location.hash = extraHash ? `${view}?${extraHash}` : view;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in cancelled or failed:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/jury-logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Ignore logout network error
    }
    try {
      await logOut();
    } catch {
      // Ignore if not signed into Firebase
    }
    setSession(null);
    setNominees([]);
    setVotedCategories({});
  };

  const authHeaderProvider = async (): Promise<Record<string, string>> => {
    const current = auth.currentUser;
    if (!current) return {};
    const token = await current.getIdToken();
    return { Authorization: `Bearer ${token}` };
  };

  const canViewCandidates = Boolean(
    session?.isAdmin || (session?.isJury && !settings?.nominationsOpen),
  );

  return (
    <div className="royal-bg-glow flex min-h-screen flex-col bg-[#F8F4EC] text-[#1E1619]">
      <TopBar
        brandTitle={settings?.title ?? 'IIW She Inspires Awards'}
        activeView={activeView}
        onNavigate={(v) => navigateTo(v)}
        session={session}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        {publicError && (
          <div className="mx-auto mt-6 max-w-[1320px] px-6">
            <div
              role="alert"
              className="flex items-center justify-between gap-4 border border-[#991B1B]/40 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              <span>{publicError}</span>
              <button
                type="button"
                onClick={() => void loadPublicData()}
                className="border border-[#991B1B]/35 px-3 py-1 text-xs font-semibold text-[#991B1B] cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {loadingPublic ? (
          <div className="mx-auto max-w-[1320px] px-6 py-24 text-center text-sm text-[#6E6164]">
            Loading IIW She Inspires Awards...
          </div>
        ) : (
          <>
            {activeView === 'showcase' &&
              (canViewCandidates ? (
                <ShowcaseView
                  settings={settings}
                  categories={categories}
                  nominees={nominees}
                  onNavigate={(v) => navigateTo(v)}
                  onSelectNomineeForVote={(nom) => {
                    setHighlightedNomineeId(nom.id);
                    navigateTo('vote', `nominee=${nom.id}`);
                  }}
                />
              ) : (
                <div className="mx-auto max-w-[720px] px-6 py-20">
                  <div className="royal-gloss-card border border-[#C59B27]/50 p-10 text-center">
                    <Lock className="mx-auto h-9 w-9 text-[#7A1426]" aria-hidden="true" />
                    <p className="mt-4 text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
                      Confidential Jury Review
                    </p>
                    <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
                      Candidates Are Private to the Jury
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-sm text-[#4A3F42]">
                      {session?.isJury
                        ? 'Nominations are currently open. Candidate profiles become available to the Jury Panel after the nomination deadline closes.'
                        : 'Only authorized Jury Panel members and IIW Administrators may view and evaluate nominees after nominations close.'}
                    </p>
                    <div className="mt-8 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigateTo('nominate')}
                        className="royal-gloss-btn-crimson px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
                      >
                        Go to Nominations
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTo('jury')}
                        className="border border-[#C59B27] bg-[#FFFDFA] px-6 py-2.5 text-xs font-semibold text-[#7A1426] hover:bg-[#F1EAE0] cursor-pointer"
                      >
                        Jury / Admin Sign In
                      </button>
                    </div>
                  </div>
                </div>
              ))}

            {activeView === 'nominate' && (
              <NominationFormView
                settings={settings}
                categories={categories}
                evidenceEnabled={evidenceEnabled}
                isAuthorizedReviewer={Boolean(session?.isAdmin || session?.isJury)}
                draftAllowed={Boolean(consent?.preferences)}
                onSubmitted={() => void loadPublicData()}
                onNavigate={(v) => navigateTo(v)}
                authHeaderProvider={authHeaderProvider}
              />
            )}

            {activeView === 'vote' &&
              (canViewCandidates ? (
                <PublicVotingView
                  settings={settings}
                  categories={categories}
                  nominees={nominees}
                  votedCategories={votedCategories}
                  voterToken={voterToken}
                  highlightedNomineeId={highlightedNomineeId}
                  onVoteRecorded={(categoryId, nominationId, newCount) => {
                    setVotedCategories((prev) => ({
                      ...prev,
                      [categoryId]: nominationId,
                    }));
                    setNominees((prev) =>
                      prev.map((n) =>
                        n.id === nominationId ? { ...n, voteCount: newCount } : n,
                      ),
                    );
                  }}
                />
              ) : (
                <div className="mx-auto max-w-[720px] px-6 py-20">
                  <div className="royal-gloss-card border border-[#C59B27]/50 p-10 text-center">
                    <Lock className="mx-auto h-9 w-9 text-[#7A1426]" aria-hidden="true" />
                    <p className="mt-4 text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
                      Restricted Jury Voting
                    </p>
                    <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
                      Jury Access Required to Vote
                    </h1>
                    <p className="mx-auto mt-3 max-w-md text-sm text-[#4A3F42]">
                      {session?.isJury
                        ? 'Voting unlocks automatically once the nomination closing deadline passes.'
                        : 'Only authorized Jury Panelists can view candidates and cast votes after nominations close.'}
                    </p>
                    <div className="mt-8 flex flex-wrap justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => navigateTo('nominate')}
                        className="royal-gloss-btn-crimson px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
                      >
                        Return to Nominations
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTo('jury')}
                        className="border border-[#C59B27] bg-[#FFFDFA] px-6 py-2.5 text-xs font-semibold text-[#7A1426] hover:bg-[#F1EAE0] cursor-pointer"
                      >
                        Jury / Admin Sign In
                      </button>
                    </div>
                  </div>
                </div>
              ))}

            {activeView === 'jury' && (
              <JuryStudioView
                session={session}
                authReady={authReady}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onSessionChange={(nextUser) => setSession(nextUser)}
              />
            )}

            {activeView === 'privacy' && <PrivacyNoticeView />}

            {activeView === 'rsvp' && <WinnerRsvpView initialCode={rsvpCode} />}

            {activeView === 'admin' && (
              <AdminDashboardView
                session={session}
                authReady={authReady}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onDataChanged={() => void loadPublicData()}
                onOpenRsvpCode={(code) => {
                  setRsvpCode(code);
                  navigateTo('rsvp', `code=${code}`);
                }}
              />
            )}
          </>
        )}
      </main>

      <footer
        className={`mt-20 border-t-2 border-[#C59B27]/65 bg-[#4A0E1B] py-12 text-[#FBF8F3] no-print ${
          consent === null && !consentModalOpen ? 'pb-44 lg:pb-36' : ''
        }`}
      >
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-8 px-6 lg:flex-row lg:items-center">
          <div>
            <p className="font-editorial text-xl font-medium text-[#E5C158]">
              {settings?.title ?? 'IIW She Inspires Awards'}
            </p>
            <p className="mt-1 text-xs text-[#F1EAE0]">
              Organized by Inspiring Indian Women (IIW)
            </p>
            <p className="mt-1 text-xs text-[#E5DCCD]/80">
              {settings?.venueName ??
                'Palace of Westminster (Houses of Parliament)'}{' '}
              · {settings?.ceremonyDate ?? 'International Women’s Day'}
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-5 text-xs text-[#F1EAE0]">
              <button
                type="button"
                onClick={() => navigateTo('nominate')}
                className="hover:text-[#E5C158] cursor-pointer"
              >
                Nominate
              </button>
              <button
                type="button"
                onClick={() => navigateTo('jury')}
                className="hover:text-[#E5C158] cursor-pointer"
              >
                Jury Portal
              </button>
              {session?.isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => navigateTo('showcase')}
                    className="hover:text-[#E5C158] cursor-pointer"
                  >
                    Showcase
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('rsvp')}
                    className="hover:text-[#E5C158] cursor-pointer"
                  >
                    Winner RSVP
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('admin')}
                    className="hover:text-[#E5C158] cursor-pointer"
                  >
                    Admin Console
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#E5DCCD]/85">
              <a
                href="https://inspiringindianwomen.org/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#FBF8F3]"
              >
                inspiringindianwomen.org
              </a>
              <a
                href="https://inspiringindianwomen.org/awards/"
                target="_blank"
                rel="noreferrer"
                className="text-[#E5C158] hover:text-[#F3D982]"
              >
                IIW Awards Page
              </a>
              <a
                href="https://inspiringindianwomen.org/about-us/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#FBF8F3]"
              >
                About IIW
              </a>
              <a
                href="https://inspiringindianwomen.org/events/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#FBF8F3]"
              >
                Events
              </a>
              <a
                href="https://inspiringindianwomen.org/contact-us/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#FBF8F3]"
              >
                Contact IIW
              </a>
              <button
                type="button"
                onClick={() => setConsentModalOpen(true)}
                className="text-[#F1EAE0] underline underline-offset-4 hover:text-[#E5C158] cursor-pointer"
              >
                Privacy &amp; GDPR Consent
              </button>
              <a href="#privacy" className="text-[#F1EAE0] underline underline-offset-4 hover:text-[#E5C158]">
                Privacy Notice
              </a>
            </div>
          </div>
        </div>

        <div className="mx-auto mt-8 max-w-[1320px] border-t border-[#D4AF37]/25 px-6 pt-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <a
              href="https://alchemetryx.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Alchemetryx — Official Digital Solutions Partner"
              className="group inline-flex flex-wrap items-center gap-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5C158]"
            >
              <span className="text-xs font-medium tracking-[0.14em] text-[#E5DCCD] uppercase transition-colors group-hover:text-[#E5C158]">
                Official Digital Solutions Partner
              </span>
              <span aria-hidden="true" className="hidden h-10 w-px bg-[#D4AF37]/30 sm:block" />
              <img
                src="/assets/aistudio/main-logo-yellow_2x_25d2d573.png"
                alt="Alchemetryx — Official Digital Solutions Partner"
                className="partner-logo-animated h-[100px] w-auto max-w-full object-contain opacity-95 group-hover:opacity-100"
              />
            </a>
            <span className="text-xs text-[#E5DCCD]/80">
              IIW She Inspires Awards · Houses of Parliament
            </span>
          </div>
        </div>
      </footer>

      <ConsentBanner
        consent={consent}
        isPreferencesOpen={consentModalOpen}
        onOpenPreferences={() => setConsentModalOpen(true)}
        onClosePreferences={() => setConsentModalOpen(false)}
        onSaveConsent={handleSaveConsent}
      />
    </div>
  );
}

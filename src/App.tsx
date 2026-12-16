import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { JuryStudioView } from './components/JuryStudioView.tsx';
import { NominationFormView } from './components/NominationFormView.tsx';
import { PublicVotingView } from './components/PublicVotingView.tsx';
import { ShowcaseView } from './components/ShowcaseView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WinnerRsvpView } from './components/WinnerRsvpView.tsx';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AppView,
  Category,
  EventSettings,
  PublicNominee,
  UserSession,
} from './types.ts';

function getOrCreateVoterToken(): string {
  const key = 'aurelia_voter_token_v1';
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
  if (!raw) return { view: 'showcase' };
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  const validViews: AppView[] = [
    'showcase',
    'nominate',
    'vote',
    'jury',
    'rsvp',
    'admin',
  ];
  const view = validViews.includes(pathPart as AppView)
    ? (pathPart as AppView)
    : 'showcase';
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
  const [loadingPublic, setLoadingPublic] = useState(true);
  const [publicError, setPublicError] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<UserSession | null>(null);

  const loadPublicData = useCallback(async () => {
    setPublicError(null);
    try {
      const res = await fetch(
        `/api/public/bootstrap?voterToken=${encodeURIComponent(voterToken)}`,
      );
      const data = (await res.json()) as {
        error?: string;
        settings?: EventSettings | null;
        categories?: Category[];
        nominees?: PublicNominee[];
        votedCategories?: Record<number, number>;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load awards data.');
      }
      setSettings(data.settings ?? null);
      setCategories(data.categories ?? []);
      setNominees(data.nominees ?? []);
      setVotedCategories(data.votedCategories ?? {});
    } catch (err) {
      setPublicError(
        err instanceof Error ? err.message : 'Unable to connect to awards server.',
      );
    } finally {
      setLoadingPublic(false);
    }
  }, [voterToken]);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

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
        setSession(null);
        setAuthReady(true);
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
    await logOut();
    setSession(null);
  };

  const authHeaderProvider = async (): Promise<Record<string, string>> => {
    const current = auth.currentUser;
    if (!current) return {};
    const token = await current.getIdToken();
    return { Authorization: `Bearer ${token}` };
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0B0E] text-[#F5F2EB]">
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
              className="flex items-center justify-between gap-4 border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
            >
              <span>{publicError}</span>
              <button
                type="button"
                onClick={() => void loadPublicData()}
                className="border border-[#FCA5A5]/40 px-3 py-1 text-xs font-medium text-[#F5F2EB] cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {loadingPublic ? (
          <div className="mx-auto max-w-[1320px] px-6 py-24 text-center text-sm text-[#A8A298]">
            Preparing the IIW She Inspires Awards Showcase...
          </div>
        ) : (
          <>
            {activeView === 'showcase' && (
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
            )}

            {activeView === 'nominate' && (
              <NominationFormView
                settings={settings}
                categories={categories}
                onSubmitted={() => void loadPublicData()}
                onNavigate={(v) => navigateTo(v)}
                authHeaderProvider={authHeaderProvider}
              />
            )}

            {activeView === 'vote' && (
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
            )}

            {activeView === 'jury' && (
              <JuryStudioView
                session={session}
                authReady={authReady}
                onSignIn={handleSignIn}
              />
            )}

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

      <footer className="mt-20 border-t border-[#9E1B32]/40 bg-[#08080A] py-12 no-print">
        <div className="mx-auto flex max-w-[1320px] flex-col justify-between gap-8 px-6 lg:flex-row lg:items-center">
          <div>
            <p className="font-editorial text-xl font-medium text-[#D4AF37]">
              {settings?.title ?? 'IIW She Inspires Awards'}
            </p>
            <p className="mt-1 text-xs text-[#D6D1C7]">
              Organized by Inspiring Indian Women (IIW) · Hosted by Hon. MP
              Padmashree Mr Bob Blackman &amp; Hon. MP Ms Joy Morrissey
            </p>
            <p className="mt-1 text-xs text-[#A8A298]">
              {settings?.venueName ??
                'Historic Grand Hall, Palace of Westminster (Houses of Parliament)'}{' '}
              · {settings?.ceremonyDate ?? 'International Women’s Day'}
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-5 text-xs text-[#D6D1C7]">
              <button
                type="button"
                onClick={() => navigateTo('showcase')}
                className="hover:text-[#D4AF37] cursor-pointer"
              >
                Showcase
              </button>
              <button
                type="button"
                onClick={() => navigateTo('nominate')}
                className="hover:text-[#D4AF37] cursor-pointer"
              >
                Nominate
              </button>
              <button
                type="button"
                onClick={() => navigateTo('vote')}
                className="hover:text-[#D4AF37] cursor-pointer"
              >
                Popular Choice
              </button>
              <button
                type="button"
                onClick={() => navigateTo('jury')}
                className="hover:text-[#D4AF37] cursor-pointer"
              >
                Jury Portal
              </button>
              <button
                type="button"
                onClick={() => navigateTo('rsvp')}
                className="hover:text-[#D4AF37] cursor-pointer"
              >
                Winner RSVP
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#A8A298]">
              <a
                href="https://inspiringindianwomen.org/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#F5F2EB]"
              >
                inspiringindianwomen.org
              </a>
              <a
                href="https://inspiringindianwomen.org/awards/"
                target="_blank"
                rel="noreferrer"
                className="text-[#D4AF37] hover:text-[#E5C158]"
              >
                IIW Awards Page
              </a>
              <a
                href="https://inspiringindianwomen.org/about-us/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#F5F2EB]"
              >
                About IIW
              </a>
              <a
                href="https://inspiringindianwomen.org/events/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#F5F2EB]"
              >
                Events
              </a>
              <a
                href="https://inspiringindianwomen.org/contact-us/"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#F5F2EB]"
              >
                Contact IIW
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';

export interface ConsentPreferences {
  version: number;
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  status: 'accepted' | 'rejected' | 'custom';
  updatedAt: string;
}

interface ConsentBannerProps {
  consent: ConsentPreferences | null;
  isPreferencesOpen: boolean;
  onOpenPreferences: () => void;
  onClosePreferences: () => void;
  onSaveConsent: (next: ConsentPreferences) => void;
}

export function ConsentBanner({
  consent,
  isPreferencesOpen,
  onOpenPreferences,
  onClosePreferences,
  onSaveConsent,
}: ConsentBannerProps) {
  const [preferencesEnabled, setPreferencesEnabled] = useState(
    consent?.preferences ?? true,
  );
  const [analyticsEnabled, setAnalyticsEnabled] = useState(
    consent?.analytics ?? false,
  );

  useEffect(() => {
    if (isPreferencesOpen) {
      setPreferencesEnabled(consent?.preferences ?? true);
      setAnalyticsEnabled(consent?.analytics ?? false);
    }
  }, [isPreferencesOpen, consent]);

  useEffect(() => {
    if (!isPreferencesOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClosePreferences();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPreferencesOpen, onClosePreferences]);

  const handleAcceptAll = () => {
    onSaveConsent({
      version: 1,
      necessary: true,
      preferences: true,
      analytics: true,
      status: 'accepted',
      updatedAt: new Date().toISOString(),
    });
    onClosePreferences();
  };

  const handleRejectOptional = () => {
    onSaveConsent({
      version: 1,
      necessary: true,
      preferences: false,
      analytics: false,
      status: 'rejected',
      updatedAt: new Date().toISOString(),
    });
    onClosePreferences();
  };

  const handleSaveCustom = () => {
    onSaveConsent({
      version: 1,
      necessary: true,
      preferences: preferencesEnabled,
      analytics: analyticsEnabled,
      status:
        preferencesEnabled && analyticsEnabled
          ? 'accepted'
          : !preferencesEnabled && !analyticsEnabled
            ? 'rejected'
            : 'custom',
      updatedAt: new Date().toISOString(),
    });
    onClosePreferences();
  };

  const showBanner = consent === null && !isPreferencesOpen;

  return (
    <>
      {showBanner && (
        <aside
          role="region"
          aria-label="Cookie Consent and GDPR Compliance Banner"
          className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-[#C59B27] bg-[#FFFDFA]/98 shadow-[0_-10px_36px_rgba(74,14,27,0.14)] backdrop-blur-md no-print"
        >
          <div className="mx-auto flex max-w-[1320px] flex-col gap-5 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-3xl space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-[#7A1426] uppercase">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#8C6A12]" aria-hidden="true" />
                <span>GDPR Compliance &amp; Privacy Consent</span>
              </div>
              <p className="text-sm leading-relaxed text-[#1E1619]">
                Inspiring Indian Women (IIW) respects your privacy under UK GDPR
                and EU GDPR standards. Essential storage keeps authentication,
                nomination security, and Popular Choice ballot fairness active.
                With your consent, we also store optional UI preferences and
                engagement analytics.
              </p>
              <p className="text-xs text-[#6E6164]">
                You may update or withdraw consent at any time via Privacy &amp;
                GDPR Consent in the footer, or contact{' '}
                <a
                  href="https://inspiringindianwomen.org/contact-us/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#7A1426] underline underline-offset-4 hover:text-[#8C6A12]"
                >
                  IIW Data Inquiries
                </a>
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="min-h-[44px] border border-[#D4C5AE] bg-[#F8F4EC] px-5 py-2.5 text-xs font-semibold tracking-wide text-[#1E1619] transition-colors hover:border-[#7A1426] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1426]"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={onOpenPreferences}
                className="min-h-[44px] border border-[#C59B27] bg-[#FFFDFA] px-5 py-2.5 text-xs font-semibold tracking-wide text-[#7A1426] transition-colors hover:bg-[#F1EAE0] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1426]"
              >
                Make Changes
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[44px] bg-[#7A1426] px-6 py-2.5 text-xs font-semibold tracking-wide text-[#FBF8F3] transition-colors hover:bg-[#5D0F1D] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1426]"
              >
                Accept
              </button>
            </div>
          </div>
        </aside>
      )}

      {isPreferencesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gdpr-preferences-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2A0910]/65 px-4 py-6 backdrop-blur-sm no-print"
        >
          <div className="w-full max-w-2xl border border-[#C59B27]/60 bg-[#FFFDFA] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E0D4C1] px-6 py-5">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A12] uppercase">
                  UK &amp; EU GDPR Preference Centre
                </p>
                <h2
                  id="gdpr-preferences-title"
                  className="font-editorial mt-1 text-2xl font-semibold text-[#1E1619]"
                >
                  Manage Consent &amp; Data Preferences
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close consent preferences"
                onClick={onClosePreferences}
                className="flex h-10 w-10 items-center justify-center border border-[#D4C5AE] text-[#4A3F42] hover:border-[#7A1426] hover:text-[#1E1619] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7A1426]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[65vh] space-y-5 overflow-y-auto px-6 py-6">
              <p className="text-sm leading-relaxed text-[#4A3F42]">
                Choose which categories of browser storage and data processing
                you consent to on the IIW She Inspires Awards platform. Under
                GDPR Articles 6 and 7, optional categories remain off unless you
                explicitly allow them.
              </p>

              <div className="divide-y divide-[#E0D4C1] border border-[#E0D4C1] bg-[#F8F4EC]">
                {/* Strictly Necessary */}
                <div className="flex items-start justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#1E1619]">
                      <span>Strictly Necessary Storage</span>
                      <span aria-hidden="true" className="text-[#D4C5AE]">
                        ·
                      </span>
                      <span className="text-xs font-semibold text-[#166534]">
                        Always Active
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#6E6164]">
                      Required for Google authentication sessions, CSRF
                      protection, one-vote-per-category ballot tokens, and
                      remembering your GDPR consent selection.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked
                    disabled
                    aria-label="Strictly necessary storage always active"
                    className="mt-1 h-4 w-4 accent-[#7A1426] cursor-not-allowed"
                  />
                </div>

                {/* Functional Preferences */}
                <label className="flex cursor-pointer items-start justify-between gap-4 p-4 hover:bg-[#F1EAE0]/70">
                  <div className="space-y-1">
                    <span className="block text-sm font-semibold text-[#1E1619]">
                      Functional &amp; Interface Preferences
                    </span>
                    <span className="block text-xs leading-relaxed text-[#6E6164]">
                      Remembers your preferred showcase category filters, stage
                      deck state, convenient nomination/RSVP navigation, and an unsent nomination draft for up to 7 days.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={preferencesEnabled}
                    onChange={(e) => setPreferencesEnabled(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#7A1426] cursor-pointer"
                  />
                </label>

                {/* Analytics & Outreach */}
                <label className="flex cursor-pointer items-start justify-between gap-4 p-4 hover:bg-[#F1EAE0]/70">
                  <div className="space-y-1">
                    <span className="block text-sm font-semibold text-[#1E1619]">
                      Ceremony Analytics &amp; Reach
                    </span>
                    <span className="block text-xs leading-relaxed text-[#6E6164]">
                      Helps the IIW Organizing Committee understand aggregate
                      nominee profile visits and social endorsement card shares.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={analyticsEnabled}
                    onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[#7A1426] cursor-pointer"
                  />
                </label>
              </div>

              {consent && (
                <p className="text-xs text-[#6E6164]">
                  Current saved status:{' '}
                  <span className="capitalize font-medium text-[#1E1619]">
                    {consent.status}
                  </span>{' '}
                  · Last updated{' '}
                  {new Date(consent.updatedAt).toLocaleString()}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E0D4C1] bg-[#F8F4EC] px-6 py-4">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="min-h-[42px] border border-[#D4C5AE] px-4 py-2 text-xs font-semibold text-[#1E1619] transition-colors hover:border-[#7A1426] cursor-pointer"
              >
                Reject Optional
              </button>
              <button
                type="button"
                onClick={handleSaveCustom}
                className="min-h-[42px] border border-[#C59B27] px-4 py-2 text-xs font-semibold text-[#7A1426] transition-colors hover:bg-[#F1EAE0] cursor-pointer"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[42px] bg-[#7A1426] px-5 py-2 text-xs font-semibold text-[#FBF8F3] transition-colors hover:bg-[#5D0F1D] cursor-pointer"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

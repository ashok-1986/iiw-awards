import { useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Printer } from 'lucide-react';
import type { EventSettings, WinnerInvite } from '../types.ts';

interface WinnerRsvpViewProps {
  initialCode?: string;
}

export function WinnerRsvpView({ initialCode }: WinnerRsvpViewProps) {
  const [codeInput, setCodeInput] = useState(initialCode ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<WinnerInvite | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);

  const [rsvpStatus, setRsvpStatus] = useState<
    'attending' | 'attending_with_guest' | 'declined'
  >('attending');
  const [guestName, setGuestName] = useState('');
  const [guestName2, setGuestName2] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const lookupInvite = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch(
        `/api/public/rsvp/${encodeURIComponent(trimmed)}`,
      );
      const data = (await res.json()) as {
        error?: string;
        invite?: WinnerInvite;
        settings?: EventSettings | null;
      };
      if (!res.ok || !data.invite) {
        throw new Error(data.error || 'Invitation code not found.');
      }

      setInvite(data.invite);
      setSettings(data.settings ?? null);
      if (data.invite.rsvpStatus !== 'pending') {
        setRsvpStatus(data.invite.rsvpStatus);
      } else {
        setRsvpStatus(data.invite.isMinor ? 'attending_with_guest' : 'attending');
      }
      setGuestName(data.invite.guestName ?? '');
      setGuestName2(data.invite.guestName2 ?? '');
      setDietaryNotes(data.invite.dietaryNotes ?? '');
      setSpecialRequests(data.invite.specialRequests ?? '');
    } catch (err) {
      setInvite(null);
      setError(
        err instanceof Error ? err.message : 'Unable to retrieve invitation.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
      void lookupInvite(initialCode);
    }
  }, [initialCode]);

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    void lookupInvite(codeInput);
  };

  const handleRsvpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const res = await fetch(
        `/api/public/rsvp/${encodeURIComponent(invite.inviteCode)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rsvpStatus,
            guestName,
            guestName2,
            dietaryNotes,
            specialRequests,
          }),
        },
      );
      const data = (await res.json()) as {
        error?: string;
        invite?: WinnerInvite;
      };
      if (!res.ok || !data.invite) {
        throw new Error(data.error || 'Could not save RSVP.');
      }
      setInvite(data.invite);
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit RSVP.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-6 py-12">
      <div className="border-b border-[#C59B27]/40 pb-8 no-print">
        <p className="text-xs font-semibold tracking-[0.16em] text-[#8C6A12] uppercase">
          Palace of Westminster · International Women’s Day
        </p>
        <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619] md:text-5xl">
          Winner Invitation &amp; RSVP
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#4A3F42]">
          Enter your personal IIW She Inspires Awards invitation code to view your
          Houses of Parliament pass, confirm attendance, and share guest or dietary
          details.
        </p>

        <form onSubmit={handleLookupSubmit} className="mt-6 flex flex-wrap gap-3">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="Enter your invitation code"
            className="min-w-[260px] flex-1 border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-3 font-mono text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="bg-[#7A1426] px-6 py-3 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Locating...' : 'Open Invitation'}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 border border-[#991B1B]/40 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            {error}
          </div>
        )}
      </div>

      {invite && (
        <div className="mt-10 space-y-8">
          {/* Royal Parchment Embossed Invitation / Printable Gala Pass */}
          <section className="border border-[#C59B27] bg-[#FFFDFA] p-6 md:p-10 shadow-[0_12px_40px_rgba(74,14,27,0.08)]">
            <div className="border border-[#7A1426]/30 bg-[#F8F4EC] p-8 md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#C59B27]/50 pb-6">
                <div className="flex items-center gap-3">
                  <Award className="h-6 w-6 text-[#8C6A12]" aria-hidden="true" />
                  <span className="font-editorial text-xl font-semibold text-[#4A0E1B]">
                    {settings?.title ?? 'IIW She Inspires Awards'}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#6E6164]">
                  INVITE {invite.inviteCode}
                </span>
              </div>

              <div className="py-8 text-center">
                <p className="text-xs font-semibold tracking-[0.2em] text-[#8C6A12] uppercase">
                  Inspiring Indian Women (IIW) · Hosted by Hon. MP Padmashree Mr Bob Blackman &amp; Hon. MP Ms Joy Morrissey
                </p>
                <h2 className="font-editorial mt-4 text-4xl font-semibold text-[#1E1619] md:text-5xl">
                  {invite.honoreeName}
                </h2>
                <p className="mt-2 text-base text-[#4A3F42]">
                  {invite.honoreeTitle} · {invite.honoreeOrg}
                </p>

                <div className="mx-auto my-6 h-px w-28 bg-[#7A1426]" />

                <p className="text-sm text-[#6E6164]">
                  Felicitated at the Houses of Parliament in the Category of
                </p>
                <p className="font-editorial mt-1 text-2xl font-semibold text-[#7A1426]">
                  {invite.categoryName}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 border-t border-[#C59B27]/50 pt-6 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#6E6164]">Occasion &amp; Date</p>
                  <p className="mt-1 font-medium text-[#1E1619]">
                    {settings?.ceremonyDate ??
                      'March 2027 · International Women’s Day'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6164]">Parliamentary Venue</p>
                  <p className="mt-1 font-medium text-[#1E1619]">
                    {settings?.venueName ??
                      'Historic Grand Hall, Palace of Westminster'}
                  </p>
                  <p className="text-xs text-[#6E6164]">
                    {settings?.venueAddress ?? 'London SW1A 0AA, United Kingdom'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6E6164]">Seating &amp; Attire</p>
                  <p className="mt-1 font-medium text-[#1E1619]">{invite.tableNumber}</p>
                  <p className="text-xs text-[#6E6164]">
                    {settings?.dressCode ??
                      'Formal Evening or Traditional Silk Attire'}
                  </p>
                </div>
              </div>

              {invite.rsvpStatus !== 'pending' && (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E0D4C1] pt-6">
                  <div className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2
                      className="h-5 w-5 text-[#166534]"
                      aria-hidden="true"
                    />
                    <span className="font-semibold text-[#1E1619]">
                      RSVP Status:{' '}
                      {invite.rsvpStatus === 'attending'
                        ? 'Confirmed Attending'
                        : invite.rsvpStatus === 'attending_with_guest'
                          ? `Confirmed with ${[invite.guestName, invite.guestName2].filter(Boolean).join(' and ') || 'Guest'}`
                          : 'Unable to Attend'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 border border-[#C59B27] px-4 py-2 text-xs font-semibold text-[#7A1426] hover:bg-[#F1EAE0] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Print Gala Pass</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Interactive RSVP Form */}
          <form
            onSubmit={handleRsvpSubmit}
            className="border border-[#E0D4C1] bg-[#FFFDFA] p-6 md:p-8 shadow-[0_2px_12px_rgba(74,14,27,0.04)] no-print"
          >
            <h3 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              Confirm Your Attendance
            </h3>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  ['attending', 'Attending Solo'],
                  ['attending_with_guest', invite.isMinor ? 'Attending with up to 2 Guests' : 'Attending with 1 Guest'],
                  ['declined', 'Unable to Attend'],
                ] as const
              ).filter(([value]) => !(invite.isMinor && value === 'attending')).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRsvpStatus(value)}
                  className={`border px-4 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                    rsvpStatus === value
                      ? 'border-[#7A1426] bg-[#7A1426] text-[#FBF8F3]'
                      : 'border-[#D4C5AE] bg-[#FAF6EE] text-[#1E1619] hover:border-[#7A1426]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {rsvpStatus === 'attending_with_guest' && (
              <div className="mt-5">
                <label className="block text-xs font-semibold text-[#4A3F42]">
                  {invite.isMinor ? 'Parent or Guardian Full Name *' : 'Guest Full Name *'}
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full name for seating & credential badge"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                />
                {invite.isMinor && (
                  <label className="mt-4 block text-xs font-semibold text-[#4A3F42]">
                    Second Guest Full Name (optional)
                    <input
                      type="text"
                      value={guestName2}
                      onChange={(e) => setGuestName2(e.target.value)}
                      placeholder="Full name for seating & credential badge"
                      className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm font-normal text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                    />
                  </label>
                )}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-[#4A3F42]">
                  Dietary Requirements
                </label>
                <input
                  type="text"
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="e.g., Vegetarian, gluten-free, allergy notes"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A3F42]">
                  Accessibility or Stage Pronunciation Notes
                </label>
                <input
                  type="text"
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Optional seating or stage notes"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                />
              </div>
            </div>

            {savedNotice && (
              <p className="mt-4 text-xs font-semibold text-[#166534]">
                Your RSVP response has been confirmed with the Gala Concierge.
              </p>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="bg-[#7A1426] px-6 py-3 text-xs font-semibold text-[#FBF8F3] hover:bg-[#5D0F1D] cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Confirming...' : 'Save RSVP Response'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

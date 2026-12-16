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
      }
      setGuestName(data.invite.guestName ?? '');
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
      <div className="border-b border-white/10 pb-8 no-print">
        <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
          Palace of Westminster · International Women’s Day
        </p>
        <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB] md:text-5xl">
          Winner Invitation &amp; RSVP
        </h1>
        <p className="mt-3 max-w-2xl text-sm text-[#A8A298]">
          Enter your personal IIW She Inspires Awards invitation code to view your
          Houses of Parliament pass, confirm attendance, and share guest or dietary
          details.
        </p>

        <form onSubmit={handleLookupSubmit} className="mt-6 flex flex-wrap gap-3">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="Enter invitation code (e.g., IIW-GALA-2027)"
            className="min-w-[260px] flex-1 border border-white/15 bg-[#111115] px-4 py-3 font-mono text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !codeInput.trim()}
            className="bg-[#D4AF37] px-6 py-3 text-xs font-semibold text-[#0B0B0E] hover:bg-[#E5C158] cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Locating...' : 'Open Invitation'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCodeInput('IIW-GALA-2027');
              void lookupInvite('IIW-GALA-2027');
            }}
            className="border border-white/15 px-4 py-3 text-xs font-medium text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
          >
            Preview Sample Pass
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-4 border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
          >
            {error}
          </div>
        )}
      </div>

      {invite && (
        <div className="mt-10 space-y-8">
          {/* Black-Tie Embossed Invitation / Printable Gala Pass */}
          <section className="border border-[#D4AF37]/40 bg-[#111115] p-8 md:p-12">
            <div className="border border-[#D4AF37]/20 bg-[#0B0B0D] p-8 md:p-10">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#9E1B32]/40 pb-6">
                <div className="flex items-center gap-3">
                  <Award className="h-6 w-6 text-[#D4AF37]" aria-hidden="true" />
                  <span className="font-editorial text-xl font-medium text-[#D4AF37]">
                    {settings?.title ?? 'IIW She Inspires Awards'}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#A8A298]">
                  INVITE {invite.inviteCode}
                </span>
              </div>

              <div className="py-8 text-center">
                <p className="text-xs tracking-[0.2em] text-[#D4AF37] uppercase">
                  Inspiring Indian Women (IIW) · Hosted by Hon. MP Padmashree Mr Bob Blackman &amp; Hon. MP Ms Joy Morrissey
                </p>
                <h2 className="font-editorial mt-4 text-4xl font-semibold text-[#F5F2EB] md:text-5xl">
                  {invite.honoreeName}
                </h2>
                <p className="mt-2 text-base text-[#D6D1C7]">
                  {invite.honoreeTitle} · {invite.honoreeOrg}
                </p>

                <div className="mx-auto my-6 h-px w-28 bg-[#9E1B32]" />

                <p className="text-sm text-[#A8A298]">
                  Felicitated at the Houses of Parliament in the Category of
                </p>
                <p className="font-editorial mt-1 text-2xl font-medium text-[#D4AF37]">
                  {invite.categoryName}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-6 border-t border-[#9E1B32]/40 pt-6 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#A8A298]">Occasion &amp; Date</p>
                  <p className="mt-1 text-[#F5F2EB]">
                    {settings?.ceremonyDate ??
                      'March 2027 · International Women’s Day'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A8A298]">Parliamentary Venue</p>
                  <p className="mt-1 text-[#F5F2EB]">
                    {settings?.venueName ??
                      'Historic Grand Hall, Palace of Westminster'}
                  </p>
                  <p className="text-xs text-[#A8A298]">
                    {settings?.venueAddress ?? 'London SW1A 0AA, United Kingdom'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#A8A298]">Seating &amp; Attire</p>
                  <p className="mt-1 text-[#F5F2EB]">{invite.tableNumber}</p>
                  <p className="text-xs text-[#A8A298]">
                    {settings?.dressCode ??
                      'Formal Evening or Traditional Silk Attire'}
                  </p>
                </div>
              </div>

              {invite.rsvpStatus !== 'pending' && (
                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
                  <div className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2
                      className="h-5 w-5 text-[#10B981]"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-[#F5F2EB]">
                      RSVP Status:{' '}
                      {invite.rsvpStatus === 'attending'
                        ? 'Confirmed Attending'
                        : invite.rsvpStatus === 'attending_with_guest'
                          ? `Confirmed with Guest (${invite.guestName || 'Guest'})`
                          : 'Unable to Attend'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print inline-flex items-center gap-2 border border-[#D4AF37]/40 px-4 py-2 text-xs font-medium text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer"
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
            className="border border-white/10 bg-[#111115] p-6 md:p-8 no-print"
          >
            <h3 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
              Confirm Your Attendance
            </h3>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  ['attending', 'Attending Solo'],
                  ['attending_with_guest', 'Attending with 1 Guest'],
                  ['declined', 'Unable to Attend'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setRsvpStatus(value)}
                  className={`border px-4 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                    rsvpStatus === value
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0B0B0D]'
                      : 'border-white/15 bg-[#0B0B0D] text-[#F5F2EB] hover:border-[#D4AF37]/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {rsvpStatus === 'attending_with_guest' && (
              <div className="mt-5">
                <label className="block text-xs font-medium text-[#A8A298]">
                  Guest Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full name for seating & credential badge"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Dietary Requirements
                </label>
                <input
                  type="text"
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="e.g., Vegetarian, gluten-free, allergy notes"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Accessibility or Stage Pronunciation Notes
                </label>
                <input
                  type="text"
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Optional seating or stage notes"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            {savedNotice && (
              <p className="mt-4 text-xs font-medium text-[#10B981]">
                Your RSVP response has been confirmed with the Gala Concierge.
              </p>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="bg-[#D4AF37] px-6 py-3 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer disabled:opacity-50"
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

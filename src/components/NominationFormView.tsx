import { useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Upload } from 'lucide-react';
import type { AppView, Category, EventSettings } from '../types.ts';
import { compressPortraitFile } from '../utils/imageUtils.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

interface NominationFormViewProps {
  settings: EventSettings | null;
  categories: Category[];
  onSubmitted: () => void;
  onNavigate: (view: AppView) => void;
  authHeaderProvider: () => Promise<Record<string, string>>;
}

export function NominationFormView({
  settings,
  categories,
  onSubmitted,
  onNavigate,
  authHeaderProvider,
}: NominationFormViewProps) {
  const [nominationType, setNominationType] = useState<'other' | 'self'>('other');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 0);
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeTitle, setNomineeTitle] = useState('');
  const [nomineeOrg, setNomineeOrg] = useState('');
  const [nomineeEmail, setNomineeEmail] = useState('');
  const [nomineePhone, setNomineePhone] = useState('');
  const [nomineeLinkedin, setNomineeLinkedin] = useState('');

  const [nominatorName, setNominatorName] = useState('');
  const [nominatorEmail, setNominatorEmail] = useState('');
  const [nominatorPhone, setNominatorPhone] = useState('');
  const [nominatorRelation, setNominatorRelation] = useState('Colleague');

  const [impactSummary, setImpactSummary] = useState('');
  const [keyAchievements, setKeyAchievements] = useState('');
  const [portraitUrl, setPortraitUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    referenceCode: string;
    nomineeName: string;
  } | null>(null);

  const selectedCategory = categories.find((c) => c.id === categoryId) ?? categories[0];

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressPortraitFile(file);
      setPortraitUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to process uploaded image.',
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const effectiveCatId = categoryId || categories[0]?.id;
      const authHeaders = await authHeaderProvider();
      const res = await fetch('/api/public/nominations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          categoryId: effectiveCatId,
          nominationType,
          nomineeName,
          nomineeTitle,
          nomineeOrg,
          nomineeEmail,
          nomineePhone,
          nomineeLinkedin,
          nominatorName: nominationType === 'self' ? nomineeName : nominatorName,
          nominatorEmail: nominationType === 'self' ? nomineeEmail : nominatorEmail,
          nominatorPhone: nominationType === 'self' ? nomineePhone : nominatorPhone,
          nominatorRelation: nominationType === 'self' ? 'Self' : nominatorRelation,
          impactSummary,
          keyAchievements,
          portraitUrl,
        }),
      });

      const payload = (await res.json()) as {
        error?: string;
        nomination?: { referenceCode: string; nomineeName: string };
      };

      if (!res.ok || !payload.nomination) {
        throw new Error(payload.error || 'Submission failed.');
      }

      setReceipt(payload.nomination);
      onSubmitted();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit nomination.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setNomineeName('');
    setNomineeTitle('');
    setNomineeOrg('');
    setNomineeEmail('');
    setNomineePhone('');
    setNomineeLinkedin('');
    setNominatorName('');
    setNominatorEmail('');
    setNominatorPhone('');
    setImpactSummary('');
    setKeyAchievements('');
    setPortraitUrl('');
    setReceipt(null);
    setError(null);
  };

  if (settings && !settings.nominationsOpen) {
    return (
      <div className="mx-auto max-w-[900px] px-6 py-16">
        <div className="border border-[#D4AF37]/25 bg-[#111115] p-12 text-center">
          <p className="text-xs tracking-widest text-[#D4AF37] uppercase">
            Submissions Closed
          </p>
          <h1 className="font-editorial mt-3 text-4xl font-semibold text-[#F5F2EB]">
            2026 Nominations Have Concluded
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-sm text-[#A8A298]">
            The nomination window is currently closed while the Jury Panel completes
            its evaluations. Explore the showcase or cast your Popular Choice vote.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('showcase')}
              className="bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B0B0D] cursor-pointer"
            >
              View Showcase
            </button>
            <button
              type="button"
              onClick={() => onNavigate('vote')}
              className="border border-white/15 px-5 py-2.5 text-xs font-medium text-[#F5F2EB] cursor-pointer"
            >
              Popular Choice Voting
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (receipt) {
    return (
      <div className="mx-auto max-w-[780px] px-6 py-16">
        <div className="border border-[#D4AF37]/30 bg-[#111115] p-10 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-[#10B981]"
            aria-hidden="true"
          />
          <p className="mt-4 text-xs tracking-widest text-[#D4AF37] uppercase">
            Dossier Recorded
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB]">
            Nomination Submitted for {receipt.nomineeName}
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm text-[#A8A298]">
            Your submission is queued for Awards Committee review before entering the
            Jury Panel and Public Showcase.
          </p>

          <div className="mx-auto mt-8 max-w-sm border border-white/10 bg-[#16161B] p-5">
            <p className="text-xs text-[#A8A298]">Reference Code</p>
            <p className="font-mono mt-1 text-lg font-medium text-[#D4AF37]">
              {receipt.referenceCode}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B0B0D] hover:bg-[#E5C158] cursor-pointer"
            >
              Submit Another Nomination
            </button>
            <button
              type="button"
              onClick={() => onNavigate('showcase')}
              className="border border-white/15 px-5 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] cursor-pointer"
            >
              Return to Showcase
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-12">
      <div className="border-b border-[#9E1B32]/40 pb-8">
        <p className="text-xs tracking-[0.16em] text-[#D4AF37] uppercase">
          IIW She Inspires Awards · International Women’s Day
        </p>
        <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#F5F2EB] md:text-5xl">
          Nominate an Inspiring Woman
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#A8A298]">
          Acknowledge ordinary women doing extraordinary work across the UK and
          globally. Submit a self-nomination or nominate someone inspiring—personal
          emails and phone numbers remain confidential to the IIW Awards Committee.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {/* Step 1: Nominated By (Self or Others) */}
          <section className="border border-white/10 bg-[#111115] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
              01. Nomination Type &amp; Category
            </h2>

            <div className="mt-5">
              <label className="block text-xs font-medium text-[#A8A298]">
                Nominated By
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 border border-white/10 bg-[#0B0B0D] p-1">
                <button
                  type="button"
                  onClick={() => setNominationType('other')}
                  className={`py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    nominationType === 'other'
                      ? 'bg-[#D4AF37] text-[#0B0B0D]'
                      : 'text-[#A8A298] hover:text-[#F5F2EB]'
                  }`}
                >
                  Nominate Another Leader
                </button>
                <button
                  type="button"
                  onClick={() => setNominationType('self')}
                  className={`py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    nominationType === 'self'
                      ? 'bg-[#D4AF37] text-[#0B0B0D]'
                      : 'text-[#A8A298] hover:text-[#F5F2EB]'
                  }`}
                >
                  Self-Nomination
                </button>
              </div>
            </div>

            <div className="mt-6">
              <label
                htmlFor="category-select"
                className="block text-xs font-medium text-[#A8A298]"
              >
                Award Category
              </label>
              <select
                id="category-select"
                value={categoryId || categories[0]?.id || ''}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                required
                className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-3 text-sm text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {selectedCategory && (
                <p className="mt-2 text-xs leading-relaxed text-[#A8A298]">
                  {selectedCategory.description}
                </p>
              )}
            </div>
          </section>

          {/* Step 2: Nominated To (Nominee Profile & Contact Details) */}
          <section className="border border-white/10 bg-[#111115] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
              02. Nominated To (Executive Details)
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Nominee Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  placeholder="e.g., Ananya Deshmukh"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Role, Profession, or Vocation *
                </label>
                <input
                  type="text"
                  required
                  value={nomineeTitle}
                  onChange={(e) => setNomineeTitle(e.target.value)}
                  placeholder="e.g., Founder & Community Mentor"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Organization, Community Group, or City *
                </label>
                <input
                  type="text"
                  required
                  value={nomineeOrg}
                  onChange={(e) => setNomineeOrg(e.target.value)}
                  placeholder="e.g., Harrow Women’s Circle, London"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Nominee Corporate Email *
                </label>
                <input
                  type="email"
                  required
                  value={nomineeEmail}
                  onChange={(e) => setNomineeEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Direct Phone (Confidential)
                </label>
                <input
                  type="tel"
                  value={nomineePhone}
                  onChange={(e) => setNomineePhone(e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  LinkedIn or Executive Bio URL
                </label>
                <input
                  type="url"
                  value={nomineeLinkedin}
                  onChange={(e) => setNomineeLinkedin(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Step 3: Nominator Contact Details (when Nominating Others) */}
          {nominationType === 'other' && (
            <section className="border border-white/10 bg-[#111115] p-6 md:p-8">
              <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
                03. Your Contact Details (Nominator)
              </h2>

              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#A8A298]">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={nominatorName}
                    onChange={(e) => setNominatorName(e.target.value)}
                    placeholder="Your name"
                    className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A8A298]">
                    Your Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={nominatorEmail}
                    onChange={(e) => setNominatorEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A8A298]">
                    Your Phone
                  </label>
                  <input
                    type="tel"
                    value={nominatorPhone}
                    onChange={(e) => setNominatorPhone(e.target.value)}
                    placeholder="+1 (555) 000-0000"
                    className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A8A298]">
                    Relationship to Nominee *
                  </label>
                  <select
                    value={nominatorRelation}
                    onChange={(e) => setNominatorRelation(e.target.value)}
                    className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-2.5 text-sm text-[#F5F2EB] focus:border-[#D4AF37] focus:outline-none"
                  >
                    <option value="Colleague">Colleague</option>
                    <option value="Executive Sponsor">Executive Sponsor</option>
                    <option value="Board Member">Board Member</option>
                    <option value="Client / Partner">Client / Partner</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* Step 4: Citation & Achievements */}
          <section className="border border-white/10 bg-[#111115] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
              {nominationType === 'other' ? '04.' : '03.'} Leadership Impact &amp;
              Achievements
            </h2>

            <div className="mt-5 space-y-5">
              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Executive Impact Summary * (minimum 20 characters)
                </label>
                <textarea
                  required
                  minLength={20}
                  rows={4}
                  value={impactSummary}
                  onChange={(e) => setImpactSummary(e.target.value)}
                  placeholder="Describe the strategic mandate, transformation, or governance milestone led by the nominee..."
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-3 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A8A298]">
                  Key Measurable Achievements *
                </label>
                <textarea
                  required
                  minLength={10}
                  rows={4}
                  value={keyAchievements}
                  onChange={(e) => setKeyAchievements(e.target.value)}
                  placeholder="• Revenue or margin expansion metrics&#10;• Organizational or operational milestones&#10;• Industry or governance recognition"
                  className="mt-2 w-full border border-white/15 bg-[#0B0B0D] px-4 py-3 text-sm text-[#F5F2EB] placeholder:text-[#A8A298]/50 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="border border-[#EF4444]/50 bg-[#EF4444]/10 px-4 py-3 text-sm text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-4">
            <button
              type="button"
              onClick={() => onNavigate('showcase')}
              className="border border-white/15 px-5 py-3 text-xs font-medium text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#D4AF37] px-7 py-3 text-sm font-semibold text-[#0B0B0D] hover:bg-[#E5C158] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting Dossier...' : 'Submit Nomination'}
            </button>
          </div>
        </div>

        {/* Right Column: Portrait Upload & Live Card Preview */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="border border-white/10 bg-[#111115] p-6">
            <h2 className="font-editorial text-2xl font-medium text-[#F5F2EB]">
              Nominee Portrait
            </h2>
            <p className="mt-1 text-xs text-[#A8A298]">
              Upload a portrait photo (3:4 vertical crop applied automatically) or use
              an architectural monogram card.
            </p>

            <div className="mt-5">
              <PortraitFrame
                src={portraitUrl || `monogram:${nomineeName ? nomineeName.slice(0, 2).toUpperCase() : 'AL'}`}
                name={nomineeName || 'Nominee Preview'}
              />
            </div>

            <div className="mt-5 space-y-3">
              <label className="flex w-full cursor-pointer items-center justify-center gap-2 border border-[#D4AF37]/40 bg-[#16161B] px-4 py-2.5 text-xs font-medium text-[#F5F2EB] hover:border-[#D4AF37] transition-colors">
                <Upload className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                <span>Upload Portrait Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>

              {portraitUrl && (
                <button
                  type="button"
                  onClick={() => setPortraitUrl('')}
                  className="w-full py-2 text-xs text-[#A8A298] hover:text-[#F5F2EB] cursor-pointer"
                >
                  Use Monogram Portrait Instead
                </button>
              )}
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}

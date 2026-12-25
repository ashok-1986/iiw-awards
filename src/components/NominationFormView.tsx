import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldCheck, Upload } from 'lucide-react';
import type { AppView, Category, EventSettings } from '../types.ts';
import {
  analyzeAndPreparePortrait,
  PORTRAIT_RULES,
  type PortraitAnalysisResult,
} from '../utils/imageUtils.ts';
import {
  EVIDENCE_ACCEPT,
  evidenceType,
  MAX_EVIDENCE_BYTES,
  MAX_EVIDENCE_FILES,
  MAX_EVIDENCE_LINKS,
} from '../lib/evidenceRules.ts';
import { CONSENT_TEXT } from '../lib/consent.ts';
import { SENSITIVE_CATEGORY_SLUGS } from '../db/categoriesData.ts';
import { PortraitFrame } from './PortraitFrame.tsx';

const HELP_EMAIL = 'support@inspiringindianwomen.org';
const SHARE_URL = `https://wa.me/?text=${encodeURIComponent(
  'Nominations are open for the IIW SHE INSPIRES Awards 2027. Nominate an inspiring woman: https://iiw-awards.web.app',
)}`;
// Text fields only: no photo, files or consent ticks are kept on the device.
const DRAFT_KEY = 'iiw_nomination_draft_v1';
const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface NominationFormViewProps {
  settings: EventSettings | null;
  categories: Category[];
  evidenceEnabled: boolean;
  isAuthorizedReviewer?: boolean;
  draftAllowed: boolean;
  onSubmitted: () => void;
  onNavigate: (view: AppView) => void;
  authHeaderProvider: () => Promise<Record<string, string>>;
}

export function NominationFormView({
  settings,
  categories,
  evidenceEnabled,
  isAuthorizedReviewer = false,
  draftAllowed,
  onSubmitted,
  onNavigate,
  authHeaderProvider,
}: NominationFormViewProps) {
  const [nominationType, setNominationType] = useState<'other' | 'self'>('other');
  const [categoryId, setCategoryId] = useState<number>(0);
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

  // Portrait upload, validation & transparent enhancement state
  const [rawPhotoFile, setRawPhotoFile] = useState<File | null>(null);
  const [autoBalance, setAutoBalance] = useState(false);
  const [portraitAnalysis, setPortraitAnalysis] =
    useState<PortraitAnalysisResult | null>(null);
  const [portraitUrl, setPortraitUrl] = useState('');
  const [portraitConfirmed, setPortraitConfirmed] = useState(false);
  const [portraitError, setPortraitError] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  // Supporting evidence
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [evidenceLinks, setEvidenceLinks] = useState<string[]>(['']);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadToken, setUploadToken] = useState('');
  const [failedUploads, setFailedUploads] = useState<{ file: File; reason: string }[]>([]);

  // Consent
  const [consentGeneral, setConsentGeneral] = useState(false);
  const [consentOnBehalf, setConsentOnBehalf] = useState(false);
  const [consentSensitive, setConsentSensitive] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [consentGuardian, setConsentGuardian] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    referenceCode: string;
    nomineeName: string;
  } | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftReady, setDraftReady] = useState(false);

  const selectedCategory =
    categories.find((c) => c.id === categoryId);

  const isSensitive = Boolean(
    selectedCategory && SENSITIVE_CATEGORY_SLUGS.includes(selectedCategory.slug),
  );

  const draftText = {
    nomineeName, nomineeTitle, nomineeOrg, nomineeEmail, nomineePhone, nomineeLinkedin,
    nominatorName, nominatorEmail, nominatorPhone, impactSummary, keyAchievements,
  };
  const hasDraftText = Object.values(draftText).some((value) => value.trim() !== '');

  useEffect(() => {
    try {
      const saved = draftAllowed ? JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? 'null') : null;
      if (saved && Date.now() - saved.savedAt < DRAFT_MAX_AGE_MS) {
        setNominationType(saved.nominationType === 'self' ? 'self' : 'other');
        setCategoryId(Number(saved.categoryId) || 0);
        setNominatorRelation(String(saved.nominatorRelation || 'Colleague'));
        setNomineeName(String(saved.nomineeName ?? ''));
        setNomineeTitle(String(saved.nomineeTitle ?? ''));
        setNomineeOrg(String(saved.nomineeOrg ?? ''));
        setNomineeEmail(String(saved.nomineeEmail ?? ''));
        setNomineePhone(String(saved.nomineePhone ?? ''));
        setNomineeLinkedin(String(saved.nomineeLinkedin ?? ''));
        setNominatorName(String(saved.nominatorName ?? ''));
        setNominatorEmail(String(saved.nominatorEmail ?? ''));
        setNominatorPhone(String(saved.nominatorPhone ?? ''));
        setImpactSummary(String(saved.impactSummary ?? ''));
        setKeyAchievements(String(saved.keyAchievements ?? ''));
        setDraftRestored(true);
      }
    } catch {
      // Storage can be blocked. The form still works without a draft.
    }
    setDraftReady(true);
    // Restore once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    try {
      // Nothing is kept for under-18s or the categories about disability or sexual orientation.
      if (!draftAllowed || isSensitive || isMinor || receipt || !hasDraftText) {
        window.localStorage.removeItem(DRAFT_KEY);
        return;
      }
      window.localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ ...draftText, nominationType, categoryId, nominatorRelation, savedAt: Date.now() }),
      );
    } catch {
      // Ignore a full or blocked storage.
    }
  });

  const processSelectedFile = async (file: File, enableAutoBalance: boolean) => {
    setPortraitError(null);
    setProcessingPhoto(true);
    try {
      const result = await analyzeAndPreparePortrait(file, {
        autoBalance: enableAutoBalance,
      });
      setPortraitAnalysis(result);
      setPortraitUrl(result.dataUrl);
      setRawPhotoFile(file);
    } catch (err) {
      setPortraitAnalysis(null);
      setPortraitUrl('');
      setRawPhotoFile(null);
      setPortraitConfirmed(false);
      setPortraitError(
        err instanceof Error ? err.message : 'Unable to process uploaded image.',
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setPortraitConfirmed(false);
    await processSelectedFile(file, autoBalance);
    e.target.value = '';
  };

  const handleToggleAutoBalance = async (next: boolean) => {
    setAutoBalance(next);
    if (rawPhotoFile) {
      await processSelectedFile(rawPhotoFile, next);
    }
  };

  const handleClearPortrait = () => {
    setPortraitUrl('');
    setPortraitAnalysis(null);
    setRawPhotoFile(null);
    setPortraitConfirmed(false);
    setPortraitError(null);
  };

  const handleEvidencePick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    const problems: string[] = [];
    const accepted = picked.filter((file) => {
      if (!evidenceType(file.name)) problems.push(`${file.name}: this file type is not accepted.`);
      else if (file.size > MAX_EVIDENCE_BYTES) problems.push(`${file.name}: larger than 10 MB. Please share it as a link instead.`);
      else return true;
      return false;
    });
    const next = [...evidenceFiles, ...accepted];
    if (next.length > MAX_EVIDENCE_FILES) problems.push(`You can add up to ${MAX_EVIDENCE_FILES} files.`);
    setEvidenceFiles(next.slice(0, MAX_EVIDENCE_FILES));
    setEvidenceError(problems.join(' ') || null);
  };

  const uploadEvidence = async (files: File[], token: string) => {
    const failed: { file: File; reason: string }[] = [];
    for (const [i, file] of files.entries()) {
      setUploadStatus(`Uploading file ${i + 1} of ${files.length}...`);
      try {
        const res = await fetch('/api/public/evidence', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Upload-Token': token,
            'X-File-Name': encodeURIComponent(file.name),
          },
          body: file,
        });
        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          failed.push({ file, reason: payload.error ?? 'The upload did not finish.' });
        }
      } catch {
        failed.push({ file, reason: 'The connection was lost.' });
      }
    }
    setUploadStatus(null);
    setFailedUploads(failed);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!portraitUrl) {
      setError('Please add a photo of the nominee before submitting.');
      return;
    }

    if (!portraitConfirmed) {
      setError(
        'Please confirm that your uploaded photo is a clear solo portrait of the nominee.',
      );
      return;
    }

    setSubmitting(true);

    try {
      const effectiveCatId = categoryId;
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
          evidenceLinks,
          consentGeneral,
          consentOnBehalf,
          consentSensitive: isSensitive && consentSensitive,
          isMinor,
          guardianName,
          guardianEmail,
          consentGuardian,
        }),
      });

      const payload = (await res.json()) as {
        error?: string;
        nomination?: { referenceCode: string; nomineeName: string };
        uploadToken?: string;
        confirmationSent?: boolean;
      };

      if (!res.ok || !payload.nomination) {
        throw new Error(payload.error || 'Submission failed.');
      }

      // The nomination is already safe here, so a failed file never loses the form.
      const token = payload.uploadToken ?? '';
      setUploadToken(token);
      await uploadEvidence(evidenceFiles, token);
      setConfirmationEmail(
        payload.confirmationSent ? (nominationType === 'self' ? nomineeEmail : nominatorEmail) : '',
      );
      setDraftRestored(false);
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

  // Runs once the confirmation is on the page, which is much shorter than the form.
  useEffect(() => {
    if (receipt) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [receipt]);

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
    handleClearPortrait();
    setEvidenceFiles([]);
    setEvidenceLinks(['']);
    setEvidenceError(null);
    setFailedUploads([]);
    setConsentGeneral(false);
    setConsentOnBehalf(false);
    setConsentSensitive(false);
    setIsMinor(false);
    setGuardianName('');
    setGuardianEmail('');
    setConsentGuardian(false);
    setReceipt(null);
    setError(null);
    setDraftRestored(false);
  };

  const formattedCloseDate =
    settings?.nominationsCloseAt && !Number.isNaN(Date.parse(settings.nominationsCloseAt))
      ? new Date(settings.nominationsCloseAt).toLocaleString('en-GB', {
          dateStyle: 'long',
          timeStyle: 'short',
          timeZone: 'Europe/London',
        }) + ' (UK time)'
      : null;

  if (settings && !settings.nominationsOpen) {
    return (
      <div className="mx-auto max-w-[900px] px-6 py-16">
        <div className="royal-gloss-card border border-[#C59B27]/50 p-12 text-center">
          <p className="text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
            Submissions Closed
          </p>
          <h1 className="font-editorial mt-3 text-4xl font-semibold text-[#1E1619]">
            Nominations Have Concluded
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#4A3F42]">
            Thank you for celebrating inspiring women across the UK and globally.
            Candidate entries are now strictly confidential while the authorized IIW
            Jury Panel completes its review and voting.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('jury')}
              className="royal-gloss-btn-crimson px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
            >
              {isAuthorizedReviewer ? 'Open Jury Portal' : 'Jury / Admin Sign In'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (receipt) {
    return (
      <div className="mx-auto max-w-[780px] px-6 py-16">
        <div className="royal-gloss-card border border-[#C59B27]/50 p-10 text-center">
          <CheckCircle2
            className="mx-auto h-10 w-10 text-[#166534]"
            aria-hidden="true"
          />
          <p className="mt-4 text-xs font-semibold tracking-widest text-[#8C6A12] uppercase">
            Dossier Recorded
          </p>
          <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619]">
            Nomination Submitted for {receipt.nomineeName}
          </h1>
          <p className="mx-auto mt-4 max-w-md text-sm text-[#4A3F42]">
            Your submission is securely recorded and remains confidential until the
            authorized IIW Jury Panel evaluates entries after nominations close.
          </p>

          <div className="mx-auto mt-8 max-w-sm border border-[#E0D4C1] bg-[#F1EAE0] p-5">
            <p className="text-xs text-[#6E6164]">Reference Code</p>
            <p className="font-mono mt-1 text-lg font-semibold text-[#7A1426]">
              {receipt.referenceCode}
            </p>
          </div>

          {confirmationEmail && (
            <p className="mt-4 text-sm text-[#4A3F42] break-words">
              We have emailed a confirmation to {confirmationEmail}.
            </p>
          )}

          {failedUploads.length > 0 && (
            <div role="alert" className="mx-auto mt-6 max-w-md border border-[#991B1B]/40 bg-[#FEF2F2] p-4 text-left text-sm text-[#991B1B]">
              <p className="font-semibold">Your nomination is saved, but these files did not upload:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {failedUploads.map(({ file, reason }, i) => (
                  <li key={i} className="break-words">{file.name}. {reason}</li>
                ))}
              </ul>
              <button
                type="button"
                disabled={uploadStatus !== null}
                onClick={() => void uploadEvidence(failedUploads.map((f) => f.file), uploadToken)}
                className="mt-3 border border-[#991B1B]/50 px-4 py-2.5 font-semibold cursor-pointer disabled:opacity-50"
              >
                {uploadStatus ?? 'Try Again'}
              </button>
            </div>
          )}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetForm}
              className="royal-gloss-btn-crimson px-6 py-2.5 text-xs font-semibold text-[#FBF8F3] cursor-pointer"
            >
              Submit Another Nomination
            </button>
            <a href={SHARE_URL} target="_blank" rel="noreferrer" className="border border-[#C59B27] bg-[#FFFDFA] px-6 py-2.5 text-xs font-semibold text-[#7A1426]">
              Share on WhatsApp
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1140px] px-6 py-12">
      <div className="border-b border-[#C59B27]/40 pb-8">
        <p className="text-xs font-semibold tracking-[0.16em] text-[#8C6A12] uppercase">
          IIW She Inspires Awards · International Women’s Day
        </p>
        <h1 className="font-editorial mt-2 text-4xl font-semibold text-[#1E1619] md:text-5xl">
          Nominate an Inspiring Woman
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A3F42]">
          Acknowledge ordinary women doing extraordinary work across the UK and
          globally. Submit a self-nomination or nominate someone inspiring — all
          entries remain strictly confidential to the IIW Committee and Jury Panel.
          Open to women from all over the world, of any ethnic background or political affiliation.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#6E6164]">
          <span>Solo portrait quality check built in</span>
          {formattedCloseDate && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#8C6A12]">
                Nominations close: {formattedCloseDate}
              </span>
            </>
          )}
          <a href={SHARE_URL} target="_blank" rel="noreferrer" className="inline-block basis-full py-2 font-semibold text-[#7A1426] underline">
            Share on WhatsApp
          </a>
        </div>
        {draftRestored && (
          <p role="status" className="mt-3 text-xs text-[#4A3F42]">
            We brought back the text you typed earlier on this device. Please add the photo again.{' '}
            <button type="button" onClick={resetForm} className="py-2 font-semibold text-[#7A1426] underline cursor-pointer">
              Clear the form
            </button>
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {/* Step 1: Nominated By (Self or Others) */}
          <section className="royal-gloss-card border border-[#E0D4C1] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              01. Nomination Type &amp; Category
            </h2>

            <div className="mt-5">
              <label className="block text-xs font-semibold text-[#4A3F42]">
                Nominated By
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 border border-[#E0D4C1] bg-[#F1EAE0] p-1">
                <button
                  type="button"
                  onClick={() => setNominationType('other')}
                  aria-pressed={nominationType === 'other'}
                  className={`px-2 py-2.5 text-xs font-semibold leading-snug transition-colors cursor-pointer ${
                    nominationType === 'other'
                      ? 'bg-[#7A1426] text-[#FBF8F3]'
                      : 'text-[#4A3F42] hover:text-[#1E1619]'
                  }`}
                >
                  Nominate Someone Else
                </button>
                <button
                  type="button"
                  onClick={() => setNominationType('self')}
                  aria-pressed={nominationType === 'self'}
                  className={`px-2 py-2.5 text-xs font-semibold leading-snug transition-colors cursor-pointer ${
                    nominationType === 'self'
                      ? 'bg-[#7A1426] text-[#FBF8F3]'
                      : 'text-[#4A3F42] hover:text-[#1E1619]'
                  }`}
                >
                  Self-Nomination
                </button>
              </div>
            </div>

            <div className="mt-6">
              <label
                htmlFor="category-select"
                className="block text-xs font-semibold text-[#4A3F42]"
              >
                Award Category
              </label>
              <select
                id="category-select"
                value={categoryId || ''}
                onChange={(e) => setCategoryId(Number(e.target.value))}
                required
                className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-3 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
              >
                <option value="" disabled>Choose a category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {selectedCategory && (
                <p className="mt-2 text-xs leading-relaxed text-[#6E6164]">
                  {selectedCategory.description}
                </p>
              )}
            </div>
          </section>

          {/* Step 2: Nominated To (Nominee Profile & Contact Details) */}
          <section className="royal-gloss-card border border-[#E0D4C1] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              02. Nominated To (Nominee Details)
            </h2>


            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="nominee-name" className="block text-xs font-semibold text-[#4A3F42]">
                  Nominee Full Name *
                </label>
                <input id="nominee-name" maxLength={140}
                  type="text"
                  required
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  placeholder="e.g., Ananya Deshmukh"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="nominee-role" className="block text-xs font-semibold text-[#4A3F42]">
                  Role, Profession, or Vocation *
                </label>
                <input id="nominee-role" maxLength={160}
                  type="text"
                  required
                  value={nomineeTitle}
                  onChange={(e) => setNomineeTitle(e.target.value)}
                  placeholder="e.g., Homemaker, Grandmother, Teacher, Founder"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="nominee-org" className="block text-xs font-semibold text-[#4A3F42]">
                  Organization / Community Group and City *
                </label>
                <input id="nominee-org" maxLength={160}
                  type="text"
                  required
                  value={nomineeOrg}
                  onChange={(e) => setNomineeOrg(e.target.value)}
                  placeholder="e.g., Harrow Women’s Circle, London"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
                <p className="mt-1 text-xs text-[#6E6164]">If she is not part of an organisation, just enter her city.</p>
              </div>

              <div>
                <label htmlFor="nominee-email" className="block text-xs font-semibold text-[#4A3F42]">
                  Nominee Email Address *
                </label>
                <input id="nominee-email"
                  type="email"
                  required
                  value={nomineeEmail}
                  onChange={(e) => setNomineeEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="nominee-phone" className="block text-xs font-semibold text-[#4A3F42]">
                  Direct Phone (Confidential)
                </label>
                <input id="nominee-phone"
                  type="tel"
                  value={nomineePhone}
                  onChange={(e) => setNomineePhone(e.target.value)}
                  placeholder="+44 7700 900000"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="nominee-link" className="block text-xs font-semibold text-[#4A3F42]">
                  LinkedIn, Social Media, or Bio Link (Optional)
                </label>
                <input id="nominee-link"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  maxLength={300}
                  value={nomineeLinkedin}
                  onChange={(e) => setNomineeLinkedin(e.target.value)}
                  placeholder="e.g., instagram.com/her.name"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
                <p className="mt-1 text-xs text-[#6E6164]">Leave blank if she does not have one.</p>
              </div>
            </div>
          </section>

          {/* Step 3: Nominator Contact Details */}
          {nominationType === 'other' && (
            <section className="royal-gloss-card border border-[#E0D4C1] p-6 md:p-8">
              <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                03. Your Contact Details (Nominator)
              </h2>

              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="your-name" className="block text-xs font-semibold text-[#4A3F42]">
                    Your Full Name *
                  </label>
                  <input id="your-name" autoComplete="name" maxLength={140}
                    type="text"
                    required
                    value={nominatorName}
                    onChange={(e) => setNominatorName(e.target.value)}
                    placeholder="Your name"
                    className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="your-email" className="block text-xs font-semibold text-[#4A3F42]">
                    Your Email *
                  </label>
                  <input id="your-email" autoComplete="email"
                    type="email"
                    required
                    value={nominatorEmail}
                    onChange={(e) => setNominatorEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="your-phone" className="block text-xs font-semibold text-[#4A3F42]">
                    Your Phone
                  </label>
                  <input id="your-phone" autoComplete="tel"
                    type="tel"
                    value={nominatorPhone}
                    onChange={(e) => setNominatorPhone(e.target.value)}
                    placeholder="+44 7700 900000"
                    className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="your-relation" className="block text-xs font-semibold text-[#4A3F42]">
                    Relationship to Nominee *
                  </label>
                  <select id="your-relation"
                    value={nominatorRelation}
                    onChange={(e) => setNominatorRelation(e.target.value)}
                    className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] focus:border-[#7A1426] focus:outline-none"
                  >
                    <option value="Colleague">Colleague</option>
                    <option value="Community Member">Community Member</option>
                    <option value="Mentor / Sponsor">Mentor / Sponsor</option>
                    <option value="Family / Friend">Family / Friend</option>
                    <option value="Client / Partner">Client / Partner</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {/* Step 4: Citation & Achievements */}
          <section className="royal-gloss-card border border-[#E0D4C1] p-6 md:p-8">
            <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              {nominationType === 'other' ? '04.' : '03.'} Inspirational Impact &amp;
              Achievements
            </h2>

            <div className="mt-5 space-y-5">
              <div>
                <label htmlFor="impact" className="block text-xs font-semibold text-[#4A3F42]">
                  Impact Summary * (minimum 20 characters)
                </label>
                <textarea id="impact" maxLength={3000}
                  required
                  minLength={20}
                  rows={4}
                  value={impactSummary}
                  onChange={(e) => setImpactSummary(e.target.value)}
                  placeholder="Share how this woman inspires others, overcomes challenges, or strengthens her community..."
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-3 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="achievements" className="block text-xs font-semibold text-[#4A3F42]">
                  Key Contributions &amp; Achievements *
                </label>
                <textarea id="achievements" maxLength={3000}
                  required
                  minLength={10}
                  rows={4}
                  value={keyAchievements}
                  onChange={(e) => setKeyAchievements(e.target.value)}
                  placeholder="• Community, charitable, or industry initiatives led&#10;• Recognition, milestones, or lives impacted&#10;• Supporting references or links"
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-3 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {evidenceEnabled && (
            <section className="royal-gloss-card border border-[#E0D4C1] p-6 md:p-8">
              <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
                05. Supporting Evidence (Optional)
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4A3F42]">
                Add certificates, press articles, photos of her work or a short video. Only the
                jury and IIW can see them. Please do not upload passports, bank papers or medical
                records.
              </p>

              <label className="mt-5 inline-flex min-h-11 items-center gap-2 border border-[#C59B27] bg-[#FFFDFA] px-4 py-2.5 text-sm font-semibold text-[#7A1426] cursor-pointer focus-within:outline-2 focus-within:outline-[#7A1426]">
                <Upload className="h-4 w-4" aria-hidden="true" />
                Add Files
                <input type="file" multiple accept={EVIDENCE_ACCEPT} onChange={handleEvidencePick} className="sr-only" />
              </label>
              <p className="mt-2 text-xs text-[#6E6164]">
                Up to {MAX_EVIDENCE_FILES} files, 10 MB each. PDF, Word, PowerPoint, Excel, JPG, PNG, WebP, MP4, MOV or WebM.
              </p>
              {evidenceError && (
                <p role="alert" className="mt-2 text-sm text-[#991B1B]">{evidenceError}</p>
              )}
              {evidenceFiles.length > 0 && (
                <ul className="mt-3 space-y-2 text-sm text-[#1E1619]">
                  {evidenceFiles.map((file, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 border border-[#E0D4C1] bg-[#F8F4EC] pl-3">
                      <span className="min-w-0 break-all py-2">{file.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => setEvidenceFiles((prev) => prev.filter((_, n) => n !== i))}
                        className="min-h-11 shrink-0 px-3 text-xs font-semibold text-[#7A1426] underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <p className="mt-6 text-xs font-semibold text-[#4A3F42]">Links</p>
              <p className="mt-1 text-xs text-[#6E6164]">
                For longer videos, use YouTube or Google Drive. Make sure anyone with the link can open it.
              </p>
              {evidenceLinks.map((link, i) => (
                <input
                  key={i}
                  type="text"
                  inputMode="url"
                  maxLength={300}
                  aria-label={`Evidence link ${i + 1}`}
                  value={link}
                  onChange={(e) => setEvidenceLinks((prev) => prev.map((v, n) => (n === i ? e.target.value : v)))}
                  placeholder="e.g., youtube.com/watch?v=..."
                  className="mt-2 w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5 text-sm text-[#1E1619] placeholder:text-[#6E6164]/60 focus:border-[#7A1426] focus:outline-none"
                />
              ))}
              {evidenceLinks.length < MAX_EVIDENCE_LINKS && (
                <button
                  type="button"
                  onClick={() => setEvidenceLinks((prev) => [...prev, ''])}
                  className="mt-1 min-h-11 text-xs font-semibold text-[#7A1426] underline cursor-pointer"
                >
                  Add another link
                </button>
              )}
            </section>
          )}

          {/* Consent */}
          <section className="royal-gloss-card space-y-4 border border-[#E0D4C1] p-6 text-sm text-[#1E1619] md:p-8">
            <h2 className="font-editorial text-2xl font-semibold">Your Consent</h2>
            <label className="flex items-start gap-3">
              <input type="checkbox" className="mt-1" checked={isMinor} onChange={(e) => setIsMinor(e.target.checked)} />
              <span>The nominee is under 18 (tick only if applicable).</span>
            </label>
            {isMinor && (
              <div className="space-y-3 border border-[#D4C5AE] p-4">
                <input required value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="Parent or guardian name *" aria-label="Parent or guardian name" className="w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5" />
                <input required type="email" value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} placeholder="Parent or guardian email *" aria-label="Parent or guardian email" className="w-full border border-[#D4C5AE] bg-[#FFFDFA] px-4 py-2.5" />
                <label className="flex items-start gap-3">
                  <input required type="checkbox" className="mt-1" checked={consentGuardian} onChange={(e) => setConsentGuardian(e.target.checked)} />
                  <span>{CONSENT_TEXT.guardian} *</span>
                </label>
              </div>
            )}
            {nominationType === 'other' && (
              <label className="flex items-start gap-3">
                <input required type="checkbox" className="mt-1" checked={consentOnBehalf} onChange={(e) => setConsentOnBehalf(e.target.checked)} />
                <span>{CONSENT_TEXT.onBehalf} *</span>
              </label>
            )}
            {isSensitive && (
              <label className="flex items-start gap-3">
                <input required type="checkbox" className="mt-1" checked={consentSensitive} onChange={(e) => setConsentSensitive(e.target.checked)} />
                <span>{CONSENT_TEXT.sensitive} *</span>
              </label>
            )}
            <label className="flex items-start gap-3">
              <input required type="checkbox" className="mt-1" checked={consentGeneral} onChange={(e) => setConsentGeneral(e.target.checked)} />
              <span>
                {CONSENT_TEXT.general} *{' '}
                <a href="#privacy" target="_blank" rel="noreferrer" className="font-semibold text-[#7A1426] underline">Read the privacy notice</a>
              </span>
            </label>
          </section>
        </div>

        {/* Right Column: Portrait Guidelines, Quality Check & Enhancement Disclosure */}
        <aside className="space-y-6 lg:col-span-4">
          <div className="royal-gloss-card border border-[#E0D4C1] p-6">
            <h2 className="font-editorial text-2xl font-semibold text-[#1E1619]">
              Nominee Photo *
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#6E6164]">
              A clear head-and-shoulders photo of the nominee alone is required.
            </p>

            {/* Portrait Requirements Checklist */}
            <div className="mt-4 border border-[#E0D4C1] bg-[#F8F4EC] p-4 text-xs text-[#4A3F42]">
              <p className="font-semibold text-[#7A1426]">Photo Requirements</p>
              <ul className="mt-2 space-y-1.5 list-disc pl-4 leading-relaxed">
                <li>
                  <strong className="text-[#1E1619]">Solo portrait only</strong> — no
                  group photos, logos, or collages.
                </li>
                <li>
                  <strong className="text-[#1E1619]">Minimum resolution:</strong>{' '}
                  {PORTRAIT_RULES.minWidth} × {PORTRAIT_RULES.minHeight} px (recommended{' '}
                  {PORTRAIT_RULES.recommendedWidth} × {PORTRAIT_RULES.recommendedHeight} px
                  vertical 3:4).
                </li>
                <li>
                  <strong className="text-[#1E1619]">Formats &amp; size:</strong> JPG,
                  PNG, or WebP up to 10 MB. Sharp focus &amp; good lighting required.
                </li>
              </ul>
            </div>

            <div className="mt-5">
              <PortraitFrame
                src={
                  portraitUrl ||
                  `monogram:${nomineeName ? nomineeName.slice(0, 2).toUpperCase() : 'IIW'}`
                }
                name={nomineeName || 'Nominee Preview'}
              />
            </div>

            {/* Optional enhancement toggle with clear disclosure */}
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 border border-[#E0D4C1] bg-[#F8F4EC] p-3 text-xs leading-relaxed text-[#4A3F42]">
              <input
                type="checkbox"
                checked={autoBalance}
                onChange={(e) => void handleToggleAutoBalance(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#7A1426]"
              />
              <span>
                Apply subtle lighting &amp; contrast balance during upload{' '}
                <span className="text-[#6E6164]">
                  (optional; never alters facial features or applies AI retouching)
                </span>
              </span>
            </label>

            <div className="mt-4 space-y-3">
              <label className="royal-gloss-btn-crimson flex w-full cursor-pointer items-center justify-center gap-2 border border-[#7A1426]/40 px-4 py-2.5 text-xs font-semibold text-[#FBF8F3]">
                <Upload className="h-4 w-4 text-[#D8AE3B]" aria-hidden="true" />
                <span>
                  {processingPhoto
                    ? 'Inspecting Photo...'
                    : portraitUrl
                      ? 'Replace Portrait Photo'
                      : 'Upload Portrait Photo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>

              {portraitUrl && (
                <button
                  type="button"
                  onClick={handleClearPortrait}
                  className="w-full py-1.5 text-xs text-[#6E6164] hover:text-[#7A1426] cursor-pointer"
                >
                  Remove Photo
                </button>
              )}
            </div>

            {portraitError && (
              <div
                role="alert"
                className="mt-4 border border-[#991B1B]/35 bg-[#FEF2F2] p-3 text-xs leading-relaxed text-[#991B1B]"
              >
                {portraitError}
              </div>
            )}

            {/* Live Image Quality & Enhancement Disclosure */}
            {portraitAnalysis && (
              <div className="mt-4 space-y-3 border border-[#C59B27]/45 bg-[#FAF6EE] p-4 text-xs">
                <div>
                  <p className="font-semibold text-[#1E1619]">
                    Upload Adjustments Applied
                  </p>
                  <p className="mt-0.5 font-mono tabular-nums text-[#6E6164]">
                    {portraitAnalysis.originalWidth} × {portraitAnalysis.originalHeight} px →{' '}
                    {portraitAnalysis.outputWidth} × {portraitAnalysis.outputHeight} px ·{' '}
                    {portraitAnalysis.fileSizeKb} KB
                  </p>
                  <ul className="mt-2 space-y-1 list-disc pl-4 text-[#4A3F42]">
                    {portraitAnalysis.enhancementsApplied.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[#6E6164]">
                    No AI generation, filters, or facial retouching are applied.
                  </p>
                </div>

                {portraitAnalysis.detectedFaces === 1 && (
                  <p className="flex items-center gap-1.5 font-medium text-[#166534]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Solo portrait detected (1 face)
                  </p>
                )}

                {portraitAnalysis.warnings.length > 0 && (
                  <div className="space-y-1.5 border-t border-[#E0D4C1] pt-3 text-[#92400E]">
                    <p className="font-semibold">Please Review Before Submitting:</p>
                    {portraitAnalysis.warnings.map((w) => (
                      <p key={w} className="leading-relaxed">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 border-t border-[#E0D4C1] pt-3 text-[#1E1619]">
                  <input
                    type="checkbox"
                    checked={portraitConfirmed}
                    onChange={(e) => setPortraitConfirmed(e.target.checked)}
                    required
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#7A1426]"
                  />
                  <span className="leading-relaxed">
                    I confirm this is a clear, <strong>solo portrait</strong> of the
                    nominee with permission to display it for the IIW Awards.
                  </span>
                </label>
              </div>
            )}

            <p className="mt-4 text-[11px] leading-relaxed text-[#6E6164]">
              Note: Quality checks run locally in your browser before submission.
              Our committee also reviews every photo to confirm solo framing and
              clarity before approving entries.
            </p>
          </div>
        </aside>

        {/* After the photo box, so on a phone the button comes last */}
        <div className="space-y-8 lg:col-span-8">
          {error && (
            <div
              role="alert"
              className="border border-[#991B1B]/40 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-4">
            <button
              type="submit"
              disabled={submitting}
              className="royal-gloss-btn-crimson px-8 py-3 text-sm font-semibold text-[#FBF8F3] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (uploadStatus ?? 'Submitting Dossier...') : 'Submit Nomination'}
            </button>
          </div>
          <p className="text-right text-xs text-[#6E6164]">
            Need help? Email{' '}
            <a href={`mailto:${HELP_EMAIL}`} className="inline-block py-2 font-semibold text-[#7A1426] underline break-all">{HELP_EMAIL}</a>
          </p>
        </div>
      </form>
    </div>
  );
}
